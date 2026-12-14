export interface PhysicalLink {
  id: string;
  sourcePort: string;
  targetPort: string;
  portType: string;
  cableType: string;
  length: number | string;
  lengthLocked?: boolean;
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
  links: PhysicalLink[];
}
