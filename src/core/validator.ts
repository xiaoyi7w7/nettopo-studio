import { DeviceNode, TopologyEdge } from '../types';

export type ValidationSeverity = 'error' | 'warning';

export interface ValidationIssue {
  id: string;
  severity: ValidationSeverity;
  code:
    | 'PORT_CONFLICT'
    | 'MISSING_PORT'
    | 'MISSING_LOCATION'
    | 'MEDIA_MISMATCH'
    | 'MISSING_LENGTH'
    | 'UNPLACED_DEVICE';
  message: string;
  deviceId?: string;
  edgeId?: string;
  linkId?: string;
}

export function validateTopology(
  devices: DeviceNode[],
  edges: TopologyEdge[]
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const deviceMap = new Map(devices.map((d) => [d.id, d]));

  // 1. 检查设备物理位置 & 未上画布设备
  for (const dev of devices) {
    if (!dev.canvas?.placed) {
      issues.push({
        id: `unplaced-${dev.id}`,
        severity: 'warning',
        code: 'UNPLACED_DEVICE',
        message: `设备「${dev.name}」尚在待摆放池中，未放置到画布`,
        deviceId: dev.id,
      });
    }
    if (!dev.isExternal) {
      const missing: string[] = [];
      if (!dev.location.room?.trim()) missing.push('机房');
      if (!dev.location.floor?.trim()) missing.push('楼层');
      if (!dev.location.rack?.trim()) missing.push('机柜');
      if (!dev.location.uPos?.trim()) missing.push('U位');
      if (missing.length > 0) {
        issues.push({
          id: `loc-${dev.id}`,
          severity: 'warning',
          code: 'MISSING_LOCATION',
          message: `设备「${dev.name}」缺少物理位置信息：${missing.join('、')}`,
          deviceId: dev.id,
        });
      }
    }
  }

  // 2. 端口冲突检测（按 设备ID + 端口号 聚合）
  const portUsage = new Map<
    string,
    Array<{ deviceId: string; port: string; edgeId: string; linkId: string }>
  >();

  const recordUsage = (
    deviceId: string,
    port: string,
    edgeId: string,
    linkId: string
  ) => {
    const clean = port.trim();
    if (!clean) return;
    const key = `${deviceId}::${clean}`;
    const list = portUsage.get(key) ?? [];
    list.push({ deviceId, port: clean, edgeId, linkId });
    portUsage.set(key, list);
  };

  for (const edge of edges) {
    for (const link of edge.links) {
      const srcName = deviceMap.get(edge.sourceDeviceId)?.name ?? '未知设备';
      const tgtName = deviceMap.get(edge.targetDeviceId)?.name ?? '未知设备';

      recordUsage(edge.sourceDeviceId, link.sourcePort, edge.id, link.id);
      recordUsage(edge.targetDeviceId, link.targetPort, edge.id, link.id);

      // 缺少端口号
      if (!link.sourcePort.trim() || !link.targetPort.trim()) {
        issues.push({
          id: `missing-port-${link.id}`,
          severity: 'warning',
          code: 'MISSING_PORT',
          message: `连线「${srcName} ↔ ${tgtName}」存在未填写的端口号`,
          edgeId: edge.id,
          linkId: link.id,
        });
      }

      // 缺少线长
      if (link.length === '' || link.length === undefined || link.length === null) {
        issues.push({
          id: `missing-len-${link.id}`,
          severity: 'warning',
          code: 'MISSING_LENGTH',
          message: `连线「${srcName} (${link.sourcePort}) ↔ ${tgtName} (${link.targetPort})」未填写线缆长度`,
          edgeId: edge.id,
          linkId: link.id,
        });
      }

      // 端口类型与线缆类型疑似不匹配
      const pt = link.portType || '';
      const ct = link.cableType || '';
      if (
        (pt.includes('电') && (ct === '光纤' || ct === '堆叠')) ||
        ((pt.includes('多模') || pt.includes('单模') || pt.includes('光')) && ct === '网线')
      ) {
        issues.push({
          id: `media-${link.id}`,
          severity: 'warning',
          code: 'MEDIA_MISMATCH',
          message: `连线「${srcName} (${link.sourcePort}) ↔ ${tgtName}」端口类型「${pt}」与线缆类型「${ct}」可能不匹配`,
          edgeId: edge.id,
          linkId: link.id,
        });
      }
    }
  }

  for (const [, usages] of portUsage.entries()) {
    if (usages.length > 1) {
      const { deviceId, port, edgeId, linkId } = usages[0];
      const devName = deviceMap.get(deviceId)?.name ?? deviceId;
      issues.push({
        id: `conflict-${deviceId}-${port}`,
        severity: 'error',
        code: 'PORT_CONFLICT',
        message: `端口冲突：设备「${devName}」的端口 ${port} 被重复占用了 ${usages.length} 次`,
        deviceId,
        edgeId,
        linkId,
      });
    }
  }

  return issues;
}
