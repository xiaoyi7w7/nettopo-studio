import { DeviceNode } from './device';
import { TopologyEdge } from './link';
import { PortTemplate } from './template';
import {
  ConsumableItem,
  DeviceLoginInfo,
  FloorPlanRack,
  HardwareItem,
  IpLinkExtension,
  VlanPlanItem,
} from './workflow';

export type AnnotationKind = 'freehand' | 'line' | 'text';
export type AnnotationLayer = 'behind' | 'front';
export type AnnotationArrow = 'none' | 'single' | 'double';
export type AnnotationLineStyle = 'solid' | 'dashed';

export interface CanvasAnnotation {
  id: string;
  kind: AnnotationKind;
  layer: AnnotationLayer;           // behind: 设备后（区域框上）; front: 设备前
  color: string;
  // 线条属性（freehand / line）
  points?: Array<{ x: number; y: number }>;
  strokeWidth?: number;
  lineStyle?: AnnotationLineStyle;
  arrow?: AnnotationArrow;
  // 文字属性（text）
  x?: number;
  y?: number;
  text?: string;
  fontSize?: number;
  fontWeight?: 'normal' | 'bold';
}

export interface ZoneGroup {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  filled?: boolean;                   // true=实心淡色填充，false=空心透明底
  borderStyle?: 'dashed' | 'solid';   // 虚线 / 实线
  fontSize?: number;                  // 标题字体大小（默认 15）
}

export interface CableTypeConfig {
  name: string;
  color: string;
  dashed?: boolean;
}

export interface LengthRule {
  id: string;
  condition: 'same_rack' | 'same_room_diff_rack' | 'diff_room' | 'external';
  label: string;
  defaultLength: number;
}

export interface ExportColumnConfig {
  key: string;
  group: 'index' | 'source' | 'target' | 'cable' | 'extra';
  title: string;
  enabled: boolean;
}

export interface ZoneDefaults {
  color: string;
  filled: boolean;
  borderStyle: 'dashed' | 'solid';
  fontSize: number;
}

export interface ProjectSettings {
  portTypes: string[];
  cableTypes: CableTypeConfig[];
  lengthRules: LengthRule[];
  exportColumns: ExportColumnConfig[];
  cableLabelFormat: string; // e.g. '{rack}-{uPos}-{shortName}-{port}'
  portTemplates: PortTemplate[];
  rackHeights?: Record<string, number>; // key: `${room}::${rack}`, value: 总U数（默认42）
  zoneDefaults?: ZoneDefaults;
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  storage?: 'local' | 'online'; // local: 仅当前浏览器 IndexedDB；online: 云服务器共享可编辑
  updatedAt: number;
  zones: ZoneGroup[];
  devices: DeviceNode[];
  edges: TopologyEdge[];
  annotations?: CanvasAnnotation[]; // 画布自由标注（不进布线表）
  settings: ProjectSettings;
  // 完整工程工作流扩展数据
  hardwareItems?: HardwareItem[];
  floorPlanRacks?: FloorPlanRack[];
  vlanPlans?: VlanPlanItem[];
  ipLinkExts?: Record<string, IpLinkExtension>; // key: PhysicalLink.id
  deviceLogins?: Record<string, DeviceLoginInfo>; // key: DeviceNode.id
  consumables?: ConsumableItem[];
}
