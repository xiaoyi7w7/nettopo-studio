import React from 'react';
import { Button, Input, Popconfirm, Space, Table, Tag } from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';

export const VlanPlanView: React.FC = () => {
  const currentProject = useProjectStore((s) => s.currentProject);
  const addVlanPlan = useProjectStore((s) => s.addVlanPlan);
  const updateVlanPlan = useProjectStore((s) => s.updateVlanPlan);
  const deleteVlanPlan = useProjectStore((s) => s.deleteVlanPlan);
  const setActiveStep = useUIStore((s) => s.setActiveStep);

  if (!currentProject) return null;
  const items = currentProject.vlanPlans ?? [];

  return (
    <div className="w-full h-full flex flex-col bg-slate-50 overflow-hidden">
      <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-sm text-slate-800">6、VLAN 规划（IPv4 / IPv6 双栈）</span>
          <Tag color="blue" className="m-0">共 {items.length} 条规划</Tag>
        </div>
        <Space>
          <Button
            size="small"
            type="primary"
            icon={<PlusOutlined />}
            onClick={() =>
              addVlanPlan({
                purpose: '业务网段',
                ipv4Cidr: '10.240.1.0/24',
                ipv4Gateway: '10.240.1.254',
                vlanId: '616',
                appType: '互联',
                ipv6Cidr: '',
                ipv6Gateway: '',
                zone: '互联网区',
              })
            }
          >
            新增 VLAN 规划
          </Button>
          <Button size="small" onClick={() => setActiveStep('ip')}>
            下一步：IP 地址规划 →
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
            scroll={{ x: 1100 }}
            columns={[
              {
                title: '用途',
                dataIndex: 'purpose',
                width: 140,
                render: (v, rec) => (
                  <Input
                    size="small"
                    value={v}
                    onChange={(e) => updateVlanPlan(rec.id, { purpose: e.target.value })}
                  />
                ),
              },
              {
                title: 'IPv4 网段/掩码',
                dataIndex: 'ipv4Cidr',
                width: 150,
                render: (v, rec) => (
                  <Input
                    size="small"
                    value={v}
                    onChange={(e) => updateVlanPlan(rec.id, { ipv4Cidr: e.target.value })}
                  />
                ),
              },
              {
                title: 'IPv4 网关',
                dataIndex: 'ipv4Gateway',
                width: 140,
                render: (v, rec) => (
                  <Input
                    size="small"
                    value={v}
                    onChange={(e) => updateVlanPlan(rec.id, { ipv4Gateway: e.target.value })}
                  />
                ),
              },
              {
                title: 'VLAN ID',
                dataIndex: 'vlanId',
                width: 100,
                render: (v, rec) => (
                  <Input
                    size="small"
                    value={v}
                    onChange={(e) => updateVlanPlan(rec.id, { vlanId: e.target.value })}
                  />
                ),
              },
              {
                title: '应用类型',
                dataIndex: 'appType',
                width: 110,
                render: (v, rec) => (
                  <Input
                    size="small"
                    value={v}
                    onChange={(e) => updateVlanPlan(rec.id, { appType: e.target.value })}
                  />
                ),
              },
              {
                title: 'IPv6 网段/掩码',
                dataIndex: 'ipv6Cidr',
                width: 180,
                render: (v, rec) => (
                  <Input
                    size="small"
                    value={v}
                    onChange={(e) => updateVlanPlan(rec.id, { ipv6Cidr: e.target.value })}
                  />
                ),
              },
              {
                title: 'IPv6 网关',
                dataIndex: 'ipv6Gateway',
                width: 170,
                render: (v, rec) => (
                  <Input
                    size="small"
                    value={v}
                    onChange={(e) => updateVlanPlan(rec.id, { ipv6Gateway: e.target.value })}
                  />
                ),
              },
              {
                title: '所属区域',
                dataIndex: 'zone',
                width: 120,
                render: (v, rec) => (
                  <Input
                    size="small"
                    value={v}
                    onChange={(e) => updateVlanPlan(rec.id, { zone: e.target.value })}
                  />
                ),
              },
              {
                title: '操作',
                width: 60,
                align: 'center',
                render: (_, rec) => (
                  <Popconfirm title="确认删除？" onConfirm={() => deleteVlanPlan(rec.id)}>
                    <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                  </Popconfirm>
                ),
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
};
