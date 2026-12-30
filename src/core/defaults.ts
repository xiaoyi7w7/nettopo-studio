import {
  BuiltInDeviceCategory,
  DeviceCategory,
  ExportColumnConfig,
  GlobalDeviceModel,
  Project,
  ProjectSettings,
} from '../types';
import { generatePortsFromTemplate } from './portGenerator';

export interface DeviceCategoryMeta {
  label: string;
  shortLabel: string;
  color: string;
  defaultWidth: number;
  defaultHeight: number;
}

export const DEVICE_CATEGORY_META: Record<string, DeviceCategoryMeta> = {
  core_switch: { label: '交换机1', shortLabel: '交换机1', color: '#1677ff', defaultWidth: 86, defaultHeight: 72 },
  switch: { label: '交换机2', shortLabel: '交换机2', color: '#2f54eb', defaultWidth: 86, defaultHeight: 72 },
  firewall: { label: '防火墙', shortLabel: '防火墙', color: '#cf1322', defaultWidth: 86, defaultHeight: 72 },
  lb: { label: '负载均衡', shortLabel: '负载均衡', color: '#722ed1', defaultWidth: 86, defaultHeight: 72 },
  router: { label: '路由器', shortLabel: '路由器', color: '#13c2c2', defaultWidth: 86, defaultHeight: 72 },
  server: { label: '服务器', shortLabel: '服务器', color: '#52c41a', defaultWidth: 86, defaultHeight: 72 },
  ztna: { label: '零信任', shortLabel: '零信任', color: '#0958d9', defaultWidth: 86, defaultHeight: 72 },
  isp_cloud: { label: '运营商', shortLabel: '运营商', color: '#8c8c8c', defaultWidth: 100, defaultHeight: 72 },
  ips: { label: '入侵防御', shortLabel: '入侵防御', color: '#d4380d', defaultWidth: 86, defaultHeight: 72 },
  slb: { label: '负载均衡', shortLabel: '负载均衡', color: '#531dab', defaultWidth: 86, defaultHeight: 72 },
  antiddos: { label: '抗DDos', shortLabel: '抗DDos', color: '#a8071a', defaultWidth: 86, defaultHeight: 72 },
  ssl_offload: { label: 'SSL卸载', shortLabel: 'SSL卸载', color: '#08979c', defaultWidth: 86, defaultHeight: 72 },
  waf: { label: 'Web应用防火墙', shortLabel: 'Web应用防火墙', color: '#d46b08', defaultWidth: 86, defaultHeight: 72 },
  ap: { label: '无线AP', shortLabel: '无线AP', color: '#1d39c4', defaultWidth: 86, defaultHeight: 72 },
  ac: { label: 'AC', shortLabel: 'AC', color: '#0050b3', defaultWidth: 86, defaultHeight: 72 },
  acg: { label: '上网行为管理', shortLabel: '行为管理', color: '#389e0d', defaultWidth: 86, defaultHeight: 72 },
  security: { label: '安全设备', shortLabel: '安全', color: '#fa8c16', defaultWidth: 86, defaultHeight: 72 },
  generic: { label: '通用设备', shortLabel: '设备', color: '#595959', defaultWidth: 86, defaultHeight: 72 },
};

/** 兼容内置类型和用户自定义设备类型的元数据读取 */
export function getDeviceCategoryMeta(category: DeviceCategory): DeviceCategoryMeta {
  if (category in DEVICE_CATEGORY_META) {
    return DEVICE_CATEGORY_META[category as BuiltInDeviceCategory];
  }
  const clean = String(category || '').trim() || '自定义设备';
  return {
    label: clean,
    shortLabel: clean,
    color: '#1677ff',
    defaultWidth: 86,
    defaultHeight: 72,
  };
}

export const DEFAULT_EXPORT_COLUMNS: ExportColumnConfig[] = [
  { key: 'index', group: 'index', title: '序号', enabled: true },
  { key: 'sourceRoom', group: 'source', title: '机房', enabled: true },
  { key: 'sourceFloor', group: 'source', title: '楼层', enabled: true },
  { key: 'sourceRack', group: 'source', title: '机柜', enabled: true },
  { key: 'sourceUPos', group: 'source', title: 'U位', enabled: true },
  { key: 'sourceName', group: 'source', title: '设备名', enabled: true },
  { key: 'portType', group: 'source', title: '端口类型', enabled: true },
  { key: 'sourcePort', group: 'source', title: '端口号', enabled: true },
  { key: 'targetRoom', group: 'target', title: '机房', enabled: true },
  { key: 'targetFloor', group: 'target', title: '楼层', enabled: true },
  { key: 'targetRack', group: 'target', title: '机柜', enabled: true },
  { key: 'targetUPos', group: 'target', title: 'U位', enabled: true },
  { key: 'targetName', group: 'target', title: '设备名', enabled: true },
  { key: 'targetPort', group: 'target', title: '端口号', enabled: true },
  { key: 'cableLength', group: 'cable', title: '长度', enabled: true },
  { key: 'cableType', group: 'cable', title: '类型', enabled: true },
  { key: 'cableNo', group: 'extra', title: '线缆编号', enabled: false },
  { key: 'remark', group: 'extra', title: '备注', enabled: false },
];

export const DEFAULT_SETTINGS: ProjectSettings = {
  portTypes: ['1G电', '10G多模', '10G单模', '25G多模', '40G多模', '100G多模', 'Console'],
  cableTypes: [
    { name: '光纤', color: '#f59e0b', dashed: false },
    { name: '网线', color: '#3b82f6', dashed: false },
    { name: '堆叠', color: '#8b5cf6', dashed: true },
    { name: 'DAC铜缆', color: '#475569', dashed: false },
  ],
  lengthRules: [
    { id: 'same_rack', condition: 'same_rack', label: '同机房同机柜', defaultLength: 3 },
    { id: 'same_room_diff_rack', condition: 'same_room_diff_rack', label: '同机房跨机柜', defaultLength: 10 },
    { id: 'diff_room', condition: 'diff_room', label: '跨机房/跨楼层', defaultLength: 35 },
    { id: 'external', condition: 'external', label: '连接运营商/外部节点', defaultLength: 10 },
  ],
  exportColumns: DEFAULT_EXPORT_COLUMNS,
  cableLabelFormat: '{rack}-{uPos}-{shortName}-{port}',
  zoneDefaults: {
    color: '#3b82f6',
    filled: true,
    borderStyle: 'dashed',
    fontSize: 15,
  },
  portTemplates: [
    {
      id: 'tpl-h3c-s5130s-36s',
      name: 'H3C S5130S-36S (24电+12光)',
      category: 'switch',
      rules: [
        { prefix: 'GE1/0/', start: 1, count: 24, portType: '1G电' },
        { prefix: '10GE1/0/', start: 25, count: 12, portType: '10G多模' },
      ],
    },
    {
      id: 'tpl-fw-generic',
      name: '防火墙通用 (8电+8万兆光)',
      category: 'firewall',
      rules: [
        { prefix: 'GE1/', start: 0, count: 8, portType: '1G电' },
        { prefix: '10GE1/', start: 0, count: 8, portType: '10G多模' },
      ],
    },
    {
      id: 'tpl-lb-generic',
      name: '负载均衡通用 (10GE0/1~28)',
      category: 'lb',
      rules: [
        { prefix: '10GE0/', start: 1, count: 28, portType: '10G多模' },
      ],
    },
  ],
};

const USER_DEFAULT_SETTINGS_KEY = 'nettopo_user_default_settings_v1';

export function loadUserDefaultSettings(): ProjectSettings {
  try {
    const raw = localStorage.getItem(USER_DEFAULT_SETTINGS_KEY);
    if (!raw) return structuredClone(DEFAULT_SETTINGS);
    const parsed = JSON.parse(raw) as Partial<ProjectSettings>;
    return {
      ...structuredClone(DEFAULT_SETTINGS),
      ...parsed,
      zoneDefaults: {
        ...DEFAULT_SETTINGS.zoneDefaults!,
        ...(parsed.zoneDefaults ?? {}),
      },
    };
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function saveUserDefaultSettings(settings: ProjectSettings): void {
  try {
    localStorage.setItem(USER_DEFAULT_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function createDefaultGlobalModels(): GlobalDeviceModel[] {
  const now = Date.now();
  return [
    {
      id: 'gm-h3c-s5130s-36s',
      brand: '新华三',
      model: 'H3C S5130S-36S-EI-G',
      category: 'switch',
      ports: generatePortsFromTemplate(DEFAULT_SETTINGS.portTemplates[0]).map((p) => ({
        name: p.portName,
        portType: p.portType,
      })),
      updatedAt: now,
    },
    {
      id: 'gm-hillstone-k2780',
      brand: '山石网科',
      model: 'SG-6000-K2780-A',
      category: 'firewall',
      ports: generatePortsFromTemplate(DEFAULT_SETTINGS.portTemplates[1]).map((p) => ({
        name: p.portName,
        portType: p.portType,
      })),
      updatedAt: now,
    },
    {
      id: 'gm-dp-adx3000',
      brand: '迪普科技',
      model: 'ADX3000-TS-HG3',
      category: 'lb',
      ports: generatePortsFromTemplate(DEFAULT_SETTINGS.portTemplates[2]).map((p) => ({
        name: p.portName,
        portType: p.portType,
      })),
      updatedAt: now,
    },
  ];
}

export function createDemoProject(): Project {
  const now = Date.now();
  return {
    id: 'demo-bank-internet',
    name: '示例项目：生产中心互联网区域拓扑',
    description: '基于银行生产中心互联网接入区简化示例，可直接体验连线编辑与 4-Sheet 布线表导出',
    updatedAt: now,
    zones: [
      {
        id: 'zone-internet-access',
        name: '互联网接入区',
        x: 60,
        y: 50,
        width: 680,
        height: 430,
        color: '#e6f4ff',
      },
    ],
    devices: [
      {
        id: 'dev-isp-ct',
        name: '运营商_电信：槽5_互联网专线',
        category: 'isp_cloud',
        isExternal: true,
        zoneId: 'zone-internet-access',
        location: { room: '网络间', floor: '4F', rack: 'B-05', uPos: '/' },
        canvas: { x: 340, y: 80, width: 130, height: 72, placed: true },
      },
      {
        id: 'dev-acc-sw1',
        name: '互联网_接入交换机S5130S-36S-EI-G_01',
        category: 'switch',
        zoneId: 'zone-internet-access',
        location: { room: '网络间', floor: '4F', rack: 'A-01', uPos: '22-22U' },
        asset: { brand: '新华三', model: 'H3C S5130S-36S-EI-G', mgmtIp: '172.23.206.1', remark: '新购' },
        portTemplateId: 'tpl-h3c-s5130s-36s',
        canvas: { x: 160, y: 210, width: 110, height: 74, placed: true },
      },
      {
        id: 'dev-acc-sw2',
        name: '互联网_接入交换机S5130S-36S-EI-G_02',
        category: 'switch',
        zoneId: 'zone-internet-access',
        location: { room: '网络间', floor: '4F', rack: 'A-02', uPos: '22-22U' },
        asset: { brand: '新华三', model: 'H3C S5130S-36S-EI-G', remark: '新购' },
        portTemplateId: 'tpl-h3c-s5130s-36s',
        canvas: { x: 520, y: 210, width: 110, height: 74, placed: true },
      },
      {
        id: 'dev-lb1',
        name: '互联网_链路负载ADX3000-TS-HG3_01',
        category: 'lb',
        zoneId: 'zone-internet-access',
        location: { room: '网络间', floor: '4F', rack: 'A-01', uPos: '19-20U' },
        asset: { brand: '迪普科技', model: 'ADX3000-TS-HG3', mgmtIp: '172.23.206.2', remark: '新购' },
        portTemplateId: 'tpl-lb-generic',
        canvas: { x: 160, y: 360, width: 110, height: 74, placed: true },
      },
      {
        id: 'dev-lb2',
        name: '互联网_链路负载ADX3000-TS-HG3_02',
        category: 'lb',
        zoneId: 'zone-internet-access',
        location: { room: '网络间', floor: '4F', rack: 'A-02', uPos: '19-20U' },
        asset: { brand: '迪普科技', model: 'ADX3000-TS-HG3', mgmtIp: '172.23.206.3', remark: '新购' },
        portTemplateId: 'tpl-lb-generic',
        canvas: { x: 520, y: 360, width: 110, height: 74, placed: true },
      },
    ],
    edges: [
      {
        id: 'edge-isp-sw1',
        sourceDeviceId: 'dev-acc-sw1',
        targetDeviceId: 'dev-isp-ct',
        links: [
          {
            id: 'lnk-1',
            sourcePort: 'GE1/0/1',
            targetPort: 'G0/1',
            portType: '1G电',
            cableType: '网线',
            length: 10,
          },
        ],
      },
      {
        id: 'edge-sw1-sw2-stack',
        sourceDeviceId: 'dev-acc-sw1',
        targetDeviceId: 'dev-acc-sw2',
        label: '堆叠',
        links: [
          {
            id: 'lnk-2',
            sourcePort: '10GE1/0/36',
            targetPort: '10GE2/0/36',
            portType: '10G多模',
            cableType: '堆叠',
            length: 10,
          },
          {
            id: 'lnk-3',
            sourcePort: '10GE1/0/35',
            targetPort: '10GE2/0/35',
            portType: '10G多模',
            cableType: '堆叠',
            length: 10,
          },
        ],
      },
      {
        id: 'edge-sw1-lb1',
        sourceDeviceId: 'dev-acc-sw1',
        targetDeviceId: 'dev-lb1',
        links: [
          {
            id: 'lnk-4',
            sourcePort: '10GE1/0/34',
            targetPort: '10GE0/27',
            portType: '10G多模',
            cableType: '光纤',
            length: 3,
          },
        ],
      },
      {
        id: 'edge-sw1-lb2',
        sourceDeviceId: 'dev-acc-sw1',
        targetDeviceId: 'dev-lb2',
        links: [
          {
            id: 'lnk-5',
            sourcePort: '10GE1/0/33',
            targetPort: '10GE0/27',
            portType: '10G多模',
            cableType: '光纤',
            length: 10,
          },
        ],
      },
      {
        id: 'edge-sw2-lb1',
        sourceDeviceId: 'dev-acc-sw2',
        targetDeviceId: 'dev-lb1',
        links: [
          {
            id: 'lnk-6',
            sourcePort: '10GE2/0/34',
            targetPort: '10GE0/26',
            portType: '10G多模',
            cableType: '光纤',
            length: 10,
          },
        ],
      },
      {
        id: 'edge-sw2-lb2',
        sourceDeviceId: 'dev-acc-sw2',
        targetDeviceId: 'dev-lb2',
        links: [
          {
            id: 'lnk-7',
            sourcePort: '10GE2/0/33',
            targetPort: '10GE0/26',
            portType: '10G多模',
            cableType: '光纤',
            length: 3,
          },
        ],
      },
    ],
    settings: structuredClone(DEFAULT_SETTINGS),
  };
}
