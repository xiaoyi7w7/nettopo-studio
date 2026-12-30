import React, { useMemo, useState } from 'react';
import { Button, Input, Popconfirm, Select, Space, Table, Tag } from 'antd';
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  SearchOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';
import { DEVICE_CATEGORY_META } from '../../core/defaults';
import { DeviceCategory } from '../../types';

export const DeviceListView: React.FC = () => {
  const currentProject = useProjectStore((s) => s.currentProject);
  const updateDevice = useProjectStore((s) => s.updateDevice);
  const deleteDevicePermanently = useProjectStore((s) => s.deleteDevicePermanently);

  const openAddNodeModal = useUIStore((s) => s.openAddNodeModal);
  const setImportExcelOpen = useUIStore((s) => s.setImportExcelOpen);
  const setActiveStep = useUIStore((s) => s.setActiveStep);

  const [search, setSearch] = useState('');

  const filteredDevices = useMemo(() => {
    const list = currentProject?.devices ?? [];
    if (!search.trim()) return list;
    const q = search.trim().toLowerCase();
    return list.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        (d.asset?.model ?? '').toLowerCase().includes(q) ||
        (d.asset?.serialNumber ?? '').toLowerCase().includes(q) ||
        d.location.rack.toLowerCase().includes(q)
    );
  }, [currentProject, search]);

  if (!currentProject) return null;

  return (
    <div className="w-full h-full flex flex-col bg-slate-50 overflow-hidden">
      <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between flex-wrap gap-2 shrink-0">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-sm text-slate-800">2、设备清单【基线】</span>
          <Tag color="blue" className="m-0">
            共 {currentProject.devices.length} 台设备
          </Tag>
          <Input
            size="small"
            allowClear
            className="w-56"
            prefix={<SearchOutlined className="text-slate-400" />}
            placeholder="搜索名称/型号/SN/机柜..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Space>
          <Button
            size="small"
            icon={<UploadOutlined />}
            onClick={() => setImportExcelOpen(true)}
          >
            从 Excel 导入
          </Button>
          <Button
            size="small"
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => openAddNodeModal({ mode: 'create', defaultX: 260, defaultY: 180 })}
          >
            新增设备
          </Button>
          <Button size="small" onClick={() => setActiveStep('floorplan')}>
            下一步：机房平面图 →
          </Button>
        </Space>
      </div>

      <div className="flex-1 overflow-auto p-4">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <Table
            size="small"
            pagination={false}
            rowKey="id"
            dataSource={filteredDevices}
            scroll={{ x: 1420, y: 'calc(100vh - 230px)' }}
            columns={[
              {
                title: '序号',
                width: 52,
                align: 'center',
                render: (_, __, idx) => idx + 1,
              },
              {
                title: '设备名称',
                dataIndex: 'name',
                width: 230,
                fixed: 'left',
                render: (val, rec) => (
                  <Input
                    size="small"
                    value={val}
                    onChange={(e) => updateDevice(rec.id, { name: e.target.value })}
                  />
                ),
              },
              {
                title: '所属区域',
                width: 110,
                render: (_, rec) => (
                  <Input
                    size="small"
                    placeholder="如 互联网"
                    value={rec.asset?.zoneName ?? ''}
                    onChange={(e) =>
                      updateDevice(rec.id, { asset: { ...rec.asset, zoneName: e.target.value } })
                    }
                  />
                ),
              },
              {
                title: '设备类型',
                dataIndex: 'category',
                width: 120,
                render: (val: DeviceCategory, rec) => {
                  const builtIn = Object.entries(DEVICE_CATEGORY_META).map(([k, m]) => ({
                    value: k,
                    label: m.label,
                  }));
                  const hasVal = builtIn.some((o) => o.value === val);
                  return (
                    <Select
                      size="small"
                      className="w-full"
                      value={val}
                      onChange={(v) => updateDevice(rec.id, { category: v })}
                      options={hasVal ? builtIn : [...builtIn, { value: val, label: val }]}
                    />
                  );
                },
              },
              {
                title: '品牌',
                width: 95,
                render: (_, rec) => (
                  <Input
                    size="small"
                    value={rec.asset?.brand ?? ''}
                    onChange={(e) =>
                      updateDevice(rec.id, { asset: { ...rec.asset, brand: e.target.value } })
                    }
                  />
                ),
              },
              {
                title: '型号',
                width: 150,
                render: (_, rec) => (
                  <Input
                    size="small"
                    value={rec.asset?.model ?? ''}
                    onChange={(e) =>
                      updateDevice(rec.id, { asset: { ...rec.asset, model: e.target.value } })
                    }
                  />
                ),
              },
              {
                title: '序列号 (SN)',
                width: 165,
                render: (_, rec) => (
                  <Input
                    size="small"
                    value={rec.asset?.serialNumber ?? ''}
                    onChange={(e) =>
                      updateDevice(rec.id, {
                        asset: { ...rec.asset, serialNumber: e.target.value },
                      })
                    }
                  />
                ),
              },
              {
                title: '机房',
                width: 90,
                render: (_, rec) => (
                  <Input
                    size="small"
                    value={rec.location.room}
                    onChange={(e) =>
                      updateDevice(rec.id, {
                        location: { ...rec.location, room: e.target.value },
                      })
                    }
                  />
                ),
              },
              {
                title: '楼层',
                width: 70,
                render: (_, rec) => (
                  <Input
                    size="small"
                    value={rec.location.floor}
                    onChange={(e) =>
                      updateDevice(rec.id, {
                        location: { ...rec.location, floor: e.target.value },
                      })
                    }
                  />
                ),
              },
              {
                title: '机柜',
                width: 80,
                render: (_, rec) => (
                  <Input
                    size="small"
                    value={rec.location.rack}
                    onChange={(e) =>
                      updateDevice(rec.id, {
                        location: { ...rec.location, rack: e.target.value },
                      })
                    }
                  />
                ),
              },
              {
                title: 'U位',
                width: 85,
                render: (_, rec) => (
                  <Input
                    size="small"
                    value={rec.location.uPos}
                    onChange={(e) =>
                      updateDevice(rec.id, {
                        location: { ...rec.location, uPos: e.target.value },
                      })
                    }
                  />
                ),
              },
              {
                title: '管理地址',
                width: 125,
                render: (_, rec) => (
                  <Input
                    size="small"
                    value={rec.asset?.mgmtIp ?? ''}
                    onChange={(e) =>
                      updateDevice(rec.id, { asset: { ...rec.asset, mgmtIp: e.target.value } })
                    }
                  />
                ),
              },
              {
                title: '备注',
                width: 95,
                render: (_, rec) => (
                  <Input
                    size="small"
                    value={rec.asset?.remark ?? ''}
                    onChange={(e) =>
                      updateDevice(rec.id, { asset: { ...rec.asset, remark: e.target.value } })
                    }
                  />
                ),
              },
              {
                title: '操作',
                width: 85,
                fixed: 'right',
                align: 'center',
                render: (_, rec) => (
                  <Space size={2}>
                    <Button
                      size="small"
                      type="text"
                      icon={<EditOutlined />}
                      title="编辑端口与详情"
                      onClick={() => openAddNodeModal({ mode: 'edit', editDeviceId: rec.id })}
                    />
                    <Popconfirm
                      title="确认删除该设备？"
                      onConfirm={() => deleteDevicePermanently(rec.id)}
                    >
                      <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                  </Space>
                ),
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
};
