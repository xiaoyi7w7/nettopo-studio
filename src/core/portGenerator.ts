import { DeviceNode, DevicePort, GeneratedPort, PortTemplate, TopologyEdge } from '../types';

export function generatePortsFromTemplate(template: PortTemplate): GeneratedPort[] {
  const result: GeneratedPort[] = [];
  for (const rule of template.rules) {
    for (let i = 0; i < rule.count; i++) {
      result.push({
        portName: `${rule.prefix}${rule.start + i}`,
        portType: rule.portType,
      });
    }
  }
  return result;
}

/**
 * 获取设备可用的物理接口列表：优先使用设备实例 ports，其次展开绑定模板，最后返回空数组
 */
export function getDevicePorts(
  device: DeviceNode | undefined,
  templates: PortTemplate[]
): DevicePort[] {
  if (!device) return [];
  if (device.ports && device.ports.length > 0) return device.ports;
  if (device.portTemplateId) {
    const tpl = templates.find((t) => t.id === device.portTemplateId);
    if (tpl) {
      return generatePortsFromTemplate(tpl).map((p) => ({
        name: p.portName,
        portType: p.portType,
      }));
    }
  }
  return [];
}

/**
 * 统计某台设备当前已被占用的端口号及对应对端设备 ID
 */
export function getOccupiedPortsMap(
  deviceId: string,
  edges: TopologyEdge[],
  excludeLinkId?: string
): Map<string, { edgeId: string; linkId: string; peerDeviceId: string }> {
  const map = new Map<string, { edgeId: string; linkId: string; peerDeviceId: string }>();
  for (const edge of edges) {
    for (const link of edge.links) {
      if (excludeLinkId && link.id === excludeLinkId) continue;
      if (edge.sourceDeviceId === deviceId && link.sourcePort.trim()) {
        map.set(link.sourcePort.trim(), {
          edgeId: edge.id,
          linkId: link.id,
          peerDeviceId: edge.targetDeviceId,
        });
      }
      if (edge.targetDeviceId === deviceId && link.targetPort.trim()) {
        map.set(link.targetPort.trim(), {
          edgeId: edge.id,
          linkId: link.id,
          peerDeviceId: edge.sourceDeviceId,
        });
      }
    }
  }
  return map;
}

/**
 * 端口名称自动递增，例如 GE1/0/1 -> GE1/0/2，10GE0/27 -> 10GE0/28
 */
export function incrementPortName(portName: string, offset: number): string {
  if (offset === 0) return portName;
  const match = portName.match(/^(.*?)(\d+)$/);
  if (!match) return offset === 0 ? portName : `${portName}_${offset}`;
  const [, prefix, numStr] = match;
  const nextNum = parseInt(numStr, 10) + offset;
  return `${prefix}${nextNum}`;
}
