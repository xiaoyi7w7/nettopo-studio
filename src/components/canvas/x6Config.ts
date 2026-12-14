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
          width: 136,
          height: 32,
          ellipsis: true,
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
}
