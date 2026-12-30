import React, { useMemo } from 'react';
import { Badge, Divider, Tooltip } from 'antd';
import {
  ApiOutlined,
  BorderOutlined,
  CheckCircleOutlined,
  CompressOutlined,
  DatabaseOutlined,
  EditOutlined,
  PlusSquareOutlined,
  TableOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
} from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';
import { validateTopology } from '../../core/validator';
import { CanvasHandle } from '../canvas/TopologyCanvas';
import { AnnotationToolbar } from '../canvas/AnnotationToolbar';

interface FloatingLeftBarProps {
  canvasRef: React.MutableRefObject<CanvasHandle | null>;
}

export const FloatingLeftBar: React.FC<FloatingLeftBarProps> = ({ canvasRef }) => {
  const currentProject = useProjectStore((s) => s.currentProject);
  const addZone = useProjectStore((s) => s.addZone);

  const connectMode = useUIStore((s) => s.connectMode);
  const setConnectMode = useUIStore((s) => s.setConnectMode);
  const annotationPanelOpen = useUIStore((s) => s.annotationPanelOpen);
  const setAnnotationPanelOpen = useUIStore((s) => s.setAnnotationPanelOpen);
  const annotationTool = useUIStore((s) => s.annotationTool);
  const openAddNodeModal = useUIStore((s) => s.openAddNodeModal);
  const setPoolDrawerOpen = useUIStore((s) => s.setPoolDrawerOpen);
  const setLinksDrawerOpen = useUIStore((s) => s.setLinksDrawerOpen);
  const setLinksDrawerTab = useUIStore((s) => s.setLinksDrawerTab);
  const setSelection = useUIStore((s) => s.setSelection);

  const annotationCount = (currentProject?.annotations ?? []).length;

  const unplacedCount = useMemo(
    () => (currentProject?.devices ?? []).filter((d) => !d.canvas?.placed).length,
    [currentProject]
  );

  const linkCount = useMemo(
    () => (currentProject?.edges ?? []).reduce((acc, e) => acc + e.links.length, 0),
    [currentProject]
  );

  const errorCount = useMemo(() => {
    if (!currentProject) return 0;
    return validateTopology(currentProject.devices, currentProject.edges).filter(
      (i) => i.severity === 'error'
    ).length;
  }, [currentProject]);

  const btnClass =
    'w-10 h-10 flex items-center justify-center rounded-xl text-slate-600 hover:bg-blue-50 hover:text-blue-600 cursor-pointer transition-all text-base border-0 bg-transparent active:scale-95';

  return (
    <>
    <div className="fixed left-3.5 top-28 z-20 bg-white/90 backdrop-blur-md border border-slate-200/80 rounded-2xl shadow-[0_8px_24px_rgba(15,23,42,0.08)] p-1.5 flex flex-col items-center gap-1 select-none">
      <Tooltip title="添加节点 (Add Node)" placement="right">
        <button
          className={btnClass}
          onClick={() => openAddNodeModal({ mode: 'create', defaultX: 260, defaultY: 180 })}
        >
          <PlusSquareOutlined />
        </button>
      </Tooltip>

      <Tooltip title="添加网络区域 (Zone)" placement="right">
        <button
          className={btnClass}
          onClick={() => {
            const zd = currentProject?.settings.zoneDefaults;
            const z = addZone({
              name: `网络区域_${(currentProject?.zones.length ?? 0) + 1}`,
              x: 120,
              y: 100,
              width: 380,
              height: 250,
              color: zd?.color ?? '#3b82f6',
              filled: zd?.filled ?? true,
              borderStyle: zd?.borderStyle ?? 'dashed',
              fontSize: zd?.fontSize ?? 15,
            });
            setSelection({ kind: 'zone', id: z.id });
          }}
        >
          <BorderOutlined />
        </button>
      </Tooltip>

      <Tooltip title="连线模式（点击两台设备互连）" placement="right">
        <button
          className={`w-10 h-10 flex items-center justify-center rounded-xl cursor-pointer transition-all text-base border-0 active:scale-95 ${
            connectMode
              ? 'bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/30'
              : 'text-slate-600 hover:bg-orange-50 hover:text-orange-600 bg-transparent'
          }`}
          onClick={() => setConnectMode(!connectMode)}
        >
          <ApiOutlined />
        </button>
      </Tooltip>

      <Tooltip title="画布标注与图层工具（直线 / 自由线 / 文字）" placement="right">
        <Badge count={annotationCount} size="small" color="#6366f1" offset={[-4, 4]}>
          <button
            className={`w-10 h-10 flex items-center justify-center rounded-xl cursor-pointer transition-all text-base border-0 active:scale-95 ${
              annotationPanelOpen || annotationTool
                ? 'bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/30'
                : 'text-slate-600 hover:bg-blue-50 hover:text-blue-600 bg-transparent'
            }`}
            onClick={() => setAnnotationPanelOpen(!annotationPanelOpen)}
          >
            <EditOutlined />
          </button>
        </Badge>
      </Tooltip>

      <Tooltip title={`待摆放设备池 (${unplacedCount})`} placement="right">
        <Badge count={unplacedCount} size="small" offset={[-4, 4]}>
          <button className={btnClass} onClick={() => setPoolDrawerOpen(true)}>
            <DatabaseOutlined />
          </button>
        </Badge>
      </Tooltip>

      <Divider className="my-1 w-7" />

      <Tooltip title="放大" placement="right">
        <button className={btnClass} onClick={() => canvasRef.current?.zoomIn()}>
          <ZoomInOutlined />
        </button>
      </Tooltip>

      <Tooltip title="缩小" placement="right">
        <button className={btnClass} onClick={() => canvasRef.current?.zoomOut()}>
          <ZoomOutOutlined />
        </button>
      </Tooltip>

      <Tooltip title="适应画布" placement="right">
        <button className={btnClass} onClick={() => canvasRef.current?.zoomToFit()}>
          <CompressOutlined />
        </button>
      </Tooltip>

      <Divider className="my-1 w-7" />

      <Tooltip title={`查看连线总表 (${linkCount} 条)`} placement="right">
        <Badge count={linkCount} overflowCount={999} size="small" color="#1677ff" offset={[-4, 4]}>
          <button
            className={btnClass}
            onClick={() => {
              setLinksDrawerTab('links');
              setLinksDrawerOpen(true);
            }}
          >
            <TableOutlined />
          </button>
        </Badge>
      </Tooltip>

      <Tooltip title={errorCount > 0 ? `发现 ${errorCount} 个端口冲突` : '校验检查'} placement="right">
        <Badge count={errorCount} size="small" offset={[-4, 4]}>
          <button
            className={btnClass}
            onClick={() => {
              setLinksDrawerTab('issues');
              setLinksDrawerOpen(true);
            }}
          >
            <CheckCircleOutlined className={errorCount > 0 ? 'text-red-500' : 'text-green-600'} />
          </button>
        </Badge>
      </Tooltip>
    </div>
    <AnnotationToolbar />
    </>
  );
};
