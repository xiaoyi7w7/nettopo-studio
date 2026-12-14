import React from 'react';
import { Button, Input, InputNumber, message, Popconfirm, Space, Table, Tag, Tooltip } from 'antd';
import { DeleteOutlined, PlusOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';
import { HardwareItem } from '../../types';

export const HardwareListView: React.FC = () => {
  const currentProject = useProjectStore((s) => s.currentProject);
  const addHardwareItem = useProjectStore((s) => s.addHardwareItem);
  const updateHardwareItem = useProjectStore((s) => s.updateHardwareItem);
  const deleteHardwareItem = useProjectStore((s) => s.deleteHardwareItem);
  const splitHardwareToDevices = useProjectStore((s) => s.splitHardwareToDevices);
  const setActiveStep = useUIStore((s) => s.setActiveStep);

  if (!currentProject) return null;
  const items = currentProject.hardwareItems ?? [];

  const handleAdd = () => {
    addHardwareItem({
      deviceType: '交换机',
      brand: '新华三',
      model: 'H3C S5130S-36S-EI-G',
      spec: '',
      quantity: 2,
      remark: '新购',
    });
  };

  const handleSplit = (rec: HardwareItem) => {
    const created = splitHardwareToDevices(rec);
    message.success(`已按数量拆分为 ${created} 台设备并加入「2. 设备清单」`);
  };

  const totalQty = items.reduce((acc, i) => acc + (i.quantity || 0), 0);

  return (
    <div className="w-full h-full flex flex-col bg-slate-50 overflow-hidden">
      <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-sm text-slate-800">1、硬件清单（采购汇总）</span>
          <Tag color="blue" className="m-0">
            共 {items.length} 类 · {totalQty} 台设备
          </Tag>
          <span className="text-slate-400">
            录入硬件型号与数量后，可点击「拆分为设备」一键生成第 2 步设备清单
          </span>
        </div>
        <Space>
          <Button size="small" type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
            新增硬件项
          </Button>
          <Button size="small" onClick={() => setActiveStep('devices')}>
            下一步：设备清单 →
          </Button>
        </Space>
      </div>

      <div className="flex-1 overflow-auto p-4">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <Table
            size="small"
            pagination={false}
            rowKey="id"
            dataSource={items}
            scroll={{ x: 1000 }}
            columns={[
              {
                title: '序号',
                width: 56,
                align: 'center',
                render: (_, __, idx) => idx + 1,
              },
              {
                title: '设备类型',
                dataIndex: 'deviceType',
                width: 120,
                render: (val, rec) => (
                  <Input
                    size="small"
                    value={val}
                    onChange={(e) => updateHardwareItem(rec.id, { deviceType: e.target.value })}
                  />
                ),
              },
              {
                title: '厂商',
                dataIndex: 'brand',
                width: 120,
                render: (val, rec) => (
                  <Input
                    size="small"
                    value={val}
                    onChange={(e) => updateHardwareItem(rec.id, { brand: e.target.value })}
                  />
                ),
              },
              {
                title: '型号',
                dataIndex: 'model',
                width: 210,
                render: (val, rec) => (
                  <Input
                    size="small"
                    value={val}
                    onChange={(e) => updateHardwareItem(rec.id, { model: e.target.value })}
                  />
                ),
              },
              {
                title: '配置规格',
                dataIndex: 'spec',
                render: (val, rec) => (
                  <Input.TextArea
                    autoSize={{ minRows: 1, maxRows: 3 }}
                    size="small"
                    value={val}
                    placeholder="如：千兆电口28个、万兆SFP+端口8个、双电源..."
                    onChange={(e) => updateHardwareItem(rec.id, { spec: e.target.value })}
                  />
                ),
              },
              {
                title: '数量',
                dataIndex: 'quantity',
                width: 85,
                render: (val, rec) => (
                  <InputNumber
                    size="small"
                    min={1}
                    max={200}
                    className="w-full"
                    value={val}
                    onChange={(v) => updateHardwareItem(rec.id, { quantity: v || 1 })}
                  />
                ),
              },
              {
                title: '备注',
                dataIndex: 'remark',
                width: 110,
                render: (val, rec) => (
                  <Input
                    size="small"
                    value={val}
                    onChange={(e) => updateHardwareItem(rec.id, { remark: e.target.value })}
                  />
                ),
              },
              {
                title: '操作',
                width: 150,
                align: 'center',
                render: (_, rec) => (
                  <Space size={4}>
                    <Tooltip title="按数量生成独立设备实例并加入设备清单（自动关联全球型号库端口）">
                      <Button
                        size="small"
                        type="link"
                        icon={<ThunderboltOutlined />}
                        onClick={() => handleSplit(rec)}
                      >
                        拆分为设备
                      </Button>
                    </Tooltip>
                    <Popconfirm
                      title="确认删除该硬件项？"
                      onConfirm={() => deleteHardwareItem(rec.id)}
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
