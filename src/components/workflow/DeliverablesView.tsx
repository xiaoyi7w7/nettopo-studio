import React, { useMemo, useState } from 'react';
import { Button, Checkbox, Input, message, Popconfirm, Space, Table, Tabs, Tag } from 'antd';
import { DeleteOutlined, FileExcelOutlined, PlusOutlined } from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { DEVICE_CATEGORY_META } from '../../core/defaults';
import { exportFullDesignWorkbook, exportWiringWorkbook } from '../../io/excelExport';

export const DeliverablesView: React.FC = () => {
  const currentProject = useProjectStore((s) => s.currentProject);
  const addConsumable = useProjectStore((s) => s.addConsumable);
  const updateConsumable = useProjectStore((s) => s.updateConsumable);
  const deleteConsumable = useProjectStore((s) => s.deleteConsumable);

  const [includePasswords, setIncludePasswords] = useState(false);

  const { deviceLabels, cableLabels } = useMemo(() => {
    if (!currentProject) return { deviceLabels: [], cableLabels: [] };
    const devMap = new Map(currentProject.devices.map((d) => [d.id, d]));

    const devLabels = currentProject.devices
      .filter((d) => !d.isExternal)
      .map((d, i) => ({
        key: d.id,
        idx: i + 1,
        name: d.name,
        type: DEVICE_CATEGORY_META[d.category]?.label ?? d.category,
        loc: `${d.location.room} ${d.location.rack}[${d.location.uPos || '-'}]`,
        sn: d.asset?.serialNumber ?? '',
        mgmtIp: d.asset?.mgmtIp ?? '',
        psu1: `${d.name}_PSU1`,
        psu2: `${d.name}_PSU2`,
      }));

    const cabLabels: Array<{ key: string; idx: number; aFr: string; aTo: string }> = [];
    let cIdx = 1;
    for (const edge of currentProject.edges) {
      const s = devMap.get(edge.sourceDeviceId);
      const t = devMap.get(edge.targetDeviceId);
      for (const lnk of edge.links) {
        cabLabels.push({
          key: lnk.id,
          idx: cIdx++,
          aFr: `Fr：${s?.location.rack || '-'}-${s?.location.uPos || '-'}-${s?.name || ''}-${lnk.sourcePort || '-'}`,
          aTo: `To：${t?.location.rack || '-'}-${t?.location.uPos || '-'}-${t?.name || ''}-${lnk.targetPort || '-'}`,
        });
      }
    }

    return { deviceLabels: devLabels, cableLabels: cabLabels };
  }, [currentProject]);

  if (!currentProject) return null;
  const consumables = currentProject.consumables ?? [];

  const handleExportFull = async () => {
    try {
      await exportFullDesignWorkbook(currentProject, { includePasswords });
      message.success('全套工程设计文件（12个Sheet）导出成功！');
    } catch (err) {
      message.error(`导出失败: ${(err as Error).message}`);
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-slate-50 overflow-hidden">
      <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between flex-wrap gap-2 shrink-0">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-sm text-slate-800">10、标签、耗材与全套交付导出</span>
          <Checkbox
            checked={includePasswords}
            onChange={(e) => setIncludePasswords(e.target.checked)}
          >
            导出时包含设备登录明文密码（不勾选则脱敏为 ******）
          </Checkbox>
        </div>
        <Space>
          <Button
            size="small"
            icon={<FileExcelOutlined />}
            onClick={() => exportWiringWorkbook(currentProject)}
          >
            仅导出布线套件 (5-Sheet)
          </Button>
          <Button
            size="small"
            type="primary"
            icon={<FileExcelOutlined />}
            onClick={handleExportFull}
          >
            一键导出全套设计文件 (12-Sheet)
          </Button>
        </Space>
      </div>

      <div className="flex-1 overflow-auto p-4">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-3">
          <Tabs
            size="small"
            items={[
              {
                key: 'dev-labels',
                label: (
                  <span>
                    设备及电源标签 <Tag className="ml-1">{deviceLabels.length}</Tag>
                  </span>
                ),
                children: (
                  <Table
                    size="small"
                    pagination={false}
                    dataSource={deviceLabels}
                    scroll={{ y: 'calc(100vh - 280px)' }}
                    columns={[
                      { title: '序号', dataIndex: 'idx', width: 55, align: 'center' },
                      { title: '设备名称', dataIndex: 'name', width: 220, ellipsis: true },
                      { title: '安装位置', dataIndex: 'loc', width: 170 },
                      { title: '序列号', dataIndex: 'sn', width: 150 },
                      { title: 'PSU1 电源标签', dataIndex: 'psu1', width: 240, ellipsis: true },
                      { title: 'PSU2 电源标签', dataIndex: 'psu2', width: 240, ellipsis: true },
                    ]}
                  />
                ),
              },
              {
                key: 'cable-labels',
                label: (
                  <span>
                    线缆标签预览 <Tag className="ml-1">{cableLabels.length}</Tag>
                  </span>
                ),
                children: (
                  <Table
                    size="small"
                    pagination={false}
                    dataSource={cableLabels}
                    scroll={{ y: 'calc(100vh - 280px)' }}
                    columns={[
                      { title: '序号', dataIndex: 'idx', width: 55, align: 'center' },
                      { title: 'A端本端【Fr：】', dataIndex: 'aFr' },
                      { title: 'A端对端【To：】', dataIndex: 'aTo' },
                    ]}
                  />
                ),
              },
              {
                key: 'consumables',
                label: (
                  <span>
                    辅材/耗材清单 <Tag className="ml-1">{consumables.length}</Tag>
                  </span>
                ),
                children: (
                  <div className="space-y-2">
                    <div className="flex justify-end">
                      <Button
                        size="small"
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={() =>
                          addConsumable({
                            type: '标签纸（P型）',
                            spec: '精臣，黄底黑字/270张/盒',
                            quantity: '5',
                            remark: '',
                          })
                        }
                      >
                        添加耗材项
                      </Button>
                    </div>
                    <Table
                      size="small"
                      pagination={false}
                      rowKey="id"
                      dataSource={consumables}
                      columns={[
                        {
                          title: '类型',
                          dataIndex: 'type',
                          width: 180,
                          render: (v, rec) => (
                            <Input
                              size="small"
                              value={v}
                              onChange={(e) => updateConsumable(rec.id, { type: e.target.value })}
                            />
                          ),
                        },
                        {
                          title: '品牌型号及规格',
                          dataIndex: 'spec',
                          render: (v, rec) => (
                            <Input
                              size="small"
                              value={v}
                              onChange={(e) => updateConsumable(rec.id, { spec: e.target.value })}
                            />
                          ),
                        },
                        {
                          title: '数量[个/盒/卷]',
                          dataIndex: 'quantity',
                          width: 140,
                          render: (v, rec) => (
                            <Input
                              size="small"
                              value={v}
                              onChange={(e) =>
                                updateConsumable(rec.id, { quantity: e.target.value })
                              }
                            />
                          ),
                        },
                        {
                          title: '备注',
                          dataIndex: 'remark',
                          width: 160,
                          render: (v, rec) => (
                            <Input
                              size="small"
                              value={v}
                              onChange={(e) => updateConsumable(rec.id, { remark: e.target.value })}
                            />
                          ),
                        },
                        {
                          title: '操作',
                          width: 60,
                          align: 'center',
                          render: (_, rec) => (
                            <Popconfirm
                              title="确认删除？"
                              onConfirm={() => deleteConsumable(rec.id)}
                            >
                              <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                            </Popconfirm>
                          ),
                        },
                      ]}
                    />
                  </div>
                ),
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
};
