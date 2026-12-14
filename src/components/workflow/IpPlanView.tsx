import React, { useMemo } from 'react';
import { Button, Input, Space, Table, Tag } from 'antd';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';

export const IpPlanView: React.FC = () => {
  const currentProject = useProjectStore((s) => s.currentProject);
  const updateIpLinkExt = useProjectStore((s) => s.updateIpLinkExt);
  const setActiveStep = useUIStore((s) => s.setActiveStep);

  const rows = useMemo(() => {
    if (!currentProject) return [];
    const devMap = new Map(currentProject.devices.map((d) => [d.id, d]));
    const exts = currentProject.ipLinkExts ?? {};
    const list: Array<{
      linkId: string;
      zoneName: string;
      srcName: string;
      srcMgmtIp: string;
      srcPort: string;
      srcAgg: string;
      srcIp: string;
      tgtName: string;
      tgtPort: string;
      tgtAgg: string;
      tgtIp: string;
    }> = [];

    for (const edge of currentProject.edges) {
      const sDev = devMap.get(edge.sourceDeviceId);
      const tDev = devMap.get(edge.targetDeviceId);
      for (const lnk of edge.links) {
        const ext = exts[lnk.id] ?? {};
        list.push({
          linkId: lnk.id,
          zoneName: ext.zoneName ?? sDev?.asset?.zoneName ?? '',
          srcName: sDev?.name ?? '',
          srcMgmtIp: sDev?.asset?.mgmtIp ?? '',
          srcPort: lnk.sourcePort,
          srcAgg: ext.sourceAgg ?? '',
          srcIp: ext.sourceIp ?? '',
          tgtName: tDev?.name ?? '',
          tgtPort: lnk.targetPort,
          tgtAgg: ext.targetAgg ?? '',
          tgtIp: ext.targetIp ?? '',
        });
      }
    }
    return list;
  }, [currentProject]);

  if (!currentProject) return null;

  return (
    <div className="w-full h-full flex flex-col bg-slate-50 overflow-hidden">
      <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-sm text-slate-800">7、IP 地址规划（与拓扑链路自动联动）</span>
          <Tag color="blue" className="m-0">
            自动继承 {rows.length} 条物理链路
          </Tag>
        </div>
        <Space>
          <Button size="small" onClick={() => setActiveStep('links')}>
            下一步：设备连线表 →
          </Button>
        </Space>
      </div>

      <div className="flex-1 overflow-auto p-4">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <Table
            size="small"
            pagination={false}
            rowKey="linkId"
            dataSource={rows}
            scroll={{ x: 1450, y: 'calc(100vh - 230px)' }}
            columns={[
              {
                title: '网络区域',
                dataIndex: 'zoneName',
                width: 110,
                render: (v, rec) => (
                  <Input
                    size="small"
                    value={v}
                    onChange={(e) => updateIpLinkExt(rec.linkId, { zoneName: e.target.value })}
                  />
                ),
              },
              { title: '本端设备名', dataIndex: 'srcName', width: 210, ellipsis: true },
              { title: '管理地址', dataIndex: 'srcMgmtIp', width: 120 },
              { title: '本端物理接口', dataIndex: 'srcPort', width: 115 },
              {
                title: '本端聚合组号',
                dataIndex: 'srcAgg',
                width: 100,
                render: (v, rec) => (
                  <Input
                    size="small"
                    placeholder="如 11 或 /"
                    value={v}
                    onChange={(e) => updateIpLinkExt(rec.linkId, { sourceAgg: e.target.value })}
                  />
                ),
              },
              {
                title: '本端IP地址（放行VLAN）',
                dataIndex: 'srcIp',
                width: 190,
                render: (v, rec) => (
                  <Input.TextArea
                    autoSize={{ minRows: 1, maxRows: 3 }}
                    size="small"
                    placeholder="如 VLAN616 / 10.240.1.1/30"
                    value={v}
                    onChange={(e) => updateIpLinkExt(rec.linkId, { sourceIp: e.target.value })}
                  />
                ),
              },
              { title: '对端设备名', dataIndex: 'tgtName', width: 210, ellipsis: true },
              { title: '对端物理接口', dataIndex: 'tgtPort', width: 115 },
              {
                title: '对端聚合组号',
                dataIndex: 'tgtAgg',
                width: 100,
                render: (v, rec) => (
                  <Input
                    size="small"
                    placeholder="如 1 或 /"
                    value={v}
                    onChange={(e) => updateIpLinkExt(rec.linkId, { targetAgg: e.target.value })}
                  />
                ),
              },
              {
                title: '对端IP地址（放行VLAN）',
                dataIndex: 'tgtIp',
                width: 190,
                render: (v, rec) => (
                  <Input.TextArea
                    autoSize={{ minRows: 1, maxRows: 3 }}
                    size="small"
                    placeholder="如 10.240.1.2/30"
                    value={v}
                    onChange={(e) => updateIpLinkExt(rec.linkId, { targetIp: e.target.value })}
                  />
                ),
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
};
