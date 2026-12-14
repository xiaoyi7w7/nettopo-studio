export interface PhysicalLink {
  id: string;
  sourcePort: string;
  targetPort: string;
  portType: string;
  cableType: string;
  length: number | string;
  lengthLocked?: boolean;
  aggGroup?: string; // 可选：聚合组名称（如 Eth-Trunk1），留空表示独立物理线
  cableNo?: string;
  remark?: string;
}

export interface TopologyEdge {
  id: string;
  sourceDeviceId: string;
  targetDeviceId: string;
  sourceAnchor?: string;
  targetAnchor?: string;
  vertices?: { x: number; y: number }[];
  label?: string;
  isAggregated?: boolean; // 是否为聚合组（开启画布“聚合显示”时仅折叠标记为聚合的线缆）
  links: PhysicalLink[];
}
