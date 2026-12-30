import { Graph } from '@antv/x6';

let registered = false;

export function ensureX6NodesRegistered() {
  if (registered) return;
  registered = true;

  // 注册 EVE-NG 风格紧贴图标的网络设备节点（连线精确贴合图标边缘）
  Graph.registerNode('net-device', {
    inherit: 'rect',
    width: 64,
    height: 50,
    markup: [
      { tagName: 'rect', selector: 'body' },
      { tagName: 'image', selector: 'icon' },
      { tagName: 'text', selector: 'label' },
    ],
    attrs: {
      body: {
        fill: 'transparent',
        stroke: 'transparent',
        strokeWidth: 2,
        rx: 8,
        ry: 8,
        refWidth: '100%',
        refHeight: '100%',
      },
      icon: {
        width: 64,
        height: 50,
        x: 0,
        y: 0,
      },
      label: {
        refX: '50%',
        refY: 54,
        y: 0,
        textAnchor: 'middle',
        textVerticalAnchor: 'top',
        fontSize: 12.5,
        fontWeight: 600,
        fill: '#0f172a',
        textWrap: {
          width: 168,
          ellipsis: false,
        },
      },
    },
    ports: {
      groups: {
        plug: {
          position: { name: 'absolute', args: { x: '94%', y: '14%' } },
          attrs: {
            circle: {
              r: 6.5,
              magnet: true,
              stroke: '#ffffff',
              strokeWidth: 2,
              fill: '#f97316',
              cursor: 'crosshair',
              style: { visibility: 'hidden' },
            },
          },
        },
      },
      items: [{ id: 'p-plug', group: 'plug' }],
    },
  });

  // 注册精致网络区域分组框
  Graph.registerNode('net-zone', {
    inherit: 'rect',
    zIndex: 0,
    markup: [
      { tagName: 'rect', selector: 'body' },
      { tagName: 'text', selector: 'label' },
    ],
    attrs: {
      body: {
        fill: 'rgba(239, 246, 255, 0.5)',
        stroke: '#93c5fd',
        strokeWidth: 1.5,
        strokeDasharray: '6 4',
        rx: 14,
        ry: 14,
        refWidth: '100%',
        refHeight: '100%',
      },
      label: {
        refX: 0,
        refY: 0,
        x: 16,
        y: 12,
        textAnchor: 'start',
        textVerticalAnchor: 'top',
        fontSize: 15,
        fontWeight: 700,
        fill: '#1d4ed8',
      },
    },
  });

  // 注册画布标注线条节点（直线 / 自由线，支持虚实线、单向/双向箭头与透明宽点击热区）
  Graph.registerNode('net-annotation-line', {
    inherit: 'rect',
    markup: [
      { tagName: 'rect', selector: 'bbox' },
      { tagName: 'path', selector: 'hit' },
      { tagName: 'path', selector: 'line' },
      { tagName: 'path', selector: 'arrowEnd' },
      { tagName: 'path', selector: 'arrowStart' },
    ],
    attrs: {
      bbox: {
        refWidth: '100%',
        refHeight: '100%',
        fill: 'transparent',
        stroke: 'transparent',
        strokeWidth: 1,
        strokeDasharray: '4 3',
        rx: 4,
        ry: 4,
        pointerEvents: 'none',
      },
      hit: {
        fill: 'none',
        stroke: 'transparent',
        strokeWidth: 16,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        cursor: 'move',
      },
      line: {
        fill: 'none',
        stroke: '#ef4444',
        strokeWidth: 3,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        pointerEvents: 'none',
      },
      arrowEnd: {
        fill: '#ef4444',
        stroke: 'none',
        pointerEvents: 'none',
      },
      arrowStart: {
        fill: '#ef4444',
        stroke: 'none',
        pointerEvents: 'none',
      },
    },
  });

  // 注册画布标注文字节点
  Graph.registerNode('net-annotation-text', {
    inherit: 'rect',
    markup: [
      { tagName: 'rect', selector: 'body' },
      { tagName: 'text', selector: 'label' },
    ],
    attrs: {
      body: {
        refWidth: '100%',
        refHeight: '100%',
        fill: 'transparent',
        stroke: 'transparent',
        strokeWidth: 1.5,
        strokeDasharray: '4 3',
        rx: 6,
        ry: 6,
        cursor: 'move',
      },
      label: {
        refX: '50%',
        refY: '50%',
        textAnchor: 'middle',
        textVerticalAnchor: 'middle',
        fontSize: 20,
        fontWeight: 700,
        fill: '#ef4444',
        cursor: 'move',
      },
    },
  });
}
