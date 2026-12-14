export interface HardwareItem {
  id: string;
  deviceType: string;  // 设备类型，如 交换机 / 防火墙
  brand: string;       // 厂商，如 新华三 / 山石网科
  model: string;       // 型号，如 H3C S5130S-36S-EI-G
  spec: string;        // 配置规格描述
  quantity: number;    // 数量
  remark?: string;
}

export interface FloorPlanRack {
  id: string;
  room: string;        // 机房，如 网络间
  floor: string;       // 楼层，如 4F
  rowLabel: string;    // 列名，如 A列 / B列
  rackName: string;    // 机柜编号，如 A-01
  order: number;       // 列内序号
  totalU: number;      // 总 U 数，默认 42
}

export interface VlanPlanItem {
  id: string;
  purpose: string;     // 用途，如 DMZ_Web
  ipv4Cidr: string;    // IPv4 网段/掩码
  ipv4Gateway: string; // IPv4 网关
  vlanId: string;      // VLAN ID
  appType: string;     // 应用类型
  ipv6Cidr: string;    // IPv6 网段/掩码
  ipv6Gateway: string; // IPv6 网关
  zone: string;        // 所属区域
}

export interface IpLinkExtension {
  sourceAgg?: string;  // 本端聚合组号
  sourceIp?: string;   // 本端IP地址（放行VLAN）
  targetAgg?: string;  // 对端聚合组号
  targetIp?: string;   // 对端IP地址（放行VLAN）
  zoneName?: string;   // 网络区域
}

export interface DeviceLoginInfo {
  consolePassword?: string;
  accountInfo?: string; // 账号密码，如 admin / ***
}

export interface ConsumableItem {
  id: string;
  type: string;        // 类型，如 标签纸（P型）/ 扎带
  spec: string;        // 品牌型号及规格
  quantity: string;    // 数量[个/盒/卷]
  remark?: string;
}
