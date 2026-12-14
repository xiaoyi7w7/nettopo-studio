import React, { useMemo, useState } from 'react';
import { Button, Input, Select, Space, Table, Tag } from 'antd';
import { FileExcelOutlined, SearchOutlined } from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';
import { exportWiringWorkbook } from '../../io/excelExport';

export const LinksTableView: React.FC = () => {
  const currentProject = useProjectStore((s) => s.currentProject);
  const updatePhysicalLink = useProjectStore((s) => s.updatePhysicalLink);
  const setActiveStep = useUIStore((s) => s.setActiveStep);
  const openConnectModal = useUIStore((s) => s.openConnectModal);

  const [search, setSearch] = useState('');

  const rows = useMemo(() => {
    if (!currentProject) return [];
    const devMap = new Map(currentProject.devices.map((d) => [d.id, d]));
    const flat: Array<{
      key: string;
      index: number;
      edgeId: string;
      linkId: string;
      sourceRoom: string;
      sourceRack: string;
      sourceUPos: string;
      sourceName: string;
      portType: string;
      sourcePort: string;
      targetRoom: string;
      targetRack: string;
      targetUPos: string;
      targetName: string;
      targetPort: string;
      cableLength: number | string;
      cableType: string;
    }> = [];
    let idx = 1;
    for (const edge of currentProject.edges) {
      const sDev = devMap.get(edge.sourceDeviceId);
      const tDev = devMap.get(edge.targetDeviceId);
      for (const lnk of edge.links) {
        flat.push({
          key: lnk.id,
          index: idx++,
          edgeId: edge.id,
          linkId: lnk.id,
          sourceRoom: sDev?.location.room ?? '',
          sourceRack: sDev?.location.rack ?? '',
          sourceUPos: sDev?.location.uPos ?? '',
          sourceName: sDev?.name ?? '',
          portType: lnk.portType,
          sourcePort: lnk.sourcePort,
          targetRoom: tDev?.location.room ?? '',
          targetRack: tDev?.location.rack ?? '',
          targetUPos: tDev?.location.uPos ?? '',
          targetName: tDev?.name ?? '',
          targetPort: lnk.targetPort,
          cableLength: lnk.length,
          cableType: lnk.cableType,
        });
      }
    }
    if (!search.trim()) return flat;
    const q = search.trim().toLowerCase();
    return flat.filter(
      (r) =>
        r.sourceName.toLowerCase().includes(q) ||
        r.targetName.toLowerCase().includes(q) ||
        r.sourcePort.toLowerCase().includes(q) ||
        r.targetPort.toLowerCase().includes(q) ||
        r.sourceRack.toLowerCase().includes(q) ||
        r.targetRack.toLowerCase().includes(q)
    );
  }, [currentProject, search]);

  if (!currentProject) return null;

  return (
    <div className="w-full h-full flex flex-col bg-slate-50 overflow-hidden">
      <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between flex-wrap gap-2 shrink-0">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-sm text-slate-800">8、设备连线表（机房布线核心表）</span>
          <Tag color="blue" className="m-0">共 {rows.length} 条物理线</Tag>
          <Input
            size="small"
            allowClear
            className="w-56"
            prefix={<SearchOutlined className="text-slate-400" />}
            placeholder="搜索设备/端口/机柜..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Space>
          <Button
            size="small"
            type="primary"
            icon={<FileExcelOutlined />}
            onClick={() => exportWiringWorkbook(currentProject)}
          >
            导出 Excel
          </Button>
          <Button size="small" onClick={() => setActiveStep('login')}>
            下一步：设备登录信息 →
          </Button>
        </Space>
      </div>

      <div className="flex-1 overflow-auto p-4">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <Table
            size="small"
            pagination={false}
            dataSource={rows}
            scroll={{ x: 1380, y: 'calc(100vh - 230px)' }}
            onRow={(rec) => ({
              onDoubleClick: () => {
                const edgeObj = currentProject.edges.find((e) => e.id === rec.edgeId);
                if (edgeObj) {
                  openConnectModal({
                    mode: 'edit',
                    sourceDeviceId: edgeObj.sourceDeviceId,
                    targetDeviceId: edgeObj.targetDeviceId,
                    edgeId: edgeObj.id,
                  });
                }
              },
            })}
            columns={[
              { title: '序号', dataIndex: 'index', width: 52, align: 'center' },
              { title: '本端机房', dataIndex: 'sourceRoom', width: 80 },
              { title: '本端机柜', dataIndex: 'sourceRack', width: 75 },
              { title: '本端U位', dataIndex: 'sourceUPos', width: 80 },
              { title: '本端设备', dataIndex: 'sourceName', width: 220, ellipsis: true },
              {
                title: '端口类型',
                dataIndex: 'portType',
                width: 105,
                render: (val, rec) => (
                  <Select
                    size="small"
                    className="w-full"
                    value={val}
                    onChange={(v) => updatePhysicalLink(rec.edgeId, rec.linkId, { portType: v })}
                    options={currentProject.settings.portTypes.map((p) => ({
                      value: p,
                      label: p,
                    }))}
                  />
                ),
              },
              {
                title: '本端端口',
                dataIndex: 'sourcePort',
                width: 120,
                render: (val, rec) => (
                  <Input
                    size="small"
                    value={val}
                    onChange={(e) =>
                      updatePhysicalLink(rec.edgeId, rec.linkId, { sourcePort: e.target.value })
                    }
                  />
                ),
              },
              { title: '对端机房', dataIndex: 'targetRoom', width: 80 },
              { title: '对端机柜', dataIndex: 'targetRack', width: 75 },
              { title: '对端U位', dataIndex: 'targetUPos', width: 80 },
              { title: '对端设备', dataIndex: 'targetName', width: 220, ellipsis: true },
              {
                title: '对端端口',
                dataIndex: 'targetPort',
                width: 120,
                render: (val, rec) => (
                  <Input
                    size="small"
                    value={val}
                    onChange={(e) =>
                      updatePhysicalLink(rec.edgeId, rec.linkId, { targetPort: e.target.value })
                    }
                  />
                ),
              },
              {
                title: '长度(m)',
                dataIndex: 'cableLength',
                width: 75,
                render: (val, rec) => (
                  <Input
                    size="small"
                    value={val}
                    onChange={(e) =>
                      updatePhysicalLink(rec.edgeId, rec.linkId, { length: e.target.value })
                    }
                  />
                ),
              },
              {
                title: '类型',
                dataIndex: 'cableType',
                width: 90,
                render: (val, rec) => (
                  <Select
                    size="small"
                    className="w-full"
                    value={val}
                    onChange={(v) => updatePhysicalLink(rec.edgeId, rec.linkId, { cableType: v })}
                    options={currentProject.settings.cableTypes.map((c) => ({
                      value: c.name,
                      label: c.name,
                    }))}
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
