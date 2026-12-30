import React, { useEffect, useState } from 'react';
import {
  Button,
  Divider,
  Input,
  InputNumber,
  List,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Tag,
} from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';
import { DEVICE_CATEGORY_META, DEFAULT_SETTINGS, getDeviceCategoryMeta } from '../../core/defaults';
import { DeviceCategory, DevicePort, GlobalDeviceModel } from '../../types';

export const DeviceModelLibraryModal: React.FC = () => {
  const open = useUIStore((s) => s.modelLibraryOpen);
  const setOpen = useUIStore((s) => s.setModelLibraryOpen);

  const deviceModels = useProjectStore((s) => s.deviceModels);
  const currentProject = useProjectStore((s) => s.currentProject);
  const fetchDeviceModels = useProjectStore((s) => s.fetchDeviceModels);
  const saveDeviceModel = useProjectStore((s) => s.saveDeviceModel);
  const deleteDeviceModel = useProjectStore((s) => s.deleteDeviceModel);

  const [editing, setEditing] = useState<{
    id?: string;
    brand: string;
    model: string;
    category: DeviceCategory;
    ports: DevicePort[];
  } | null>(null);

  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetchDeviceModels().catch(() => {
      // 离线时保留本地列表
    });
  }, [open, fetchDeviceModels]);

  const [portPrefix, setPortPrefix] = useState('GE1/0/');
  const [portStart, setPortStart] = useState(1);
  const [portCount, setPortCount] = useState(8);
  const [portType, setPortType] = useState('1G电');
  const [search, setSearch] = useState('');
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [extraCategories, setExtraCategories] = useState<string[]>([]);

  const portTypes = currentProject?.settings.portTypes ?? DEFAULT_SETTINGS.portTypes;

  // 汇总内置设备类型 + 型号库已有自定义类型 + 当前会话新增的自定义类型
  const categoryOptions = (() => {
    const builtInEntries = Object.entries(DEVICE_CATEGORY_META).map(([k, m]) => ({
      value: k,
      label: m.label,
    }));
    const knownKeys = new Set(builtInEntries.map((x) => x.value));
    const customSet = new Set<string>(extraCategories);
    for (const m of deviceModels) {
      if (m.category && !knownKeys.has(m.category)) {
        customSet.add(m.category);
      }
    }
    if (editing?.category && !knownKeys.has(editing.category)) {
      customSet.add(editing.category);
    }
    const customEntries = Array.from(customSet).map((c) => ({
      value: c,
      label: `${c}（自定义）`,
    }));
    return [...builtInEntries, ...customEntries];
  })();

  const handleAddCustomCategory = () => {
    const trimmed = customCategoryInput.trim();
    if (!trimmed) return;
    if (!extraCategories.includes(trimmed)) {
      setExtraCategories((prev) => [...prev, trimmed]);
    }
    if (editing) {
      setEditing({ ...editing, category: trimmed });
    }
    setCustomCategoryInput('');
    message.success(`已添加自定义设备类型「${trimmed}」`);
  };

  const startCreate = () => {
    setEditing({
      brand: '',
      model: '',
      category: 'firewall',
      ports: [],
    });
  };

  const startEdit = (m: GlobalDeviceModel) => {
    setEditing({
      id: m.id,
      brand: m.brand ?? '',
      model: m.model,
      category: m.category,
      ports: structuredClone(m.ports),
    });
  };

  const handleAppendPorts = () => {
    if (!editing) return;
    const added: DevicePort[] = [];
    for (let i = 0; i < portCount; i++) {
      added.push({ name: `${portPrefix}${portStart + i}`, portType });
    }
    setEditing({ ...editing, ports: [...editing.ports, ...added] });
  };

  const handleSaveModel = async () => {
    if (!editing) return;
    if (!editing.model.trim()) {
      message.warning('请输入设备型号名称');
      return;
    }
    setSaving(true);
    try {
      await saveDeviceModel({
        id: editing.id,
        brand: editing.brand.trim(),
        model: editing.model.trim(),
        category: editing.category,
        ports: editing.ports,
      });
      message.success(
        editing.id
          ? `已更新型号「${editing.model.trim()}」并同步至云端（全员可见）`
          : `已新增型号「${editing.model.trim()}」并同步至云端（全员可见）`
      );
      setEditing(null);
    } catch (err) {
      message.error(`保存失败：${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleRefreshCloud = async () => {
    setRefreshing(true);
    try {
      await fetchDeviceModels();
      message.success('已同步云端最新设备型号库');
    } catch (err) {
      message.error(`刷新失败：${(err as Error).message}`);
    } finally {
      setRefreshing(false);
    }
  };

  const filtered = deviceModels.filter(
    (m) =>
      !search.trim() ||
      m.model.toLowerCase().includes(search.trim().toLowerCase()) ||
      (m.brand ?? '').toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <Modal
      title="云端共享设备型号库（全员可见 · 跨项目共享型号与端口绑定）"
      open={open}
      width={760}
      onCancel={() => {
        setEditing(null);
        setOpen(false);
      }}
      footer={null}
    >
      {editing ? (
        <div className="space-y-3 text-xs pt-1">
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <div className="text-slate-500 mb-1">厂商/品牌</div>
              <Input
                size="small"
                placeholder="如：山石网科 / 华为"
                value={editing.brand}
                onChange={(e) => setEditing({ ...editing, brand: e.target.value })}
              />
            </div>
            <div>
              <div className="text-slate-500 mb-1">* 设备型号（唯一标识）</div>
              <Input
                size="small"
                placeholder="如：SG-6000-K2780-A"
                value={editing.model}
                onChange={(e) => setEditing({ ...editing, model: e.target.value })}
              />
            </div>
            <div>
              <div className="text-slate-500 mb-1">设备类型（支持自定义添加）</div>
              <Select
                size="small"
                showSearch
                optionFilterProp="label"
                className="w-full"
                value={editing.category}
                onChange={(v: DeviceCategory) => setEditing({ ...editing, category: v })}
                options={categoryOptions}
                dropdownRender={(menu) => (
                  <>
                    {menu}
                    <Divider className="my-1.5" />
                    <div
                      className="flex items-center gap-1.5 px-2 pb-1.5"
                      onMouseDown={(e) => e.stopPropagation()}
                    >
                      <Input
                        size="small"
                        placeholder="输入新设备类型，如：堡垒机"
                        value={customCategoryInput}
                        onChange={(e) => setCustomCategoryInput(e.target.value)}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomCategory();
                          }
                        }}
                      />
                      <Button
                        size="small"
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={handleAddCustomCategory}
                      >
                        添加
                      </Button>
                    </div>
                  </>
                )}
              />
            </div>
          </div>

          <Divider className="my-1.5" orientation="left" plain>
            <span className="text-xs text-slate-500">
              绑定物理接口（当前 {editing.ports.length} 个）
            </span>
          </Divider>

          <div className="flex items-center gap-1.5 bg-slate-50 p-2 rounded border border-slate-200 flex-wrap">
            <span className="text-slate-500 shrink-0">批量追加：</span>
            <Input
              size="small"
              className="w-24"
              placeholder="前缀 GE1/0/"
              value={portPrefix}
              onChange={(e) => setPortPrefix(e.target.value)}
            />
            <InputNumber
              size="small"
              className="w-16"
              min={0}
              value={portStart}
              onChange={(v) => setPortStart(v ?? 0)}
            />
            <span>起，共</span>
            <InputNumber
              size="small"
              className="w-16"
              min={1}
              max={64}
              value={portCount}
              onChange={(v) => setPortCount(v || 1)}
            />
            <span>个</span>
            <Select
              size="small"
              className="w-24"
              value={portType}
              onChange={setPortType}
              options={portTypes.map((p) => ({ value: p, label: p }))}
            />
            <Button size="small" icon={<PlusOutlined />} onClick={handleAppendPorts}>
              追加
            </Button>
            <Button
              size="small"
              onClick={() => setEditing({ ...editing, ports: [] })}
            >
              清空
            </Button>
          </div>

          <div className="max-h-40 overflow-y-auto flex flex-wrap gap-1 p-2 border border-slate-200 rounded bg-white">
            {editing.ports.length === 0 ? (
              <span className="text-slate-400">暂无接口，请在上方批量追加</span>
            ) : (
              editing.ports.map((p, i) => (
                <Tag
                  key={`${p.name}-${i}`}
                  closable
                  onClose={() =>
                    setEditing({
                      ...editing,
                      ports: editing.ports.filter((_, idx) => idx !== i),
                    })
                  }
                  className="m-0 text-[11px]"
                >
                  {p.name} <span className="text-slate-400">({p.portType})</span>
                </Tag>
              ))
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={() => setEditing(null)}>返回列表</Button>
            <Button type="primary" loading={saving} onClick={handleSaveModel}>
              {editing.id ? '保存修改并同步云端' : '保存型号并同步云端'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <Input
              size="small"
              allowClear
              className="w-64"
              placeholder="搜索厂商或型号..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Space size={6}>
              <Button
                size="small"
                icon={<ReloadOutlined />}
                loading={refreshing}
                onClick={handleRefreshCloud}
              >
                刷新云端
              </Button>
              <Button size="small" type="primary" icon={<PlusOutlined />} onClick={startCreate}>
                新增设备型号
              </Button>
            </Space>
          </div>

          <List
            bordered
            size="small"
            className="max-h-96 overflow-y-auto"
            dataSource={filtered}
            renderItem={(item) => (
              <List.Item
                actions={[
                  <Button
                    key="edit"
                    size="small"
                    type="link"
                    icon={<EditOutlined />}
                    onClick={() => startEdit(item)}
                  >
                    编辑
                  </Button>,
                  <Popconfirm
                    key="del"
                    title="确认从云端型号库删除该型号？（所有人将同步删除）"
                    onConfirm={async () => {
                      try {
                        await deleteDeviceModel(item.id);
                        message.success(`已删除型号「${item.model}」`);
                      } catch (err) {
                        message.error(`删除失败：${(err as Error).message}`);
                      }
                    }}
                  >
                    <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                  </Popconfirm>,
                ]}
              >
                <List.Item.Meta
                  title={
                    <Space size={6}>
                      {item.brand && <Tag className="m-0">{item.brand}</Tag>}
                      <span className="font-semibold text-sm text-slate-800">{item.model}</span>
                      <Tag color="blue" className="m-0">
                        {getDeviceCategoryMeta(item.category).label}
                      </Tag>
                      <Tag color="green" className="m-0">
                        {item.ports.length} 个接口
                      </Tag>
                    </Space>
                  }
                  description={
                    <span className="text-[11px] text-slate-400 truncate block max-w-lg">
                      {item.ports
                        .slice(0, 8)
                        .map((p) => p.name)
                        .join(', ')}
                      {item.ports.length > 8 ? ` ... 等 ${item.ports.length} 个端口` : ''}
                    </span>
                  }
                />
              </List.Item>
            )}
          />
        </div>
      )}
    </Modal>
  );
};
