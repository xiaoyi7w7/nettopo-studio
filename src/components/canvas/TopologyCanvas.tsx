import React, { useEffect, useRef, useState } from 'react';
import { Button, Checkbox, Dropdown, Input, InputNumber, Modal, Popconfirm, Radio, Space, Switch, message } from 'antd';
import {
  ApartmentOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  FileImageOutlined,
  PlusOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { Graph, Cell } from '@antv/x6';
import { Transform } from '@antv/x6-plugin-transform';
import '@antv/x6-plugin-transform/dist/index.css';
import { ensureX6NodesRegistered } from './x6Config';
import { getDeviceSvgDataUri, inlineSvgExternalImages } from '../icons/deviceSvgs';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';
import { exportDrawioFile, parseDrawioXml } from '../../io/drawioCodec';
import { groupPairEdgesLinks } from '../../core/linkGrouping';
import { AnnotationArrow, AnnotationLayer, AnnotationLineStyle, CanvasAnnotation } from '../../types';

function buildArrowPath(
  tip: { x: number; y: number },
  from: { x: number; y: number },
  strokeWidth: number
): string {
  const dx = tip.x - from.x;
  const dy = tip.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return '';
  const ux = dx / len;
  const uy = dy / len;
  const arrowLen = Math.max(10, strokeWidth * 3.6);
  const arrowHalfW = Math.max(5.5, strokeWidth * 1.9);
  const bx = tip.x - ux * arrowLen;
  const by = tip.y - uy * arrowLen;
  const nx = -uy;
  const ny = ux;
  const p1x = bx + nx * arrowHalfW;
  const p1y = by + ny * arrowHalfW;
  const p2x = bx - nx * arrowHalfW;
  const p2y = by - ny * arrowHalfW;
  return `M ${tip.x.toFixed(1)} ${tip.y.toFixed(1)} L ${p1x.toFixed(1)} ${p1y.toFixed(1)} L ${p2x.toFixed(1)} ${p2y.toFixed(1)} Z`;
}

function buildLineGeometry(
  points: Array<{ x: number; y: number }>,
  strokeWidth: number,
  arrow: AnnotationArrow
) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of points) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }
  const pad = Math.max(14, Math.ceil(strokeWidth * 4));
  const originX = Math.floor(minX - pad);
  const originY = Math.floor(minY - pad);
  const width = Math.max(24, Math.ceil(maxX - minX + pad * 2));
  const height = Math.max(24, Math.ceil(maxY - minY + pad * 2));

  const rel = points.map((pt) => ({ x: pt.x - originX, y: pt.y - originY }));
  const lineD = rel
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  let arrowEndD = '';
  let arrowStartD = '';
  if (rel.length >= 2 && (arrow === 'single' || arrow === 'double')) {
    const endTip = rel[rel.length - 1];
    let endFrom = rel[rel.length - 2];
    for (let i = rel.length - 2; i >= 0; i--) {
      if (Math.hypot(endTip.x - rel[i].x, endTip.y - rel[i].y) >= 8) {
        endFrom = rel[i];
        break;
      }
    }
    arrowEndD = buildArrowPath(endTip, endFrom, strokeWidth);
  }
  if (rel.length >= 2 && arrow === 'double') {
    const startTip = rel[0];
    let startFrom = rel[1];
    for (let i = 1; i < rel.length; i++) {
      if (Math.hypot(startTip.x - rel[i].x, startTip.y - rel[i].y) >= 8) {
        startFrom = rel[i];
        break;
      }
    }
    arrowStartD = buildArrowPath(startTip, startFrom, strokeWidth);
  }

  return { originX, originY, width, height, lineD, arrowEndD, arrowStartD };
}

function estimateTextBox(text: string, fontSize: number) {
  const lines = (text || ' ').split('\n');
  let maxUnits = 2;
  for (const line of lines) {
    let units = 0;
    for (const ch of line) {
      units += ch.charCodeAt(0) > 255 ? 1.05 : 0.62;
    }
    if (units > maxUnits) maxUnits = units;
  }
  const width = Math.max(48, Math.ceil(maxUnits * fontSize + 20));
  const height = Math.max(30, Math.ceil(lines.length * fontSize * 1.35 + 14));
  return { width, height };
}

export interface CanvasHandle {
  exportPng: () => void;
  exportSvg: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  zoomToFit: () => void;
}

interface TopologyCanvasProps {
  canvasRef: React.MutableRefObject<CanvasHandle | null>;
}

interface ContextMenuState {
  visible: boolean;
  x: number;
  y: number;
  canvasX: number;
  canvasY: number;
  target:
    | { kind: 'blank' }
    | { kind: 'device'; id: string }
    | { kind: 'edge'; id: string }
    | { kind: 'zone'; id: string }
    | { kind: 'annotation'; id: string };
}

export const TopologyCanvas: React.FC<TopologyCanvasProps> = ({ canvasRef }) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<Graph | null>(null);
  const isSyncingRef = useRef(false);
  const connectSourceRef = useRef<string | null>(null);
  const drawioInputRef = useRef<HTMLInputElement>(null);

  // 实时绘制标注草稿（屏幕坐标用于即时 SVG 预览，逻辑坐标用于最终落盘）
  const [drawDraft, setDrawDraft] = useState<{
    kind: 'freehand' | 'line';
    screenPts: Array<{ x: number; y: number }>;
    localPts: Array<{ x: number; y: number }>;
  } | null>(null);
  const drawDraftRef = useRef<{
    kind: 'freehand' | 'line';
    screenPts: Array<{ x: number; y: number }>;
    localPts: Array<{ x: number; y: number }>;
  } | null>(null);

  // 文字标注新建/编辑弹窗
  const [textModal, setTextModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    id?: string;
    x: number;
    y: number;
    text: string;
    fontSize: number;
    fontWeight: 'normal' | 'bold';
    color: string;
    layer: AnnotationLayer;
  }>({
    open: false,
    mode: 'create',
    x: 200,
    y: 200,
    text: '',
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ef4444',
    layer: 'behind',
  });

  // 线条标注样式编辑弹窗（右键菜单触发）
  const [lineEditModal, setLineEditModal] = useState<{
    open: boolean;
    id: string;
    color: string;
    strokeWidth: number;
    lineStyle: AnnotationLineStyle;
    arrow: AnnotationArrow;
    layer: AnnotationLayer;
  }>({
    open: false,
    id: '',
    color: '#ef4444',
    strokeWidth: 3,
    lineStyle: 'solid',
    arrow: 'none',
    layer: 'behind',
  });

  const [ctxMenu, setCtxMenu] = useState<ContextMenuState>({
    visible: false,
    x: 0,
    y: 0,
    canvasX: 200,
    canvasY: 200,
    target: { kind: 'blank' },
  });

  const [legendModalOpen, setLegendModalOpen] = useState(false);
  const [legendSaveDefault, setLegendSaveDefault] = useState(true);
  const [zoneSaveDefault, setZoneSaveDefault] = useState(true);
  const [draftCables, setDraftCables] = useState<
    Array<{ name: string; color: string; dashed?: boolean }>
  >([]);
  const [zoneEditModal, setZoneEditModal] = useState<{
    open: boolean;
    id: string;
    name: string;
    color: string;
    filled: boolean;
    borderStyle: 'dashed' | 'solid';
    fontSize: number;
  }>({
    open: false,
    id: '',
    name: '',
    color: '#3b82f6',
    filled: true,
    borderStyle: 'dashed',
    fontSize: 15,
  });

  const currentProject = useProjectStore((s) => s.currentProject);
  const updateSettings = useProjectStore((s) => s.updateSettings);
  const updateDevicePosition = useProjectStore((s) => s.updateDevicePosition);
  const duplicateDevice = useProjectStore((s) => s.duplicateDevice);
  const removeDeviceFromCanvas = useProjectStore((s) => s.removeDeviceFromCanvas);
  const deleteDevicePermanently = useProjectStore((s) => s.deleteDevicePermanently);
  const updateZone = useProjectStore((s) => s.updateZone);
  const addZone = useProjectStore((s) => s.addZone);
  const deleteZone = useProjectStore((s) => s.deleteZone);
  const deleteEdge = useProjectStore((s) => s.deleteEdge);
  const swapEdgeDirection = useProjectStore((s) => s.swapEdgeDirection);
  const addAnnotation = useProjectStore((s) => s.addAnnotation);
  const updateAnnotation = useProjectStore((s) => s.updateAnnotation);
  const moveAnnotation = useProjectStore((s) => s.moveAnnotation);
  const deleteAnnotation = useProjectStore((s) => s.deleteAnnotation);

  const selection = useUIStore((s) => s.selection);
  const setSelection = useUIStore((s) => s.setSelection);
  const connectMode = useUIStore((s) => s.connectMode);
  const setConnectMode = useUIStore((s) => s.setConnectMode);
  const annotationTool = useUIStore((s) => s.annotationTool);
  const setAnnotationTool = useUIStore((s) => s.setAnnotationTool);
  const annotationStyle = useUIStore((s) => s.annotationStyle);
  const canvasLayers = useUIStore((s) => s.canvasLayers);
  const openAddNodeModal = useUIStore((s) => s.openAddNodeModal);
  const openConnectModal = useUIStore((s) => s.openConnectModal);
  const showPortLabelsOnCanvas = useUIStore((s) => s.showPortLabelsOnCanvas);
  const setShowPortLabelsOnCanvas = useUIStore((s) => s.setShowPortLabelsOnCanvas);
  const showLegendOnCanvas = useUIStore((s) => s.showLegendOnCanvas);
  const setShowLegendOnCanvas = useUIStore((s) => s.setShowLegendOnCanvas);
  const edgeDisplayMode = useUIStore((s) => s.edgeDisplayMode);
  const setEdgeDisplayMode = useUIStore((s) => s.setEdgeDisplayMode);
  const importFullProject = useProjectStore((s) => s.importFullProject);

  // 初始化 X6 Graph
  useEffect(() => {
    if (!containerRef.current) return;
    ensureX6NodesRegistered();

    const graph: Graph = new Graph({
      container: containerRef.current,
      autoResize: true,
      background: { color: '#f8fafc' },
      grid: {
        visible: true,
        type: 'dot',
        size: 20,
        args: { color: '#cbd5e1', thickness: 1.2 },
      },
      panning: {
        enabled: true,
        eventTypes: ['leftMouseDown'],
      },
      mousewheel: {
        enabled: false,
      },
      interacting: (cellView) => {
        const cell = cellView?.cell;
        if (
          cell?.isNode() &&
          (cell.shape === 'net-annotation-line' || cell.shape === 'net-annotation-text') &&
          useUIStore.getState().canvasLayers.lockAnnotations
        ) {
          return { nodeMovable: false };
        }
        return true;
      },
      connecting: {
        router: 'normal',
        connector: { name: 'smooth' },
        anchor: 'center',
        connectionPoint: 'boundary',
        allowBlank: false,
        allowLoop: false,
        allowMulti: true,
        snap: { radius: 28 },
        createEdge() {
          return graph.createEdge({
            attrs: {
              line: {
                stroke: '#f97316',
                strokeWidth: 2,
                strokeDasharray: '4 3',
                targetMarker: null,
              },
            },
          });
        },
      },
      highlighting: {
        magnetAdsorbed: {
          name: 'stroke',
          args: { attrs: { fill: '#f97316', stroke: '#f97316', strokeWidth: 3 } },
        },
      },
    });

    graph.use(
      new Transform({
        resizing: {
          enabled: (node) => node.shape === 'net-zone',
          minWidth: 160,
          minHeight: 120,
          orthogonal: false,
          allowReverse: false,
        },
      })
    );

    const showPlug = (node: Cell, visible: boolean) => {
      if (node.shape !== 'net-device') return;
      const view = graph.findViewByCell(node);
      if (!view) return;
      const ports = view.container.querySelectorAll('.x6-port-body') as NodeListOf<SVGElement>;
      ports.forEach((p) => {
        p.style.visibility = visible ? 'visible' : 'hidden';
      });
    };

    graph.on('node:mouseenter', ({ node }) => showPlug(node, true));
    graph.on('node:mouseleave', ({ node }) => showPlug(node, false));

    graph.on('node:click', ({ node }) => {
      setCtxMenu((m) => ({ ...m, visible: false }));
      const data = node.getData() as
        | { kind: 'device' | 'zone' | 'edge' | 'annotation'; id: string }
        | undefined;
      if (!data) return;

      // 若处于主动“连线工具”模式，支持先后点击两台设备完成连线
      if (useUIStore.getState().connectMode && data.kind === 'device') {
        if (!connectSourceRef.current) {
          connectSourceRef.current = data.id;
          setSelection({ kind: 'device', id: data.id });
        } else if (connectSourceRef.current !== data.id) {
          const srcId = connectSourceRef.current;
          connectSourceRef.current = null;
          setConnectMode(false);
          openConnectModal({
            mode: 'create',
            sourceDeviceId: srcId,
            targetDeviceId: data.id,
          });
        }
        return;
      }

      if (data.kind === 'device') {
        setSelection({ kind: 'device', id: data.id });
      } else if (data.kind === 'zone') {
        setSelection({ kind: 'zone', id: data.id });
      } else if (data.kind === 'edge') {
        setSelection({ kind: 'edge', id: data.id });
      } else if (data.kind === 'annotation') {
        setSelection({ kind: 'annotation', id: data.id });
      }
    });

    // 双击设备 -> 编辑节点；双击区域框 -> 编辑区域样式；双击堆叠环 -> 编辑连线；双击标注线 -> 删除；双击标注文字 -> 编辑
    graph.on('node:dblclick', ({ node }) => {
      const data = node.getData() as
        | { kind: 'device' | 'zone' | 'edge' | 'annotation'; id: string }
        | undefined;
      if (data?.kind === 'device') {
        openAddNodeModal({ mode: 'edit', editDeviceId: data.id });
      } else if (data?.kind === 'annotation') {
        const ann = useProjectStore
          .getState()
          .currentProject?.annotations?.find((a) => a.id === data.id);
        if (!ann) return;
        if (ann.kind === 'text') {
          setTextModal({
            open: true,
            mode: 'edit',
            id: ann.id,
            x: ann.x ?? 200,
            y: ann.y ?? 200,
            text: ann.text ?? '',
            fontSize: ann.fontSize ?? 20,
            fontWeight: ann.fontWeight ?? 'bold',
            color: ann.color || '#ef4444',
            layer: ann.layer ?? 'behind',
          });
        } else {
          deleteAnnotation(ann.id);
          setSelection({ kind: 'none' });
          message.success('已删除标注线');
        }
      } else if (data?.kind === 'edge') {
        const edgeObj = useProjectStore
          .getState()
          .currentProject?.edges.find((e) => e.id === data.id);
        if (edgeObj) {
          openConnectModal({
            mode: 'edit',
            sourceDeviceId: edgeObj.sourceDeviceId,
            targetDeviceId: edgeObj.targetDeviceId,
            edgeId: edgeObj.id,
          });
        }
      } else if (data?.kind === 'zone') {
        const z = useProjectStore.getState().currentProject?.zones.find((item) => item.id === data.id);
        if (z) {
          const hex = z.color?.startsWith('#') ? z.color : '#3b82f6';
          setZoneEditModal({
            open: true,
            id: z.id,
            name: z.name,
            color: hex,
            filled: z.filled !== false,
            borderStyle: z.borderStyle ?? 'dashed',
            fontSize: z.fontSize ?? 15,
          });
        }
      }
    });

    // 点击/双击连线 -> 打开接口互联编辑弹窗
    graph.on('edge:click', ({ edge }) => {
      setCtxMenu((m) => ({ ...m, visible: false }));
      const data = edge.getData() as { kind: 'edge'; id: string } | undefined;
      if (data?.kind === 'edge') {
        setSelection({ kind: 'edge', id: data.id });
      }
    });

    graph.on('edge:dblclick', ({ edge }) => {
      const data = edge.getData() as { kind: 'edge'; id: string } | undefined;
      if (data?.kind === 'edge') {
        const edgeObj = useProjectStore
          .getState()
          .currentProject?.edges.find((e) => e.id === data.id);
        if (edgeObj) {
          openConnectModal({
            mode: 'edit',
            sourceDeviceId: edgeObj.sourceDeviceId,
            targetDeviceId: edgeObj.targetDeviceId,
            edgeId: edgeObj.id,
          });
        }
      }
    });

    graph.on('blank:click', () => {
      setCtxMenu((m) => ({ ...m, visible: false }));
      connectSourceRef.current = null;
      setSelection({ kind: 'none' });
    });

    // 右键菜单
    graph.on('node:contextmenu', ({ e, node }) => {
      e.preventDefault();
      const data = node.getData() as
        | { kind: 'device' | 'zone' | 'annotation'; id: string }
        | undefined;
      if (!data) return;
      const pt = graph.clientToLocal(e.clientX, e.clientY);
      setSelection({ kind: data.kind, id: data.id });
      setCtxMenu({
        visible: true,
        x: e.clientX,
        y: e.clientY,
        canvasX: Math.round(pt.x),
        canvasY: Math.round(pt.y),
        target: { kind: data.kind, id: data.id },
      });
    });

    graph.on('edge:contextmenu', ({ e, edge }) => {
      e.preventDefault();
      const data = edge.getData() as { kind: 'edge'; id: string } | undefined;
      if (!data) return;
      const pt = graph.clientToLocal(e.clientX, e.clientY);
      setSelection({ kind: 'edge', id: data.id });
      setCtxMenu({
        visible: true,
        x: e.clientX,
        y: e.clientY,
        canvasX: Math.round(pt.x),
        canvasY: Math.round(pt.y),
        target: { kind: 'edge', id: data.id },
      });
    });

    graph.on('blank:contextmenu', ({ e }) => {
      e.preventDefault();
      const pt = graph.clientToLocal(e.clientX, e.clientY);
      setCtxMenu({
        visible: true,
        x: e.clientX,
        y: e.clientY,
        canvasX: Math.round(pt.x),
        canvasY: Math.round(pt.y),
        target: { kind: 'blank' },
      });
    });

    // 移动节点结束回写 Store
    graph.on('node:moved', ({ node }) => {
      if (isSyncingRef.current) return;
      const data = node.getData() as
        | { kind: 'device' | 'zone' | 'annotation'; id: string; originX?: number; originY?: number }
        | undefined;
      if (!data) return;
      const pos = node.position();
      if (data.kind === 'device') {
        updateDevicePosition(data.id, Math.round(pos.x), Math.round(pos.y), true);
      } else if (data.kind === 'zone') {
        updateZone(data.id, { x: Math.round(pos.x), y: Math.round(pos.y) });
      } else if (data.kind === 'annotation') {
        const dx = Math.round(pos.x - (data.originX ?? pos.x));
        const dy = Math.round(pos.y - (data.originY ?? pos.y));
        if (dx !== 0 || dy !== 0) {
          moveAnnotation(data.id, dx, dy);
        }
      }
    });

    // 区域框缩放结束回写 Store
    graph.on('node:resized', ({ node }) => {
      if (isSyncingRef.current) return;
      const data = node.getData() as { kind: 'device' | 'zone'; id: string } | undefined;
      if (data?.kind === 'zone') {
        const pos = node.position();
        const size = node.size();
        updateZone(data.id, {
          x: Math.round(pos.x),
          y: Math.round(pos.y),
          width: Math.round(size.width),
          height: Math.round(size.height),
        });
      }
    });

    // 拖线松手 -> 立刻弹出 EVE-NG 接口互联弹窗！
    graph.on('edge:connected', ({ edge, isNew }) => {
      if (isSyncingRef.current || !isNew) return;
      const sourceId = edge.getSourceCellId();
      const targetId = edge.getTargetCellId();
      const srcCell = graph.getCellById(sourceId);
      const tgtCell = graph.getCellById(targetId);
      const srcData = srcCell?.getData() as { kind: string; id: string } | undefined;
      const tgtData = tgtCell?.getData() as { kind: string; id: string } | undefined;

      graph.removeEdge(edge);

      if (srcData?.kind === 'device' && tgtData?.kind === 'device' && srcData.id !== tgtData.id) {
        openConnectModal({
          mode: 'create',
          sourceDeviceId: srcData.id,
          targetDeviceId: tgtData.id,
        });
      }
    });

    graphRef.current = graph;

    canvasRef.current = {
      exportPng: async () => {
        const name = useProjectStore.getState().currentProject?.name || '网络拓扑图';
        const svgEl = graph.view.svg.cloneNode(true) as SVGSVGElement;
        await inlineSvgExternalImages(svgEl);
        const box = graph.getContentBBox();
        const pad = 32;
        const w = Math.max(400, Math.ceil(box.width + pad * 2));
        const h = Math.max(300, Math.ceil(box.height + pad * 2));
        svgEl.setAttribute('width', String(w));
        svgEl.setAttribute('height', String(h));
        svgEl.setAttribute('viewBox', `${box.x - pad} ${box.y - pad} ${w} ${h}`);
        const svgStr = new XMLSerializer().serializeToString(svgEl);
        const img = new Image();
        const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        img.onload = () => {
          const scale = 2;
          const canvas = document.createElement('canvas');
          canvas.width = w * scale;
          canvas.height = h * scale;
          const ctx = canvas.getContext('2d')!;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.scale(scale, scale);
          ctx.drawImage(img, 0, 0);
          URL.revokeObjectURL(url);
          canvas.toBlob((pngBlob) => {
            if (!pngBlob) return;
            const a = document.createElement('a');
            a.href = URL.createObjectURL(pngBlob);
            a.download = `${name}.png`;
            a.click();
          });
        };
        img.src = url;
      },
      exportSvg: async () => {
        const name = useProjectStore.getState().currentProject?.name || '网络拓扑图';
        const svgEl = graph.view.svg.cloneNode(true) as SVGSVGElement;
        await inlineSvgExternalImages(svgEl);
        const box = graph.getContentBBox();
        const pad = 32;
        const w = Math.max(400, Math.ceil(box.width + pad * 2));
        const h = Math.max(300, Math.ceil(box.height + pad * 2));
        svgEl.setAttribute('width', String(w));
        svgEl.setAttribute('height', String(h));
        svgEl.setAttribute('viewBox', `${box.x - pad} ${box.y - pad} ${w} ${h}`);
        const svgStr = new XMLSerializer().serializeToString(svgEl);
        const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${name}.svg`;
        a.click();
      },
      zoomIn: () => graph.zoom(0.15),
      zoomOut: () => graph.zoom(-0.15),
      zoomToFit: () => graph.zoomToFit({ padding: 48, maxScale: 1.2 }),
    };

    return () => {
      graph.dispose();
      graphRef.current = null;
    };
  }, []);

  // Visio 风格鼠标滚轮控制：Ctrl+滚轮缩放、Shift+滚轮左右移动、Alt+滚轮上下移动（普通滚轮默认上下移动）
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      const graph = graphRef.current;
      if (!graph) return;
      // 避免拦截弹窗/输入框/悬浮面板内的正常滚动
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        const targetEl = e.target as HTMLElement | null;
        if (!targetEl?.dataset?.annotationOverlay) return;
      }

      e.preventDefault();

      if (e.ctrlKey || e.metaKey) {
        const curScale = graph.zoom();
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        const nextScale = Math.min(2.5, Math.max(0.25, Number((curScale * factor).toFixed(3))));
        const rect = containerRef.current!.getBoundingClientRect();
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        graph.zoomTo(nextScale, { center: { x: cx, y: cy } });
        return;
      }

      const speed = 0.9;
      if (e.shiftKey) {
        const rawDelta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        graph.translateBy(-rawDelta * speed, 0);
        return;
      }

      if (e.altKey) {
        graph.translateBy(0, -e.deltaY * speed);
        return;
      }

      // 默认（无修饰键）：与 Visio 一致，上下平移（触控板横向滑动也自然支持）
      graph.translateBy(-e.deltaX * speed, -e.deltaY * speed);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  // 同步 Store -> X6 画布
  useEffect(() => {
    const graph = graphRef.current;
    if (!graph || !currentProject) return;

    isSyncingRef.current = true;
    try {
      const cells: Cell[] = [];
      const devPosMap = new Map<string, { cx: number; cy: number }>();

      // 1. 区域框（受图层可见性控制）
      if (canvasLayers.showZones) {
        for (const zone of currentProject.zones) {
          const isSelected = selection.kind === 'zone' && selection.id === zone.id;
          const isHex = zone.color?.startsWith('#');
          const baseHex = isHex ? zone.color : '#3b82f6';
          const isFilled = zone.filled !== false;
          const fillColor = !isFilled
            ? 'transparent'
            : isHex
            ? `${baseHex}1a`
            : zone.color || 'rgba(239, 246, 255, 0.5)';
          const isDashed = (zone.borderStyle ?? 'dashed') === 'dashed';

          cells.push(
            graph.createNode({
              id: `zone-${zone.id}`,
              shape: 'net-zone',
              x: zone.x,
              y: zone.y,
              width: zone.width,
              height: zone.height,
              zIndex: 0,
              data: { kind: 'zone', id: zone.id },
              attrs: {
                body: {
                  fill: fillColor,
                  stroke: isSelected ? '#1677ff' : baseHex,
                  strokeWidth: isSelected ? 2.5 : 1.8,
                  strokeDasharray: isDashed ? '6 4' : 'none',
                },
                label: {
                  text: zone.name,
                  fontSize: zone.fontSize ?? 15,
                  fill: baseHex,
                },
              },
            })
          );
        }
      }

      // 1.5 画布自由标注（设备后 zIndex: 2，设备前 zIndex: 30，不进布线表）
      for (const ann of currentProject.annotations ?? []) {
        const layer = ann.layer === 'front' ? 'front' : 'behind';
        if (layer === 'behind' && !canvasLayers.showBehindAnnotations) continue;
        if (layer === 'front' && !canvasLayers.showFrontAnnotations) continue;

        const isSelected = selection.kind === 'annotation' && selection.id === ann.id;
        const zIndex = layer === 'front' ? 30 : 2;
        const color = ann.color || '#ef4444';

        if (ann.kind === 'text') {
          const textVal = ann.text || '标注文字';
          const fontSize = ann.fontSize ?? 20;
          const fontWeight = ann.fontWeight === 'normal' ? 400 : 700;
          const { width, height } = estimateTextBox(textVal, fontSize);
          const originX = Math.round(ann.x ?? 200);
          const originY = Math.round(ann.y ?? 200);
          cells.push(
            graph.createNode({
              id: `ann-${ann.id}`,
              shape: 'net-annotation-text',
              x: originX,
              y: originY,
              width,
              height,
              zIndex,
              data: { kind: 'annotation', id: ann.id, originX, originY },
              attrs: {
                body: {
                  fill: isSelected ? 'rgba(59,130,246,0.08)' : 'transparent',
                  stroke: isSelected ? '#1677ff' : 'transparent',
                },
                label: {
                  text: textVal,
                  fontSize,
                  fontWeight,
                  fill: color,
                },
              },
            })
          );
        } else {
          const pts = ann.points ?? [];
          if (pts.length < 2) continue;
          const sw = ann.strokeWidth ?? 3;
          const arrow = ann.arrow ?? 'none';
          const geom = buildLineGeometry(pts, sw, arrow);
          const dashArray =
            ann.lineStyle === 'dashed' ? `${Math.max(6, sw * 2.6)} ${Math.max(4, sw * 1.8)}` : 'none';
          cells.push(
            graph.createNode({
              id: `ann-${ann.id}`,
              shape: 'net-annotation-line',
              x: geom.originX,
              y: geom.originY,
              width: geom.width,
              height: geom.height,
              zIndex,
              data: {
                kind: 'annotation',
                id: ann.id,
                originX: geom.originX,
                originY: geom.originY,
              },
              attrs: {
                bbox: {
                  stroke: isSelected ? '#1677ff' : 'transparent',
                  fill: isSelected ? 'rgba(59,130,246,0.04)' : 'transparent',
                },
                hit: { d: geom.lineD },
                line: {
                  d: geom.lineD,
                  stroke: color,
                  strokeWidth: sw,
                  strokeDasharray: dashArray,
                },
                arrowEnd: {
                  d: geom.arrowEndD || 'M 0 0',
                  fill: geom.arrowEndD ? color : 'none',
                },
                arrowStart: {
                  d: geom.arrowStartD || 'M 0 0',
                  fill: geom.arrowStartD ? color : 'none',
                },
              },
            })
          );
        }
      }

      // 2. 纯净无边框设备图标节点（尺寸严格贴合图标本体，连线直插图标边缘）
      for (const dev of currentProject.devices) {
        if (!dev.canvas?.placed) continue;
        const w = 64;
        const h = 50;
        devPosMap.set(dev.id, { cx: dev.canvas.x + w / 2, cy: dev.canvas.y + h / 2 });

        const isSelected = selection.kind === 'device' && selection.id === dev.id;

        cells.push(
          graph.createNode({
            id: `dev-${dev.id}`,
            shape: 'net-device',
            x: dev.canvas.x,
            y: dev.canvas.y,
            width: w,
            height: h,
            zIndex: 10,
            data: { kind: 'device', id: dev.id },
            attrs: {
              body: {
                stroke: isSelected ? '#1677ff' : 'transparent',
                fill: 'transparent',
              },
              icon: {
                'xlink:href': getDeviceSvgDataUri(dev.category, dev.customIcon),
                preserveAspectRatio: 'xMidYMid meet',
              },
              label: { text: dev.name },
            },
          })
        );
      }

      // 3. 连线（支持多独立堆叠组/聚合组共存、选择性聚合显示、平行双端接口标注）
      const cableColorMap = new Map(
        currentProject.settings.cableTypes.map((c) => [c.name, c])
      );

      // 按无向设备对分组，统一分配平行槽位，避免同对设备间多个堆叠组/普通线重叠
      const edgesByPair = new Map<string, typeof currentProject.edges>();
      for (const edge of currentProject.edges) {
        if (!devPosMap.has(edge.sourceDeviceId) || !devPosMap.has(edge.targetDeviceId)) continue;
        const pairKey = [edge.sourceDeviceId, edge.targetDeviceId].sort().join('::');
        const list = edgesByPair.get(pairKey) ?? [];
        list.push(edge);
        edgesByPair.set(pairKey, list);
      }

      for (const [, pairEdges] of edgesByPair.entries()) {
        const [idA, idB] = [pairEdges[0].sourceDeviceId, pairEdges[0].targetDeviceId].sort();
        const ptA = devPosMap.get(idA)!;
        const ptB = devPosMap.get(idB)!;
        const pairDx = ptB.cx - ptA.cx;
        const pairDy = ptB.cy - ptA.cy;
        const pairDist = Math.max(1, Math.hypot(pairDx, pairDy));
        const pairNx = -pairDy / pairDist;
        const pairNy = pairDx / pairDist;

        const groups = groupPairEdgesLinks(pairEdges);
        const shouldBundleGroup = (g: (typeof groups)[number]) =>
          edgeDisplayMode === 'bundled' &&
          (g.groupKind === 'agg' || g.groupKind === 'stack') &&
          g.items.length >= 2;

        const totalPairSlots = groups.reduce(
          (sum, g) => sum + (shouldBundleGroup(g) ? 1 : g.items.length),
          0
        );
        const allStackOnly = groups.every((g) => g.groupKind === 'stack');
        const spacing = allStackOnly && groups.length === 1 ? 18 : 26;
        let slotCursor = 0;

        for (const grp of groups) {
          const firstItem = grp.items[0];
          const edge = firstItem.edge;
          const srcPt = devPosMap.get(edge.sourceDeviceId)!;
          const tgtPt = devPosMap.get(edge.targetDeviceId)!;
          const srcCellId = `dev-${edge.sourceDeviceId}`;
          const tgtCellId = `dev-${edge.targetDeviceId}`;
          const isGroupSelected =
            selection.kind === 'edge' && grp.items.some((it) => it.edge.id === selection.id);

          if (shouldBundleGroup(grp)) {
            const slotIdx = slotCursor++;
            const offsetPx = (slotIdx - (totalPairSlots - 1) / 2) * spacing;
            const vertices =
              totalPairSlots > 1 && Math.abs(offsetPx) > 1
                ? [
                    {
                      x: Math.round((srcPt.cx + tgtPt.cx) / 2 + pairNx * offsetPx),
                      y: Math.round((srcPt.cy + tgtPt.cy) / 2 + pairNy * offsetPx),
                    },
                  ]
                : undefined;

            const firstLink = firstItem.link;
            const cableCfg = cableColorMap.get(firstLink.cableType);
            const strokeColor = isGroupSelected ? '#1677ff' : cableCfg?.color || '#334155';
            const badgeText = `${grp.groupDisplayName} (×${grp.items.length})`;

            cells.push(
              graph.createEdge({
                id: `bundle-${idA}-${idB}-${grp.groupKey}`,
                source: { cell: srcCellId },
                target: { cell: tgtCellId },
                vertices,
                connector: { name: 'smooth' },
                zIndex: 5,
                data: { kind: 'edge', id: edge.id },
                attrs: {
                  line: {
                    stroke: strokeColor,
                    strokeWidth: isGroupSelected ? 4 : 3,
                    strokeDasharray: cableCfg?.dashed ? '6 4' : 'none',
                    targetMarker: null,
                  },
                },
                labels: [
                  {
                    position: 0.5,
                    attrs: {
                      text: {
                        text: badgeText,
                        fontSize: 10,
                        fill: '#0f172a',
                        fontWeight: 600,
                        textAnchor: 'middle',
                        textVerticalAnchor: 'middle',
                      },
                      rect: {
                        fill: '#ffffff',
                        stroke: strokeColor,
                        strokeWidth: 1,
                        rx: 4,
                        ry: 4,
                        ref: 'text',
                        refWidth: 10,
                        refHeight: 4,
                        refX: -5,
                        refY: -2,
                      },
                    },
                  },
                ],
              })
            );
          } else {
            const groupSlotOffsets: number[] = [];

            for (const { edge: itemEdge, link: lnk } of grp.items) {
              const itemSrcPt = devPosMap.get(itemEdge.sourceDeviceId)!;
              const itemTgtPt = devPosMap.get(itemEdge.targetDeviceId)!;
              const itemSrcCellId = `dev-${itemEdge.sourceDeviceId}`;
              const itemTgtCellId = `dev-${itemEdge.targetDeviceId}`;
              const isSelected = selection.kind === 'edge' && selection.id === itemEdge.id;
              const dx = itemTgtPt.cx - itemSrcPt.cx;
              const dy = itemTgtPt.cy - itemSrcPt.cy;

              const isHorizontal = Math.abs(dy) < Math.abs(dx) * 0.45;
              const slotIdx = slotCursor++;
              const stagger = !isHorizontal && totalPairSlots > 1 ? (slotIdx % 2 === 0 ? -0.05 : 0.08) : 0;
              const clampPos = (p: number) => Math.max(0.12, Math.min(0.88, p));
              const srcPos = clampPos((isHorizontal ? 0.22 : dy < 0 ? 0.16 : 0.34) + stagger);
              const tgtPos = clampPos((isHorizontal ? 0.78 : dy > 0 ? 0.84 : 0.66) - stagger);

              const offsetPx = (slotIdx - (totalPairSlots - 1) / 2) * spacing;
              groupSlotOffsets.push(offsetPx);

              const cableCfg = cableColorMap.get(lnk.cableType);
              const strokeColor = isSelected ? '#1677ff' : cableCfg?.color || '#475569';

              const vertices =
                totalPairSlots > 1 && Math.abs(offsetPx) > 1
                  ? [
                      {
                        x: Math.round((itemSrcPt.cx + itemTgtPt.cx) / 2 + pairNx * offsetPx),
                        y: Math.round((itemSrcPt.cy + itemTgtPt.cy) / 2 + pairNy * offsetPx),
                      },
                    ]
                  : undefined;

              const labels = showPortLabelsOnCanvas
                ? [
                    ...(lnk.sourcePort
                      ? [
                          {
                            position: srcPos,
                            attrs: {
                              text: {
                                text: lnk.sourcePort,
                                fontSize: 10,
                                fontFamily: 'Consolas, Monaco, monospace',
                                fontWeight: 500,
                                fill: '#1e293b',
                                textAnchor: 'middle',
                                textVerticalAnchor: 'middle',
                              },
                              rect: {
                                fill: '#ffffff',
                                stroke: '#cbd5e1',
                                strokeWidth: 0.9,
                                rx: 4,
                                ry: 4,
                                ref: 'text',
                                refWidth: 10,
                                refHeight: 4,
                                refX: -5,
                                refY: -2,
                              },
                            },
                          },
                        ]
                      : []),
                    ...(lnk.targetPort
                      ? [
                          {
                            position: tgtPos,
                            attrs: {
                              text: {
                                text: lnk.targetPort,
                                fontSize: 10,
                                fontFamily: 'Consolas, Monaco, monospace',
                                fontWeight: 500,
                                fill: '#1e293b',
                                textAnchor: 'middle',
                                textVerticalAnchor: 'middle',
                              },
                              rect: {
                                fill: '#ffffff',
                                stroke: '#cbd5e1',
                                strokeWidth: 0.9,
                                rx: 4,
                                ry: 4,
                                ref: 'text',
                                refWidth: 10,
                                refHeight: 4,
                                refX: -5,
                                refY: -2,
                              },
                            },
                          },
                        ]
                      : []),
                  ]
                : [];

              cells.push(
                graph.createEdge({
                  id: `edge-${itemEdge.id}-lnk-${lnk.id}`,
                  source: { cell: itemSrcCellId },
                  target: { cell: itemTgtCellId },
                  vertices,
                  connector: { name: 'smooth' },
                  zIndex: 5,
                  data: { kind: 'edge', id: itemEdge.id, linkId: lnk.id },
                  attrs: {
                    line: {
                      stroke: strokeColor,
                      strokeWidth: isSelected ? 3 : 2,
                      strokeDasharray: cableCfg?.dashed ? '6 4' : 'none',
                      targetMarker: null,
                    },
                  },
                  labels,
                })
              );
            }

            // 独立的堆叠图例组虚线束线环（如 堆叠1、堆叠2 各自独立画一个虚线圈）
            if (grp.groupKind === 'stack' && grp.items.length >= 2) {
              const stackColor =
                cableColorMap.get(firstItem.link.cableType)?.color || '#8b5cf6';
              const avgOffsetPx =
                groupSlotOffsets.reduce((a, b) => a + b, 0) / groupSlotOffsets.length;
              const minOff = Math.min(...groupSlotOffsets);
              const maxOff = Math.max(...groupSlotOffsets);

              const midX = (srcPt.cx + tgtPt.cx) / 2 + pairNx * avgOffsetPx;
              const midY = (srcPt.cy + tgtPt.cy) / 2 + pairNy * avgOffsetPx;
              const ringW = 18;
              const ringH = Math.max(34, maxOff - minOff + 22);
              const angleDeg = (Math.atan2(pairDy, pairDx) * 180) / Math.PI;

              cells.push(
                graph.createNode({
                  id: `stack-ring-${idA}-${idB}-${grp.groupKey}`,
                  shape: 'ellipse',
                  x: Math.round(midX - ringW / 2),
                  y: Math.round(midY - ringH / 2),
                  width: ringW,
                  height: ringH,
                  angle: angleDeg,
                  zIndex: 8,
                  data: { kind: 'edge', id: edge.id },
                  attrs: {
                    body: {
                      fill: 'transparent',
                      stroke: isGroupSelected ? '#1677ff' : stackColor,
                      strokeWidth: 2,
                      strokeDasharray: '4 3',
                      cursor: 'pointer',
                    },
                  },
                })
              );
            }
          }
        }
      }

      // 增量同步节点与连线（保留已有节点实例，避免销毁 Transform 缩放手柄）
      const targetIds = new Set(cells.map((c) => c.id));
      for (const existing of graph.getCells()) {
        if (!targetIds.has(existing.id)) {
          graph.removeCell(existing);
        }
      }

      for (const nextCell of cells) {
        const existing = graph.getCellById(nextCell.id);
        if (!existing) {
          graph.addCell(nextCell);
        } else if (existing.isNode() && nextCell.isNode()) {
          const curPos = existing.position();
          const nxtPos = nextCell.position();
          if (curPos.x !== nxtPos.x || curPos.y !== nxtPos.y) {
            existing.position(nxtPos.x, nxtPos.y);
          }
          const curSize = existing.size();
          const nxtSize = nextCell.size();
          if (curSize.width !== nxtSize.width || curSize.height !== nxtSize.height) {
            existing.resize(nxtSize.width, nxtSize.height);
          }
          if (existing.getAngle() !== nextCell.getAngle()) {
            existing.rotate(nextCell.getAngle(), { absolute: true });
          }
          const nxtZ = nextCell.getZIndex();
          if (nxtZ !== undefined && existing.getZIndex() !== nxtZ) {
            existing.setZIndex(nxtZ);
          }
          existing.setAttrs(nextCell.getAttrs());
          existing.setData(nextCell.getData(), { overwrite: true });
        } else if (existing.isEdge() && nextCell.isEdge()) {
          existing.setSource(nextCell.getSource());
          existing.setTarget(nextCell.getTarget());
          existing.setVertices(nextCell.getVertices());
          existing.setAttrs(nextCell.getAttrs());
          existing.setLabels(nextCell.getLabels());
          existing.setData(nextCell.getData(), { overwrite: true });
        }
      }
    } finally {
      isSyncingRef.current = false;
    }
  }, [
    currentProject,
    selection,
    showPortLabelsOnCanvas,
    edgeDisplayMode,
    canvasLayers,
  ]);

  // 接收待摆放设备池拖拽落点
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData('application/nettopo-drag');
    if (!raw || !graphRef.current) return;
    try {
      const payload = JSON.parse(raw) as { type: 'pool-device'; deviceId: string };
      if (payload.type === 'pool-device') {
        const pt = graphRef.current.clientToLocal(e.clientX, e.clientY);
        updateDevicePosition(payload.deviceId, Math.round(pt.x - 48), Math.round(pt.y - 41), true);
        setSelection({ kind: 'device', id: payload.deviceId });
      }
    } catch {
      // ignore
    }
  };

  // 绘制模式下的鼠标交互处理（自由线 / 直线 / 文字）
  const handleOverlayMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !annotationTool || !graphRef.current || !containerRef.current) return;
    e.stopPropagation();
    const graph = graphRef.current;
    const rect = containerRef.current.getBoundingClientRect();
    const screenPt = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const localRaw = graph.clientToLocal(e.clientX, e.clientY);
    const localPt = { x: Math.round(localRaw.x), y: Math.round(localRaw.y) };

    if (annotationTool === 'text') {
      setTextModal({
        open: true,
        mode: 'create',
        x: localPt.x,
        y: localPt.y,
        text: '',
        fontSize: annotationStyle.fontSize,
        fontWeight: annotationStyle.fontWeight,
        color: annotationStyle.color,
        layer: annotationStyle.layer,
      });
      return;
    }

    const nextDraft = {
      kind: annotationTool,
      screenPts: [screenPt],
      localPts: [localPt],
    };
    drawDraftRef.current = nextDraft;
    setDrawDraft(nextDraft);
  };

  const handleOverlayMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const cur = drawDraftRef.current;
    if (!cur || !graphRef.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    let sx = e.clientX - rect.left;
    let sy = e.clientY - rect.top;
    const localRaw = graphRef.current.clientToLocal(e.clientX, e.clientY);
    let lx = Math.round(localRaw.x);
    let ly = Math.round(localRaw.y);

    if (cur.kind === 'line') {
      const s0 = cur.screenPts[0];
      const l0 = cur.localPts[0];
      // 按住 Shift 直线自动吸附水平 / 垂直 / 45°
      if (e.shiftKey) {
        const dx = lx - l0.x;
        const dy = ly - l0.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0) {
          const snappedAngle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
          lx = Math.round(l0.x + Math.cos(snappedAngle) * dist);
          ly = Math.round(l0.y + Math.sin(snappedAngle) * dist);
          const sdx = sx - s0.x;
          const sdy = sy - s0.y;
          const sdist = Math.hypot(sdx, sdy);
          sx = s0.x + Math.cos(snappedAngle) * sdist;
          sy = s0.y + Math.sin(snappedAngle) * sdist;
        }
      }
      const updated = {
        ...cur,
        screenPts: [s0, { x: sx, y: sy }],
        localPts: [l0, { x: lx, y: ly }],
      };
      drawDraftRef.current = updated;
      setDrawDraft(updated);
      return;
    }

    const lastLocal = cur.localPts[cur.localPts.length - 1];
    if (Math.hypot(lx - lastLocal.x, ly - lastLocal.y) < 3) return;
    const updated = {
      ...cur,
      screenPts: [...cur.screenPts, { x: sx, y: sy }],
      localPts: [...cur.localPts, { x: lx, y: ly }],
    };
    drawDraftRef.current = updated;
    setDrawDraft(updated);
  };

  const finishDrawDraft = () => {
    const cur = drawDraftRef.current;
    drawDraftRef.current = null;
    setDrawDraft(null);
    if (!cur || cur.localPts.length < 2) return;
    const p0 = cur.localPts[0];
    const pLast = cur.localPts[cur.localPts.length - 1];
    if (cur.kind === 'line' && Math.hypot(pLast.x - p0.x, pLast.y - p0.y) < 4) return;

    const created = addAnnotation({
      kind: cur.kind,
      layer: annotationStyle.layer,
      color: annotationStyle.color,
      points: cur.localPts,
      strokeWidth: annotationStyle.strokeWidth,
      lineStyle: annotationStyle.lineStyle,
      arrow: annotationStyle.arrow,
    });
    setSelection({ kind: 'annotation', id: created.id });
  };

  return (
    <div
      ref={wrapperRef}
      className={`relative w-full h-full overflow-hidden bg-white ${
        connectMode ? 'cursor-crosshair' : ''
      }`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      onClick={() => ctxMenu.visible && setCtxMenu((m) => ({ ...m, visible: false }))}
    >
      <div ref={containerRef} className="w-full h-full" />

      {/* 画布标注绘制交互覆盖层（激活自由线 / 直线 / 文字时接管拖拽与点击，不影响滚轮缩放平移） */}
      {annotationTool && (
        <div
          data-annotation-overlay="true"
          className={`absolute inset-0 z-[15] ${
            annotationTool === 'text' ? 'cursor-text' : 'cursor-crosshair'
          }`}
          onMouseDown={handleOverlayMouseDown}
          onMouseMove={handleOverlayMouseMove}
          onMouseUp={finishDrawDraft}
          onMouseLeave={finishDrawDraft}
        >
          {drawDraft && drawDraft.screenPts.length >= 2 && (() => {
            const scale = graphRef.current?.zoom() ?? 1;
            const sw = Math.max(1, annotationStyle.strokeWidth * scale);
            const d = drawDraft.screenPts
              .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
              .join(' ');
            const dashArray =
              annotationStyle.lineStyle === 'dashed'
                ? `${Math.max(6, sw * 2.6)} ${Math.max(4, sw * 1.8)}`
                : undefined;
            const pts = drawDraft.screenPts;
            const endArrow =
              annotationStyle.arrow === 'single' || annotationStyle.arrow === 'double'
                ? buildArrowPath(pts[pts.length - 1], pts[pts.length - 2], sw)
                : '';
            const startArrow =
              annotationStyle.arrow === 'double'
                ? buildArrowPath(pts[0], pts[1], sw)
                : '';
            return (
              <svg className="w-full h-full pointer-events-none">
                <path
                  d={d}
                  fill="none"
                  stroke={annotationStyle.color}
                  strokeWidth={sw}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={dashArray}
                />
                {endArrow && <path d={endArrow} fill={annotationStyle.color} />}
                {startArrow && <path d={startArrow} fill={annotationStyle.color} />}
              </svg>
            );
          })()}
        </div>
      )}

      {/* 拓扑画布右上角专属控制条（仅在拓扑绘制页显示） */}
      <div className="absolute right-4 top-3 z-20 bg-white/90 backdrop-blur-md border border-slate-200/80 rounded-xl shadow-sm px-3 py-1.5 flex items-center gap-3 text-xs text-slate-600 select-none">
        <span className="flex items-center gap-1.5">
          接口标注
          <Switch
            size="small"
            checked={showPortLabelsOnCanvas}
            onChange={setShowPortLabelsOnCanvas}
          />
        </span>
        <span className="flex items-center gap-1.5">
          聚合显示
          <Switch
            size="small"
            checked={edgeDisplayMode === 'bundled'}
            onChange={(v) => setEdgeDisplayMode(v ? 'bundled' : 'parallel')}
          />
        </span>
        <span className="flex items-center gap-1.5">
          图例
          <Switch size="small" checked={showLegendOnCanvas} onChange={setShowLegendOnCanvas} />
        </span>

        <span className="text-slate-200">|</span>

        <Space size={4}>
          <Button
            size="small"
            icon={<UploadOutlined />}
            onClick={() => drawioInputRef.current?.click()}
          >
            导入 .drawio
          </Button>
          <Dropdown
            menu={{
              items: [
                {
                  key: 'png',
                  icon: <FileImageOutlined />,
                  label: '导出高清拓扑图 (PNG)',
                  onClick: () => canvasRef.current?.exportPng(),
                },
                {
                  key: 'svg',
                  icon: <FileImageOutlined />,
                  label: '导出矢量拓扑图 (SVG)',
                  onClick: () => canvasRef.current?.exportSvg(),
                },
                { type: 'divider' },
                {
                  key: 'drawio',
                  icon: <ApartmentOutlined />,
                  label: '导出 draw.io (.drawio)',
                  onClick: () => {
                    if (!currentProject) return;
                    exportDrawioFile(currentProject);
                    message.success('已导出 .drawio 文件');
                  },
                },
              ],
            }}
          >
            <Button size="small" type="primary" ghost icon={<DownloadOutlined />}>
              导出图纸
            </Button>
          </Dropdown>
        </Space>

        <input
          ref={drawioInputRef}
          type="file"
          accept=".drawio,.xml"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              const text = await f.text();
              const proj = parseDrawioXml(text, f.name);
              await importFullProject(proj);
              message.success(`已导入 draw.io 拓扑「${proj.name}」`);
            } catch (err) {
              message.error((err as Error).message);
            } finally {
              e.target.value = '';
            }
          }}
        />
      </div>

      {/* 连线模式提示条 */}
      {connectMode && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 bg-orange-500 text-white text-xs font-medium px-4 py-1.5 rounded-full shadow-md flex items-center gap-3">
          <span>
            {connectSourceRef.current
              ? '请点击目标设备以选择互联接口'
              : '连线模式：请依次点击源设备和目标设备（按 Esc 退出）'}
          </span>
          <button
            className="bg-white/20 hover:bg-white/30 text-white border-0 rounded px-2 py-0.5 cursor-pointer text-[11px]"
            onClick={() => {
              connectSourceRef.current = null;
              setConnectMode(false);
            }}
          >
            退出
          </button>
        </div>
      )}

      {/* 标注绘制模式提示条 */}
      {annotationTool && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 bg-blue-600 text-white text-xs font-medium px-4 py-1.5 rounded-full shadow-md flex items-center gap-3">
          <span>
            {annotationTool === 'text'
              ? '文字标注模式：点击画布任意位置输入文字（按 Esc 退出）'
              : annotationTool === 'line'
              ? '直线标注模式：按住左键拖拽绘制，按住 Shift 吸附水平/垂直（按 Esc 退出）'
              : '自由线标注模式：按住左键自由绘制（按 Esc 退出）'}
          </span>
          <button
            className="bg-white/20 hover:bg-white/30 text-white border-0 rounded px-2 py-0.5 cursor-pointer text-[11px]"
            onClick={() => setAnnotationTool(null)}
          >
            退出绘制
          </button>
        </div>
      )}

      {/* 左下角 Visio 快捷操作提示 */}
      <div className="absolute left-4 bottom-3 z-10 bg-white/85 backdrop-blur-sm border border-slate-200/80 rounded-lg px-2.5 py-1 text-[11px] text-slate-500 select-none shadow-sm">
        <span className="font-medium text-slate-600">画布操作：</span>
        Ctrl+滚轮 缩放 · Shift+滚轮 左右 · Alt+滚轮 上下
      </div>

      {/* 右下角线缆图例（支持直接编辑） */}
      {showLegendOnCanvas && currentProject && (
        <div className="absolute right-4 bottom-4 z-10 bg-white/90 backdrop-blur-md border border-slate-200/80 rounded-xl shadow-lg px-3.5 py-2.5 text-xs min-w-[130px]">
          <div className="font-semibold text-slate-700 mb-1.5 flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
              线缆图例
            </span>
            <Button
              size="small"
              type="text"
              className="h-5 px-1 text-slate-400 hover:text-blue-600"
              icon={<EditOutlined />}
              title="编辑线缆图例"
              onClick={() => {
                setDraftCables(structuredClone(currentProject.settings.cableTypes));
                setLegendModalOpen(true);
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            {currentProject.settings.cableTypes.map((ct) => (
              <div key={ct.name} className="flex items-center gap-2.5">
                <span
                  className="inline-block w-6"
                  style={{
                    height: 0,
                    borderTopWidth: 2.5,
                    borderTopStyle: ct.dashed ? 'dashed' : 'solid',
                    borderTopColor: ct.color,
                  }}
                />
                <span className="text-slate-600">{ct.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 编辑线缆图例弹窗 */}
      <Modal
        title="编辑线缆图例（线缆类型与配色）"
        open={legendModalOpen}
        width={520}
        onCancel={() => setLegendModalOpen(false)}
        onOk={() => {
          if (!currentProject) return;
          const cleaned = draftCables.filter((c) => c.name.trim());
          updateSettings(
            {
              ...currentProject.settings,
              cableTypes: cleaned,
            },
            legendSaveDefault
          );
          setLegendModalOpen(false);
          message.success(
            legendSaveDefault ? '线缆图例已更新，并设为新建项目默认参数' : '线缆图例已更新'
          );
        }}
        okText="保存图例"
      >
        <div className="space-y-2.5 text-xs pt-2">
          <Checkbox
            checked={legendSaveDefault}
            onChange={(e) => setLegendSaveDefault(e.target.checked)}
            className="text-xs text-slate-600"
          >
            同时设为新建项目的默认线缆图例
          </Checkbox>
          {draftCables.map((ct, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 bg-slate-50/50"
            >
              <Input
                size="small"
                className="flex-1"
                placeholder="线缆类型名称（如 光纤）"
                value={ct.name}
                onChange={(e) => {
                  const next = [...draftCables];
                  next[idx] = { ...ct, name: e.target.value };
                  setDraftCables(next);
                }}
              />
              <input
                type="color"
                value={ct.color}
                onChange={(e) => {
                  const next = [...draftCables];
                  next[idx] = { ...ct, color: e.target.value };
                  setDraftCables(next);
                }}
                className="w-8 h-6 p-0 border border-slate-300 rounded cursor-pointer bg-white"
              />
              <Radio.Group
                size="small"
                value={!!ct.dashed}
                onChange={(e) => {
                  const next = [...draftCables];
                  next[idx] = { ...ct, dashed: e.target.value };
                  setDraftCables(next);
                }}
              >
                <Radio.Button value={false}>实线</Radio.Button>
                <Radio.Button value={true}>虚线</Radio.Button>
              </Radio.Group>
              <Popconfirm
                title="确认删除该图例项？"
                onConfirm={() => setDraftCables(draftCables.filter((_, i) => i !== idx))}
              >
                <Button size="small" type="text" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            </div>
          ))}
          <Button
            size="small"
            type="dashed"
            block
            icon={<PlusOutlined />}
            onClick={() =>
              setDraftCables([
                ...draftCables,
                { name: '新线缆类型', color: '#10b981', dashed: false },
              ])
            }
          >
            新增线缆图例
          </Button>
        </div>
      </Modal>

      {/* 编辑网络区域样式弹窗 */}
      <Modal
        title="编辑网络区域样式"
        open={zoneEditModal.open}
        width={440}
        onCancel={() => setZoneEditModal((m) => ({ ...m, open: false }))}
        onOk={() => {
          updateZone(zoneEditModal.id, {
            name: zoneEditModal.name.trim() || '网络区域',
            color: zoneEditModal.color,
            filled: zoneEditModal.filled,
            borderStyle: zoneEditModal.borderStyle,
            fontSize: zoneEditModal.fontSize,
          });
          if (zoneSaveDefault && currentProject) {
            updateSettings(
              {
                ...currentProject.settings,
                zoneDefaults: {
                  color: zoneEditModal.color,
                  filled: zoneEditModal.filled,
                  borderStyle: zoneEditModal.borderStyle,
                  fontSize: zoneEditModal.fontSize,
                },
              },
              true
            );
          }
          setZoneEditModal((m) => ({ ...m, open: false }));
          message.success(
            zoneSaveDefault
              ? '区域样式已更新，并设为新建区域及新项目默认参数'
              : '区域样式已更新'
          );
        }}
        okText="保存样式"
      >
        <div className="space-y-3 text-xs pt-2">
          <Checkbox
            checked={zoneSaveDefault}
            onChange={(e) => setZoneSaveDefault(e.target.checked)}
            className="text-xs text-slate-600"
          >
            同时设为新建区域及新项目的默认边框样式
          </Checkbox>
          <div>
            <div className="text-slate-500 mb-1">区域名称</div>
            <Input
              value={zoneEditModal.name}
              onChange={(e) => setZoneEditModal((m) => ({ ...m, name: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-slate-500 mb-1">填充方式</div>
              <Radio.Group
                size="small"
                value={zoneEditModal.filled}
                onChange={(e) => setZoneEditModal((m) => ({ ...m, filled: e.target.value }))}
              >
                <Radio.Button value={true}>实心底色</Radio.Button>
                <Radio.Button value={false}>空心透明</Radio.Button>
              </Radio.Group>
            </div>
            <div>
              <div className="text-slate-500 mb-1">边框线型</div>
              <Radio.Group
                size="small"
                value={zoneEditModal.borderStyle}
                onChange={(e) =>
                  setZoneEditModal((m) => ({ ...m, borderStyle: e.target.value }))
                }
              >
                <Radio.Button value="dashed">虚线</Radio.Button>
                <Radio.Button value="solid">实线</Radio.Button>
              </Radio.Group>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-slate-500 mb-1">区域主题颜色</div>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={zoneEditModal.color}
                  onChange={(e) => setZoneEditModal((m) => ({ ...m, color: e.target.value }))}
                  className="w-9 h-7 p-0 border border-slate-300 rounded cursor-pointer bg-white"
                />
                <Space size={4}>
                  {['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#475569'].map(
                    (preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setZoneEditModal((m) => ({ ...m, color: preset }))}
                        style={{ backgroundColor: preset }}
                        className="w-4 h-4 rounded-full border border-white shadow cursor-pointer"
                      />
                    )
                  )}
                </Space>
              </div>
            </div>

            <div>
              <div className="text-slate-500 mb-1">标题字体大小 (px)</div>
              <InputNumber
                size="small"
                className="w-full"
                min={10}
                max={32}
                value={zoneEditModal.fontSize}
                onChange={(v) =>
                  setZoneEditModal((m) => ({ ...m, fontSize: v || 15 }))
                }
              />
            </div>
          </div>
        </div>
      </Modal>

      {/* 新建 / 编辑文字标注弹窗 */}
      <Modal
        title={textModal.mode === 'create' ? '添加画布文字标注' : '编辑文字标注'}
        open={textModal.open}
        width={420}
        onCancel={() => setTextModal((m) => ({ ...m, open: false }))}
        onOk={() => {
          const clean = textModal.text.trim();
          if (!clean) {
            message.warning('请输入标注文字内容');
            return;
          }
          if (textModal.mode === 'create') {
            const created = addAnnotation({
              kind: 'text',
              x: textModal.x,
              y: textModal.y,
              text: clean,
              fontSize: textModal.fontSize,
              fontWeight: textModal.fontWeight,
              color: textModal.color,
              layer: textModal.layer,
            });
            setSelection({ kind: 'annotation', id: created.id });
          } else if (textModal.id) {
            updateAnnotation(textModal.id, {
              text: clean,
              fontSize: textModal.fontSize,
              fontWeight: textModal.fontWeight,
              color: textModal.color,
              layer: textModal.layer,
            });
          }
          setTextModal((m) => ({ ...m, open: false }));
        }}
        okText="确认保存"
      >
        <div className="space-y-3 text-xs pt-2">
          <div>
            <div className="text-slate-500 mb-1">标注文字（支持多行换行）</div>
            <Input.TextArea
              autoFocus
              rows={3}
              placeholder="输入标注文字，如：DMZ 隔离区 / 业务流量走向..."
              value={textModal.text}
              onChange={(e) => setTextModal((m) => ({ ...m, text: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-slate-500 mb-1">字号 (px)</div>
              <InputNumber
                size="small"
                className="w-full"
                min={10}
                max={72}
                value={textModal.fontSize}
                onChange={(v) => setTextModal((m) => ({ ...m, fontSize: Number(v) || 20 }))}
              />
            </div>
            <div>
              <div className="text-slate-500 mb-1">字重</div>
              <Radio.Group
                size="small"
                value={textModal.fontWeight}
                onChange={(e) => setTextModal((m) => ({ ...m, fontWeight: e.target.value }))}
              >
                <Radio.Button value="bold">加粗</Radio.Button>
                <Radio.Button value="normal">常规</Radio.Button>
              </Radio.Group>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-slate-500 mb-1">颜色</div>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={textModal.color}
                  onChange={(e) => setTextModal((m) => ({ ...m, color: e.target.value }))}
                  className="w-8 h-6 p-0 border border-slate-300 rounded cursor-pointer bg-white"
                />
                {['#ef4444', '#22c55e', '#3b82f6', '#f59e0b', '#8b5cf6', '#0f172a'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setTextModal((m) => ({ ...m, color: c }))}
                    style={{ backgroundColor: c }}
                    className="w-4 h-4 rounded-full border border-white shadow cursor-pointer"
                  />
                ))}
              </div>
            </div>
            <div>
              <div className="text-slate-500 mb-1">图层位置</div>
              <Radio.Group
                size="small"
                value={textModal.layer}
                onChange={(e) => setTextModal((m) => ({ ...m, layer: e.target.value }))}
              >
                <Radio.Button value="behind">设备后</Radio.Button>
                <Radio.Button value="front">设备前</Radio.Button>
              </Radio.Group>
            </div>
          </div>
        </div>
      </Modal>

      {/* 编辑线条标注样式弹窗 */}
      <Modal
        title="编辑线条标注样式"
        open={lineEditModal.open}
        width={420}
        onCancel={() => setLineEditModal((m) => ({ ...m, open: false }))}
        onOk={() => {
          updateAnnotation(lineEditModal.id, {
            color: lineEditModal.color,
            strokeWidth: lineEditModal.strokeWidth,
            lineStyle: lineEditModal.lineStyle,
            arrow: lineEditModal.arrow,
            layer: lineEditModal.layer,
          });
          setLineEditModal((m) => ({ ...m, open: false }));
          message.success('线条标注样式已更新');
        }}
        okText="保存样式"
      >
        <div className="space-y-3 text-xs pt-2">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-slate-500 mb-1">线型</div>
              <Radio.Group
                size="small"
                value={lineEditModal.lineStyle}
                onChange={(e) => setLineEditModal((m) => ({ ...m, lineStyle: e.target.value }))}
              >
                <Radio.Button value="solid">实线</Radio.Button>
                <Radio.Button value="dashed">虚线</Radio.Button>
              </Radio.Group>
            </div>
            <div>
              <div className="text-slate-500 mb-1">粗细 (px)</div>
              <InputNumber
                size="small"
                className="w-full"
                min={1}
                max={16}
                value={lineEditModal.strokeWidth}
                onChange={(v) => setLineEditModal((m) => ({ ...m, strokeWidth: Number(v) || 3 }))}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-slate-500 mb-1">箭头方向</div>
              <Radio.Group
                size="small"
                value={lineEditModal.arrow}
                onChange={(e) => setLineEditModal((m) => ({ ...m, arrow: e.target.value }))}
              >
                <Radio.Button value="none">无</Radio.Button>
                <Radio.Button value="single">单向</Radio.Button>
                <Radio.Button value="double">双向</Radio.Button>
              </Radio.Group>
            </div>
            <div>
              <div className="text-slate-500 mb-1">图层位置</div>
              <Radio.Group
                size="small"
                value={lineEditModal.layer}
                onChange={(e) => setLineEditModal((m) => ({ ...m, layer: e.target.value }))}
              >
                <Radio.Button value="behind">设备后</Radio.Button>
                <Radio.Button value="front">设备前</Radio.Button>
              </Radio.Group>
            </div>
          </div>
          <div>
            <div className="text-slate-500 mb-1">颜色</div>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={lineEditModal.color}
                onChange={(e) => setLineEditModal((m) => ({ ...m, color: e.target.value }))}
                className="w-9 h-7 p-0 border border-slate-300 rounded cursor-pointer bg-white"
              />
              {['#ef4444', '#22c55e', '#3b82f6', '#f59e0b', '#8b5cf6', '#0f172a'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setLineEditModal((m) => ({ ...m, color: c }))}
                  style={{ backgroundColor: c }}
                  className="w-5 h-5 rounded-full border border-white shadow cursor-pointer"
                />
              ))}
            </div>
          </div>
        </div>
      </Modal>

      {/* 右键上下文菜单 (EVE-NG Context Menu) */}
      {ctxMenu.visible && (
        <div
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          className="fixed z-50 w-44 bg-white rounded-lg shadow-lg border border-slate-200 py-1 text-xs text-slate-700 select-none"
          onClick={(e) => e.stopPropagation()}
        >
          {ctxMenu.target.kind === 'device' && (() => {
            const devId = ctxMenu.target.id;
            return (
              <>
                <div
                  className="px-3 py-1.5 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                  onClick={() => {
                    setCtxMenu((m) => ({ ...m, visible: false }));
                    openAddNodeModal({ mode: 'edit', editDeviceId: devId });
                  }}
                >
                  ✏️ 编辑设备与端口
                </div>
                <div
                  className="px-3 py-1.5 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                  onClick={() => {
                    setCtxMenu((m) => ({ ...m, visible: false }));
                    connectSourceRef.current = devId;
                    setConnectMode(true);
                  }}
                >
                  🔌 连接到其他设备...
                </div>
                <div
                  className="px-3 py-1.5 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                  onClick={() => {
                    setCtxMenu((m) => ({ ...m, visible: false }));
                    const copy = duplicateDevice(devId);
                    if (copy) setSelection({ kind: 'device', id: copy.id });
                  }}
                >
                  📋 克隆设备
                </div>
                <div
                  className="px-3 py-1.5 hover:bg-slate-100 cursor-pointer"
                  onClick={() => {
                    setCtxMenu((m) => ({ ...m, visible: false }));
                    removeDeviceFromCanvas(devId);
                    setSelection({ kind: 'none' });
                  }}
                >
                  📥 移回待摆放池
                </div>
                <div className="my-1 border-t border-slate-100" />
                <div
                  className="px-3 py-1.5 hover:bg-red-50 text-red-600 cursor-pointer"
                  onClick={() => {
                    setCtxMenu((m) => ({ ...m, visible: false }));
                    deleteDevicePermanently(devId);
                    setSelection({ kind: 'none' });
                  }}
                >
                  🗑️ 删除设备
                </div>
              </>
            );
          })()}

          {ctxMenu.target.kind === 'edge' && (() => {
            const edgeId = ctxMenu.target.id;
            const edgeObj = currentProject?.edges.find((e) => e.id === edgeId);
            return (
              <>
                <div
                  className="px-3 py-1.5 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                  onClick={() => {
                    setCtxMenu((m) => ({ ...m, visible: false }));
                    if (edgeObj) {
                      openConnectModal({
                        mode: 'edit',
                        sourceDeviceId: edgeObj.sourceDeviceId,
                        targetDeviceId: edgeObj.targetDeviceId,
                        edgeId: edgeObj.id,
                      });
                    }
                  }}
                >
                  🔌 编辑互联接口
                </div>
                <div
                  className="px-3 py-1.5 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                  onClick={() => {
                    setCtxMenu((m) => ({ ...m, visible: false }));
                    swapEdgeDirection(edgeId);
                  }}
                >
                  ⇄ 互换本端 / 对端
                </div>
                <div className="my-1 border-t border-slate-100" />
                <div
                  className="px-3 py-1.5 hover:bg-red-50 text-red-600 cursor-pointer"
                  onClick={() => {
                    setCtxMenu((m) => ({ ...m, visible: false }));
                    deleteEdge(edgeId);
                    setSelection({ kind: 'none' });
                  }}
                >
                  🗑️ 删除连线
                </div>
              </>
            );
          })()}

          {ctxMenu.target.kind === 'zone' && (() => {
            const zoneId = ctxMenu.target.id;
            const z = currentProject?.zones.find((item) => item.id === zoneId);
            return (
              <>
                <div
                  className="px-3 py-1.5 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                  onClick={() => {
                    setCtxMenu((m) => ({ ...m, visible: false }));
                    if (z) {
                      const hex = z.color?.startsWith('#') ? z.color : '#3b82f6';
                      setZoneEditModal({
                        open: true,
                        id: z.id,
                        name: z.name,
                        color: hex,
                        filled: z.filled !== false,
                        borderStyle: z.borderStyle ?? 'dashed',
                        fontSize: z.fontSize ?? 15,
                      });
                    }
                  }}
                >
                  ✏️ 编辑区域样式
                </div>
                <div className="my-1 border-t border-slate-100" />
                <div
                  className="px-3 py-1.5 hover:bg-red-50 text-red-600 cursor-pointer"
                  onClick={() => {
                    setCtxMenu((m) => ({ ...m, visible: false }));
                    deleteZone(zoneId);
                    setSelection({ kind: 'none' });
                  }}
                >
                  🗑️ 删除区域框
                </div>
              </>
            );
          })()}

          {ctxMenu.target.kind === 'annotation' && (() => {
            const annId = ctxMenu.target.id;
            const ann: CanvasAnnotation | undefined = currentProject?.annotations?.find(
              (a) => a.id === annId
            );
            if (!ann) return null;
            const nextLayer: AnnotationLayer = ann.layer === 'front' ? 'behind' : 'front';
            return (
              <>
                <div
                  className="px-3 py-1.5 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                  onClick={() => {
                    setCtxMenu((m) => ({ ...m, visible: false }));
                    if (ann.kind === 'text') {
                      setTextModal({
                        open: true,
                        mode: 'edit',
                        id: ann.id,
                        x: ann.x ?? 200,
                        y: ann.y ?? 200,
                        text: ann.text ?? '',
                        fontSize: ann.fontSize ?? 20,
                        fontWeight: ann.fontWeight ?? 'bold',
                        color: ann.color || '#ef4444',
                        layer: ann.layer ?? 'behind',
                      });
                    } else {
                      setLineEditModal({
                        open: true,
                        id: ann.id,
                        color: ann.color || '#ef4444',
                        strokeWidth: ann.strokeWidth ?? 3,
                        lineStyle: ann.lineStyle ?? 'solid',
                        arrow: ann.arrow ?? 'none',
                        layer: ann.layer ?? 'behind',
                      });
                    }
                  }}
                >
                  ✏️ {ann.kind === 'text' ? '编辑文字与样式' : '编辑线条样式'}
                </div>
                <div
                  className="px-3 py-1.5 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                  onClick={() => {
                    setCtxMenu((m) => ({ ...m, visible: false }));
                    updateAnnotation(ann.id, { layer: nextLayer });
                    message.success(
                      nextLayer === 'front' ? '已移至「设备前」图层' : '已移至「设备后」图层'
                    );
                  }}
                >
                  📑 {nextLayer === 'front' ? '置于设备前' : '置于设备后'}
                </div>
                <div className="my-1 border-t border-slate-100" />
                <div
                  className="px-3 py-1.5 hover:bg-red-50 text-red-600 cursor-pointer"
                  onClick={() => {
                    setCtxMenu((m) => ({ ...m, visible: false }));
                    deleteAnnotation(ann.id);
                    setSelection({ kind: 'none' });
                  }}
                >
                  🗑️ 删除标注
                </div>
              </>
            );
          })()}

          {ctxMenu.target.kind === 'blank' && (
            <>
              <div
                className="px-3 py-1.5 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                onClick={() => {
                  setCtxMenu((m) => ({ ...m, visible: false }));
                  openAddNodeModal({
                    mode: 'create',
                    defaultX: ctxMenu.canvasX - 48,
                    defaultY: ctxMenu.canvasY - 41,
                  });
                }}
              >
                ➕ 添加节点 (Node)
              </div>
              <div
                className="px-3 py-1.5 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                onClick={() => {
                  setCtxMenu((m) => ({ ...m, visible: false }));
                  const zd = currentProject?.settings.zoneDefaults;
                  const z = addZone({
                    name: `网络区域_${(currentProject?.zones.length ?? 0) + 1}`,
                    x: ctxMenu.canvasX - 150,
                    y: ctxMenu.canvasY - 100,
                    width: 360,
                    height: 240,
                    color: zd?.color ?? '#3b82f6',
                    filled: zd?.filled ?? true,
                    borderStyle: zd?.borderStyle ?? 'dashed',
                    fontSize: zd?.fontSize ?? 15,
                  });
                  setSelection({ kind: 'zone', id: z.id });
                }}
              >
                ⬜ 添加网络区域 (Zone)
              </div>
              <div
                className="px-3 py-1.5 hover:bg-slate-100 cursor-pointer"
                onClick={() => {
                  setCtxMenu((m) => ({ ...m, visible: false }));
                  canvasRef.current?.zoomToFit();
                }}
              >
                🔍 适应画布
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
