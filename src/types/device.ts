export type BuiltInDeviceCategory =
  | 'core_switch'
  | 'switch'
  | 'firewall'
  | 'lb'
  | 'router'
  | 'server'
  | 'ztna'
  | 'isp_cloud'
  | 'ips'
  | 'slb'
  | 'antiddos'
  | 'ssl_offload'
  | 'waf'
  | 'ap'
  | 'ac'
  | 'acg'
  | 'security'
  | 'generic';

// 支持内置设备类型及用户自定义设备类型名称
export type DeviceCategory = BuiltInDeviceCategory | (string & {});

export interface ExternalIconItem {
  id: string;
  name: string;
  url: string; // 静态外挂路径 (/icon-packs/...) 或用户导入的 data URI
}

export interface ExternalIconPack {
  id: string;
  name: string;
  source: 'builtin' | 'custom';
  uploadedBy?: string;
  createdAt?: number;
  icons: ExternalIconItem[];
}

export interface DeviceLocation {
  room: string;   // 机房，如：网络间
  floor: string;  // 楼层，如：4F
  rack: string;   // 机柜，如：A-01
  uPos: string;   // U位，如：22-22U 或 /
}

export interface DeviceAsset {
  zoneName?: string;     // 所属区域，如：互联网 / DMZ
  brand?: string;
  model?: string;
  serialNumber?: string;
  mgmtIp?: string;
  hostname?: string;
  remark?: string;
}

export interface DeviceCanvasState {
  x: number;
  y: number;
  width: number;
  height: number;
  placed: boolean;
}

export interface DevicePort {
  name: string;     // 如：10GE1/0/34
  portType: string; // 如：10G多模
}

export interface DeviceNode {
  id: string;
  name: string;
  category: DeviceCategory;
  customIcon?: string;      // 外挂图标库选用的图标 URL 或 data URI
  customIconName?: string;  // 外挂图标名称（便于编辑时展示）
  isExternal?: boolean;
  zoneId?: string;
  location: DeviceLocation;
  asset?: DeviceAsset;
  portTemplateId?: string;
  ports?: DevicePort[]; // 设备实例拥有的真实物理接口列表（EVE-NG 风格）
  canvas?: DeviceCanvasState;
}
