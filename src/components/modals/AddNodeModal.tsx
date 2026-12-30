import React, { useEffect, useState } from 'react';
import {
  AutoComplete,
  Button,
  Checkbox,
  Divider,
  Empty,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Tabs,
  Tag,
  Tooltip,
} from 'antd';
import {
  AppstoreOutlined,
  CloudUploadOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
  RollbackOutlined,
  SaveOutlined,
  SearchOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';
import { useIconPackStore } from '../../store/useIconPackStore';
import { useAuthStore } from '../../store/useAuthStore';
import { getDeviceCategoryMeta } from '../../core/defaults';
import { BuiltInDeviceCategory, DeviceCategory, DevicePort } from '../../types';
import { getDeviceSvgDataUri } from '../icons/deviceSvgs';
import { getDevicePorts, incrementPortName } from '../../core/portGenerator';

const CATEGORY_LIST: BuiltInDeviceCategory[] = [
  'router',
  'core_switch',
  'switch',
  'firewall',
  'lb',
  'server',
  'ztna',
  'isp_cloud',
  'ips',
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

  const authUser = useAuthStore((s) => s.user);
  const builtinPacks = useIconPackStore((s) => s.builtinPacks);
  const customPacks = useIconPackStore((s) => s.customPacks);
  const packsLoading = useIconPackStore((s) => s.loading);
  const loadPacks = useIconPackStore((s) => s.loadPacks);
  const importIconPack = useIconPackStore((s) => s.importIconPack);
  const deleteCustomPack = useIconPackStore((s) => s.deleteCustomPack);

  const [category, setCategory] = useState<DeviceCategory>('switch');
  const [customIcon, setCustomIcon] = useState<string | undefined>(undefined);
  const [customIconName, setCustomIconName] = useState<string | undefined>(undefined);
  const [iconTab, setIconTab] = useState<'builtin' | 'external'>('builtin');
  const [activePackId, setActivePackId] = useState<string>('2019-enterprise-blue');
  const [iconSearch, setIconSearch] = useState('');
  const [importPackOpen, setImportPackOpen] = useState(false);
  const [importPackName, setImportPackName] = useState('');
  const [importPackFiles, setImportPackFiles] = useState<File[]>([]);
  const [importingPack, setImportingPack] = useState(false);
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
    loadPacks(true);
    setIconSearch('');
    if (modalState.mode === 'edit' && modalState.editDeviceId) {
      const dev = currentProject.devices.find((d) => d.id === modalState.editDeviceId);
      if (dev) {
        setCategory(dev.category);
        setCustomIcon(dev.customIcon);
        setCustomIconName(dev.customIconName);
        setIconTab(dev.customIcon ? 'external' : 'builtin');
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
      setCustomIcon(undefined);
      setCustomIconName(undefined);
      setIconTab('builtin');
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
  }, [modalState, currentProject, loadPacks]);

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
        customIcon,
        customIconName,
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
          customIcon,
          customIconName,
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

  const allPacks = [...customPacks, ...builtinPacks];
  const activePack = allPacks.find((p) => p.id === activePackId) ?? allPacks[0];
  const filteredExternalIcons = (activePack?.icons ?? []).filter((ic) => {
    const q = iconSearch.trim().toLowerCase();
    return !q || ic.name.toLowerCase().includes(q);
  });

  const handleImportPackConfirm = async () => {
    if (importPackFiles.length === 0) {
      message.warning('请选择 .zip 图标包或图片文件（PNG / SVG / JPG / WebP）');
      return;
    }
    setImportingPack(true);
    try {
      const pack = await importIconPack(importPackName, importPackFiles);
      setActivePackId(pack.id);
      setIconTab('external');
      setImportPackOpen(false);
      setImportPackName('');
      setImportPackFiles([]);
      message.success(
        `已成功导入外挂图标库「${pack.name}」（共 ${pack.icons.length} 个图标），已同步云端全员共享`
      );
    } catch (err) {
      message.error((err as Error).message);
    } finally {
      setImportingPack(false);
    }
  };

  const currentMeta = getDeviceCategoryMeta(category);

  return (
    <Modal
      title={modalState.mode === 'edit' ? '编辑节点属性与物理接口' : '添加节点 (Add New Node)'}
      open={modalState.open}
      width={720}
      onCancel={closeModal}
      onOk={handleOk}
      okText={modalState.mode === 'edit' ? '保存修改' : `添加 ${count} 台节点`}
    >
      <div className="space-y-3 text-xs pt-1">
        {/* 当前选用图标与类型预览条 */}
        <div className="flex items-center justify-between bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-11 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center p-1 shrink-0">
              <img
                src={getDeviceSvgDataUri(category, customIcon)}
                alt={customIconName || currentMeta.label}
                className="max-w-full max-h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-semibold text-slate-700">
                  设备类型：{currentMeta.label}
                </span>
                {customIcon ? (
                  <Tag color="purple" className="m-0 text-[10px]">
                    外挂图标：{customIconName || '已选用'}
                  </Tag>
                ) : (
                  <Tag color="blue" className="m-0 text-[10px]">
                    系统自带图标
                  </Tag>
                )}
              </div>
              <div className="text-[11px] text-slate-400">
                系统自带图标不满足时，可切换至「外挂图标库」选用或导入自定义图标包
              </div>
            </div>
          </div>
          {customIcon && (
            <Button
              size="small"
              icon={<RollbackOutlined />}
              onClick={() => {
                setCustomIcon(undefined);
                setCustomIconName(undefined);
              }}
            >
              恢复系统图标
            </Button>
          )}
        </div>

        {/* 图标选择双 Tab：系统自带图标 / 外挂图标库 */}
        <Tabs
          size="small"
          activeKey={iconTab}
          onChange={(k) => setIconTab(k as 'builtin' | 'external')}
          className="mb-0"
          items={[
            {
              key: 'builtin',
              label: (
                <span className="text-xs">
                  <AppstoreOutlined className="mr-1" />
                  系统自带图标 ({CATEGORY_LIST.length})
                </span>
              ),
              children: (
                <div className="grid grid-cols-8 gap-1.5 pt-1">
                  {CATEGORY_LIST.map((cat) => {
                    const meta = getDeviceCategoryMeta(cat);
                    const active = category === cat && !customIcon;
                    return (
                      <div
                        key={cat}
                        onClick={() => {
                          setCategory(cat);
                          setCustomIcon(undefined);
                          setCustomIconName(undefined);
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
                        <img
                          src={getDeviceSvgDataUri(cat)}
                          alt={meta.label}
                          className="w-8 h-6 object-contain"
                        />
                        <span className="text-[10px] text-slate-600 mt-0.5 truncate w-full text-center">
                          {meta.shortLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ),
            },
            {
              key: 'external',
              label: (
                <span className="text-xs">
                  <CloudUploadOutlined className="mr-1" />
                  外挂图标库 ({allPacks.reduce((s, p) => s + p.icons.length, 0)})
                </span>
              ),
              children: (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Select
                      size="small"
                      className="flex-1 min-w-[210px]"
                      loading={packsLoading}
                      value={activePack?.id}
                      onChange={(v) => setActivePackId(v)}
                      placeholder="选择外挂图标库..."
                      options={allPacks.map((p) => ({
                        value: p.id,
                        label:
                          p.source === 'custom'
                            ? `[云端共享${p.uploadedBy ? ` · ${p.uploadedBy}` : ''}] ${p.name} (${p.icons.length})`
                            : `${p.name} (${p.icons.length})`,
                      }))}
                    />
                    <Input
                      size="small"
                      allowClear
                      className="w-36"
                      prefix={<SearchOutlined className="text-slate-400" />}
                      placeholder="搜索图标名称..."
                      value={iconSearch}
                      onChange={(e) => setIconSearch(e.target.value)}
                    />
                    <Tooltip title="刷新云端外挂图标库">
                      <Button
                        size="small"
                        icon={<ReloadOutlined />}
                        loading={packsLoading}
                        onClick={() => loadPacks(true)}
                      />
                    </Tooltip>
                    <Button
                      size="small"
                      type="primary"
                      ghost
                      icon={<CloudUploadOutlined />}
                      onClick={() => setImportPackOpen(true)}
                    >
                      导入外挂库
                    </Button>
                    {activePack?.source === 'custom' &&
                      (authUser?.role === 'admin' ||
                        activePack.uploadedBy === authUser?.username) && (
                        <Popconfirm
                          title={`确认删除云端外挂库「${activePack.name}」？（所有成员将同步移除）`}
                          onConfirm={async () => {
                            try {
                              await deleteCustomPack(activePack.id);
                              setActivePackId(builtinPacks[0]?.id ?? '');
                              message.success('已删除云端外挂图标库');
                            } catch (err) {
                              message.error((err as Error).message);
                            }
                          }}
                        >
                          <Button
                            size="small"
                            danger
                            icon={<DeleteOutlined />}
                            title="删除该云端外挂库"
                          />
                        </Popconfirm>
                      )}
                  </div>

                  <div className="h-44 overflow-y-auto border border-slate-200 rounded-xl p-2 bg-slate-50/60">
                    {filteredExternalIcons.length === 0 ? (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description={packsLoading ? '正在加载外挂图标库...' : '未匹配到图标'}
                        className="my-6"
                      />
                    ) : (
                      <div className="grid grid-cols-6 gap-1.5">
                        {filteredExternalIcons.map((ic) => {
                          const active = customIcon === ic.url;
                          return (
                            <Tooltip key={ic.id} title={ic.name} mouseEnterDelay={0.3}>
                              <div
                                onClick={() => {
                                  setCustomIcon(ic.url);
                                  setCustomIconName(ic.name);
                                }}
                                className={`flex flex-col items-center p-1.5 rounded-lg border bg-white cursor-pointer transition-all ${
                                  active
                                    ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-300 shadow-sm'
                                    : 'border-slate-200 hover:border-blue-300'
                                }`}
                              >
                                <img
                                  src={ic.url}
                                  alt={ic.name}
                                  loading="lazy"
                                  className="w-10 h-8 object-contain"
                                />
                                <span className="text-[10px] text-slate-600 mt-1 truncate w-full text-center">
                                  {ic.name}
                                </span>
                              </div>
                            </Tooltip>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ),
            },
          ]}
        />

        {/* 导入自定义外挂图标库弹窗 */}
        <Modal
          title="导入外挂图标库"
          open={importPackOpen}
          width={460}
          confirmLoading={importingPack}
          onCancel={() => {
            setImportPackOpen(false);
            setImportPackFiles([]);
          }}
          onOk={handleImportPackConfirm}
          okText="确认导入"
        >
          <div className="space-y-3 text-xs pt-2">
            <div className="bg-blue-50 border border-blue-200/80 rounded-lg px-3 py-2 text-slate-600 leading-relaxed">
              支持导入 <b>.zip 图标压缩包</b> 或多选本地图片（<b>PNG / SVG / JPG / WebP</b>），导入后将自动上传至云服务器保存为共享外挂库，<b>所有成员均可直接使用</b>。
            </div>
            <div>
              <div className="text-slate-500 mb-1">外挂图标库名称</div>
              <Input
                placeholder="例如：深信服全产品图标库 / 思科蓝标库"
                value={importPackName}
                onChange={(e) => setImportPackName(e.target.value)}
              />
            </div>
            <div>
              <div className="text-slate-500 mb-1">选择图标文件或 .zip 压缩包</div>
              <input
                type="file"
                multiple
                accept=".zip,.png,.svg,.jpg,.jpeg,.webp"
                className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-blue-50 file:text-blue-600 hover:file:bg-blue-100 cursor-pointer"
                onChange={(e) => {
                  const list = Array.from(e.target.files ?? []);
                  setImportPackFiles(list);
                  if (!importPackName.trim() && list.length === 1 && list[0].name.endsWith('.zip')) {
                    setImportPackName(list[0].name.replace(/\.zip$/i, ''));
                  }
                }}
              />
              {importPackFiles.length > 0 && (
                <div className="mt-1.5 text-[11px] text-green-600">
                  已选择 {importPackFiles.length} 个文件（
                  {importPackFiles
                    .slice(0, 3)
                    .map((f) => f.name)
                    .join('、')}
                  {importPackFiles.length > 3 ? ' 等' : ''}）
                </div>
              )}
            </div>
          </div>
        </Modal>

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
