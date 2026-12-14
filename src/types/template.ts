import { DeviceCategory, DevicePort } from './device';

export interface PortRangeRule {
  prefix: string;      // 如 10GE1/0/
  start: number;       // 起始编号，如 1
  count: number;       // 数量，如 24
  portType: string;    // 端口类型，如 10G多模
}

export interface PortTemplate {
  id: string;
  name: string;        // 如：H3C S5130S-36S-EI-G (24电+12光)
  category?: string;
  rules: PortRangeRule[];
}

export interface GeneratedPort {
  portName: string;
  portType: string;
}

/**
 * 全局跨项目共享的设备型号-端口绑定库
 */
export interface GlobalDeviceModel {
  id: string;
  brand?: string;
  model: string;            // 型号名称（唯一标识语义，如 SG-6000-K2780-A）
  category: DeviceCategory;
  ports: DevicePort[];
  updatedAt: number;
}
