import React, { useEffect, useState } from 'react';
import {
  AutoComplete,
  Button,
  Checkbox,
  Divider,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Tag,
} from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined, SaveOutlined, SettingOutlined } from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';
import { DEVICE_CATEGORY_META } from '../../core/defaults';
import { DeviceCategory, DevicePort } from '../../types';
import { getDeviceSvgDataUri } from '../icons/deviceSvgs';
import { getDevicePorts, incrementPortName } from '../../core/portGenerator';

const CATEGORY_LIST: DeviceCategory[] = [
  'core_switch',
  'switch',
  'firewall',
  'lb',
  'router',
  'server',
  'ztna',
  'isp_cloud',
  'ips',
  'slb',
  'antiddos',
  'ssl_offload',
  'waf',
  'ap',
  'ac',
  'acg',
];

export const AddNodeModal: React.FC = () => {
  const modalState = useUIStore((s) => s.addNodeModal);
  const closeModal = useUIStore((s) => s.closeAddNodeModal);
  const openConnectModal = useUIStore((s) => s.openConnectModal);
  const setModelLibraryOpen = useUIStore((s) => s.setModelLibraryOpen);
  const setSelection = useUIStore((s) => s.setSelection);

  const currentProject = useProjectStore((s) => s.currentProject);
  const deviceModels = useProjectStore((s) => s.deviceModels);
  const addDevice = useProjectStore((s) => s.addDevice);
  const updateDevice = useProjectStore((s) => s.updateDevice);
  const deletePhysicalLink = useProjectStore((s) => s.deletePhysicalLink);
  const saveDeviceModel = useProjectStore((s) => s.saveDeviceModel);

  const [category, setCategory] = useState<DeviceCategory>('switch');
  const [name, setName] = useState('接入交换机_01');
  const [count, setCount] = useState(1);
  const [isExternal, setIsExternal] = useState(false);
  const [room, setRoom] = useState('网络间');
  const [floor, setFloor] = useState('4F');
  const [rack, setRack] = useState('A-01');
  const [uPos, setUPos] = useState('22-22U');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [mgmtIp, setMgmtIp] = useState('');
  const [syncToModelLib, setSyncToModelLib] = useState(true);
  const [portTemplateId, setPortTemplateId] = useState<string | undefined>('tpl-h3c-s5130s-36s');
  const [ports, setPorts] = useState<DevicePort[]>([]);
  const [newPortPrefix, setNewPortPrefix] = useState('GE1/0/');
  const [newPortStart, setNewPortStart] = useState(1);
  const [newPortCount, setNewPortCount] = useState(4);
  const [newPortType, setNewPortType] = useState('1G电');

  useEffect(() => {
    if (!modalState.open || !currentProject) return;
    if (modalState.mode === 'edit' && modalState.editDeviceId) {
      const dev = currentProject.devices.find((d) => d.id === modalState.editDeviceId);
      if (dev) {
        setCategory(dev.category);
        setName(dev.name);
        setCount(1);
        setIsExternal(!!dev.isExternal);
        setRoom(dev.location.room);
        setFloor(dev.location.floor);
        setRack(dev.location.rack);
        setUPos(dev.location.uPos);
        setBrand(dev.asset?.brand ?? '');
        setModel(dev.asset?.model ?? '');
        setMgmtIp(dev.asset?.mgmtIp ?? '');
        setPortTemplateId(dev.portTemplateId);
        setPorts(getDevicePorts(dev, currentProject.settings.portTemplates));
      }
    } else {
      setCategory('switch');
      const idx = currentProject.devices.length + 1;
      setName(`接入交换机_${String(idx).padStart(2, '0')}`);
      setCount(1);
      setIsExternal(false);
      setRoom('网络间');
      setFloor('4F');
      setRack('A-01');
      setUPos('');
      setBrand('');
      setModel('');
      setMgmtIp('');
      const defaultModel = deviceModels[0];
      setPortTemplateId(defaultModel?.id);
      setPorts(defaultModel ? structuredClone(defaultModel.ports) : []);
    }
  }, [modalState, currentProject]);

  if (!currentProject) return null;

  const handleLoadFromModelLibrary = (modelId: string | undefined) => {
    setPortTemplateId(modelId);
    if (!modelId) return;
    const found = deviceModels.find((m) => m.id === modelId);
    if (found) {
      if (found.brand) setBrand(found.brand);
      setModel(found.model);
      setCategory(found.category);
      setPorts(structuredClone(found.ports));
      message.success(`已从型号库加载「${found.model}」的 ${found.ports.length} 个接口`);
    }
  };

  const handleAppendPorts = () => {
    const added: DevicePort[] = [];
    for (let i = 0; i < newPortCount; i++) {
      added.push({
        name: `${newPortPrefix}${newPortStart + i}`,
        portType: newPortType,
      });
    }
    setPorts([...ports, ...added]);
  };

  const handleSelectGlobalModel = (selectedModel: string) => {
    setModel(selectedModel);
    const found = deviceModels.find(
      (m) => m.model.toLowerCase() === selectedModel.trim().toLowerCase()
    );
    if (found) {
      if (found.brand) setBrand(found.brand);
      setCategory(found.category);
      setPorts(structuredClone(found.ports));
      message.success(`已自动加载型号「${found.model}」绑定的 ${found.ports.length} 个端口`);
    }
  };

  const handleSaveToModelLib = async () => {
    if (!model.trim()) {
      message.warning('请先填写设备型号，再绑定到全局型号库');
      return;
    }
    await saveDeviceModel({ brand, model: model.trim(), category, ports });
    message.success(`已将 ${ports.length} 个端口绑定到型号「${model.trim()}」（跨项目通用）`);
  };

  const handleOk = async () => {
    if (!name.trim()) return;
    if (syncToModelLib && model.trim() && ports.length > 0) {
      await saveDeviceModel({ brand, model: model.trim(), category, ports });
    }
    if (modalState.mode === 'edit' && modalState.editDeviceId) {
      updateDevice(modalState.editDeviceId, {
        name: name.trim(),
        category,
        isExternal,
        location: { room, floor, rack, uPos },
        asset: { brand, model, mgmtIp },
        portTemplateId,
        ports,
      });
      setSelection({ kind: 'device', id: modalState.editDeviceId });
    } else {
      const baseX = modalState.defaultX ?? 240;
      const baseY = modalState.defaultY ?? 180;
      let lastId = '';
      for (let i = 0; i < count; i++) {
        const devName = count === 1 ? name.trim() : incrementPortName(name.trim(), i);
        const created = addDevice({
          name: devName,
          category,
          isExternal,
          location: { room, floor, rack, uPos },
          asset: { brand, model, mgmtIp },
          portTemplateId,
          ports: structuredClone(ports),
          canvas: {
            x: baseX + (i % 4) * 140,
            y: baseY + Math.floor(i / 4) * 110,
            width: 96,
            height: 82,
            placed: true,
          },
        });
        lastId = created.id;
      }
      if (lastId) setSelection({ kind: 'device', id: lastId });
    }
    closeModal();
  };

  return (
    <Modal
      title={modalState.mode === 'edit' ? '编辑节点属性与物理接口' : '添加节点 (Add New Node)'}
      open={modalState.open}
      width={680}
      onCancel={closeModal}
      onOk={handleOk}
      okText={modalState.mode === 'edit' ? '保存修改' : `添加 ${count} 台节点`}
    >
      <div className="space-y-3 text-xs pt-1">
        {/* 图标选择条（EVE-NG 模板风格） */}
        <div>
          <div className="text-slate-500 mb-1.5">设备类型 / 图标</div>
          <div className="grid grid-cols-8 gap-1.5">
            {CATEGORY_LIST.map((cat) => {
              const meta = DEVICE_CATEGORY_META[cat];
              const active = category === cat;
              return (
                <div
                  key={cat}
                  onClick={() => {
                    setCategory(cat);
                    if (cat === 'isp_cloud') {
                      setIsExternal(true);
                      setUPos('/');
                    }
                  }}
                  className={`flex flex-col items-center p-1.5 rounded-lg border cursor-pointer transition-all ${
                    active
                      ? 'border-blue-500 bg-blue-50 shadow-sm'
                      : 'border-slate-200 hover:border-blue-300'
                  }`}
                >
                  <img src={getDeviceSvgDataUri(cat)} alt={meta.label} className="w-8 h-6" />
                  <span className="text-[10px] text-slate-600 mt-0.5 truncate w-full text-center">
                    {meta.shortLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-12 gap-2.5 items-end">
          <div className={modalState.mode === 'create' ? 'col-span-6' : 'col-span-9'}>
            <div className="text-slate-500 mb-1">设备名称 / 前缀</div>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          {modalState.mode === 'create' && (
            <div className="col-span-3">
              <div className="text-slate-500 mb-1">批量数量 (台)</div>
              <InputNumber
                className="w-full"
                min={1}
                max={12}
                value={count}
                onChange={(v) => setCount(v || 1)}
              />
            </div>
          )}
          <div className="col-span-3 flex items-center gap-2 pb-1">
            <Switch size="small" checked={isExternal} onChange={setIsExternal} />
            <span className="text-slate-600">外部/运营商</span>
          </div>
        </div>

        <Divider className="my-1.5" orientation="left" plain>
          <span className="text-xs text-slate-500">机房物理位置（导出连线表核心字段）</span>
        </Divider>

        <div className="grid grid-cols-4 gap-2">
          <div>
            <div className="text-slate-500 mb-1">机房</div>
            <Input size="small" value={room} onChange={(e) => setRoom(e.target.value)} />
          </div>
          <div>
            <div className="text-slate-500 mb-1">楼层</div>
            <Input size="small" value={floor} onChange={(e) => setFloor(e.target.value)} />
          </div>
          <div>
            <div className="text-slate-500 mb-1">机柜</div>
            <Input size="small" value={rack} onChange={(e) => setRack(e.target.value)} />
          </div>
          <div>
            <div className="text-slate-500 mb-1">U位</div>
            <Input size="small" value={uPos} onChange={(e) => setUPos(e.target.value)} />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <div className="text-slate-500 mb-1">品牌（选填）</div>
            <Input size="small" value={brand} onChange={(e) => setBrand(e.target.value)} />
          </div>
          <div>
            <div className="text-slate-500 mb-1">型号（选择已有型号自动带出端口）</div>
            <AutoComplete
              size="small"
              className="w-full"
              placeholder="输入或选择型号（如 SG-6000）"
              value={model}
              onChange={setModel}
              onSelect={handleSelectGlobalModel}
              filterOption={(input, option) =>
                (option?.value ?? '').toString().toLowerCase().includes(input.toLowerCase())
              }
              options={deviceModels.map((m) => ({
                value: m.model,
                label: (
                  <div className="flex justify-between items-center text-xs">
                    <span className="truncate font-medium">
                      {m.brand ? `[${m.brand}] ` : ''}
                      {m.model}
                    </span>
                    <Tag color="blue" className="m-0 ml-1 text-[10px]">
                      {m.ports.length} 口
                    </Tag>
                  </div>
                ),
              }))}
            />
          </div>
          <div>
            <div className="text-slate-500 mb-1">管理 IP（选填）</div>
            <Input size="small" value={mgmtIp} onChange={(e) => setMgmtIp(e.target.value)} />
          </div>
        </div>

        <Divider className="my-1.5" orientation="left" plain>
          <span className="text-xs text-slate-500">
            物理接口面板（当前 {ports.length} 个接口，连线时直接下拉选择）
          </span>
        </Divider>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <Space size={6}>
            <Select
              size="small"
              allowClear
              showSearch
              optionFilterProp="label"
              className="w-60"
              placeholder="从设备型号库加载接口..."
              value={portTemplateId}
              onChange={handleLoadFromModelLibrary}
              options={deviceModels.map((m) => ({
                value: m.id,
                label: `${m.brand ? `[${m.brand}] ` : ''}${m.model} (${m.ports.length}口)`,
              }))}
            />
            <Button
              size="small"
              icon={<SettingOutlined />}
              onClick={() => setModelLibraryOpen(true)}
            >
              型号库
            </Button>
            <Button size="small" onClick={() => setPorts([])}>
              清空接口
            </Button>
          </Space>

          <Space size={8}>
            <Checkbox
              checked={syncToModelLib}
              onChange={(e) => setSyncToModelLib(e.target.checked)}
              className="text-xs text-slate-600"
            >
              保存时绑定型号端口
            </Checkbox>
            <Button
              size="small"
              type="primary"
              ghost
              icon={<SaveOutlined />}
              onClick={handleSaveToModelLib}
            >
              绑定到型号库
            </Button>
          </Space>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-50 p-2 rounded border border-slate-200">
          <span className="text-slate-500 shrink-0">追加接口：</span>
          <Input
            size="small"
            className="w-24"
            placeholder="前缀 GE1/0/"
            value={newPortPrefix}
            onChange={(e) => setNewPortPrefix(e.target.value)}
          />
          <InputNumber
            size="small"
            className="w-16"
            min={0}
            value={newPortStart}
            onChange={(v) => setNewPortStart(v ?? 0)}
          />
          <span>起，共</span>
          <InputNumber
            size="small"
            className="w-16"
            min={1}
            max={64}
            value={newPortCount}
            onChange={(v) => setNewPortCount(v || 1)}
          />
          <span>个</span>
          <Select
            size="small"
            className="w-24"
            value={newPortType}
            onChange={setNewPortType}
            options={currentProject.settings.portTypes.map((p) => ({ value: p, label: p }))}
          />
          <Button size="small" icon={<PlusOutlined />} onClick={handleAppendPorts}>
            追加
          </Button>
        </div>

        <div className="max-h-24 overflow-y-auto flex flex-wrap gap-1 p-1.5 border border-slate-200 rounded bg-white">
          {ports.length === 0 ? (
            <span className="text-slate-400">暂无预设接口（连线时仍可自由手输端口号）</span>
          ) : (
            ports.map((p, i) => (
              <Tag
                key={`${p.name}-${i}`}
                closable
                onClose={() => setPorts(ports.filter((_, idx) => idx !== i))}
                className="m-0 text-[11px]"
              >
                {p.name} <span className="text-slate-400">({p.portType})</span>
              </Tag>
            ))
          )}
        </div>

        {modalState.mode === 'edit' && modalState.editDeviceId && (() => {
          const devId = modalState.editDeviceId;
          const devNameMap = new Map(currentProject.devices.map((d) => [d.id, d.name]));
          const relatedLinks = currentProject.edges.flatMap((edge) => {
            if (edge.sourceDeviceId !== devId && edge.targetDeviceId !== devId) return [];
            const isSource = edge.sourceDeviceId === devId;
            const peerId = isSource ? edge.targetDeviceId : edge.sourceDeviceId;
            return edge.links.map((lnk) => ({
              edge,
              lnk,
              localPort: isSource ? lnk.sourcePort : lnk.targetPort,
              peerPort: isSource ? lnk.targetPort : lnk.sourcePort,
              peerName: devNameMap.get(peerId) ?? '未知设备',
            }));
          });

          return (
            <>
              <Divider className="my-1.5" orientation="left" plain>
                <span className="text-xs text-slate-500">
                  已连接链路（{relatedLinks.length} 条）
                </span>
              </Divider>
              <div className="max-h-32 overflow-y-auto space-y-1.5 p-1.5 border border-slate-200 rounded bg-slate-50/60">
                {relatedLinks.length === 0 ? (
                  <div className="text-slate-400 text-center py-2">暂无互联连线</div>
                ) : (
                  relatedLinks.map(({ edge, lnk, localPort, peerPort, peerName }) => (
                    <div
                      key={lnk.id}
                      className="flex items-center justify-between px-2 py-1 bg-white rounded border border-slate-200"
                    >
                      <div className="min-w-0 flex-1 truncate text-[11px]">
                        <Tag color="blue" className="m-0 mr-1 text-[10px]">
                          {localPort || '?'}
                        </Tag>
                        <span className="text-slate-400 mx-1">↔</span>
                        <span className="font-medium text-slate-700">{peerName}</span>
                        <Tag color="green" className="m-0 ml-1 text-[10px]">
                          {peerPort || '?'}
                        </Tag>
                        <span className="text-slate-400 ml-2">
                          {lnk.cableType} · {lnk.length}m
                        </span>
                      </div>
                      <Space size={2} className="shrink-0 ml-2">
                        <Button
                          size="small"
                          type="text"
                          icon={<EditOutlined />}
                          title="编辑接口"
                          onClick={() => {
                            closeModal();
                            openConnectModal({
                              mode: 'edit',
                              sourceDeviceId: edge.sourceDeviceId,
                              targetDeviceId: edge.targetDeviceId,
                              edgeId: edge.id,
                            });
                          }}
                        />
                        <Popconfirm
                          title="确认删除该条物理连线？"
                          onConfirm={() => deletePhysicalLink(edge.id, lnk.id)}
                        >
                          <Button
                            size="small"
                            type="text"
                            danger
                            icon={<DeleteOutlined />}
                            title="删除连线"
                          />
                        </Popconfirm>
                      </Space>
                    </div>
                  ))
                )}
              </div>
            </>
          );
        })()}
      </div>
    </Modal>
  );
};
