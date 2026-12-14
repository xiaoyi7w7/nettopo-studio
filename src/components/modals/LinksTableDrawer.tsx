import React, { useMemo, useState } from 'react';
import { Badge, Button, Drawer, Input, Select, Table, Tag } from 'antd';
import {
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  FileExcelOutlined,
  SearchOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';
import { validateTopology } from '../../core/validator';
import { exportWiringWorkbook } from '../../io/excelExport';

interface FlatLinkRow {
  key: string;
  index: number;
  edgeId: string;
  linkId: string;
  sourceDeviceName: string;
  sourceRack: string;
  sourcePort: string;
  portType: string;
  targetDeviceName: string;
  targetRack: string;
  targetPort: string;
  cableLength: number | string;
  cableType: string;
}

export const LinksTableDrawer: React.FC = () => {
  const open = useUIStore((s) => s.linksDrawerOpen);
  const setOpen = useUIStore((s) => s.setLinksDrawerOpen);
  const tab = useUIStore((s) => s.linksDrawerTab);
  const setTab = useUIStore((s) => s.setLinksDrawerTab);
  const openConnectModal = useUIStore((s) => s.openConnectModal);
  const focusIssue = useUIStore((s) => s.focusIssue);

  const currentProject = useProjectStore((s) => s.currentProject);
  const updatePhysicalLink = useProjectStore((s) => s.updatePhysicalLink);

  const [search, setSearch] = useState('');

  const { rows, issues } = useMemo(() => {
    if (!currentProject) return { rows: [], issues: [] };
    const devMap = new Map(currentProject.devices.map((d) => [d.id, d]));
    const flat: FlatLinkRow[] = [];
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
          sourceDeviceName: sDev?.name ?? '未知',
          sourceRack: sDev?.location.rack ?? '',
          sourcePort: lnk.sourcePort,
          portType: lnk.portType,
          targetDeviceName: tDev?.name ?? '未知',
          targetRack: tDev?.location.rack ?? '',
          targetPort: lnk.targetPort,
          cableLength: lnk.length,
          cableType: lnk.cableType,
        });
      }
    }
    return {
      rows: flat,
      issues: validateTopology(currentProject.devices, currentProject.edges),
    };
  }, [currentProject]);

  const filteredRows = useMemo(() => {
    if (!search.trim()) return rows;
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        r.sourceDeviceName.toLowerCase().includes(q) ||
        r.targetDeviceName.toLowerCase().includes(q) ||
        r.sourcePort.toLowerCase().includes(q) ||
        r.targetPort.toLowerCase().includes(q) ||
        r.sourceRack.toLowerCase().includes(q) ||
        r.targetRack.toLowerCase().includes(q)
    );
  }, [rows, search]);

  const errorCount = issues.filter((i) => i.severity === 'error').length;

  return (
    <Drawer
      title={
        <div className="flex items-center gap-4 text-sm">
          <button
            className={`border-0 bg-transparent cursor-pointer font-medium px-1 ${
              tab === 'links' ? 'text-blue-600' : 'text-slate-500'
            }`}
            onClick={() => setTab('links')}
          >
            实时连线总表 ({rows.length} 条)
          </button>
          <button
            className={`border-0 bg-transparent cursor-pointer font-medium px-1 flex items-center gap-1 ${
              tab === 'issues' ? 'text-blue-600' : 'text-slate-500'
            }`}
            onClick={() => setTab('issues')}
          >
            <span>校验检查</span>
            {errorCount > 0 ? (
              <Badge count={errorCount} size="small" />
            ) : (
              <Tag color="success" icon={<CheckCircleOutlined />} className="m-0 text-[10px]">
                {issues.length} 提醒
              </Tag>
            )}
          </button>
        </div>
      }
      placement="bottom"
      height={380}
      open={open}
      onClose={() => setOpen(false)}
      extra={
        <div className="flex items-center gap-2">
          {tab === 'links' && (
            <Input
              size="small"
              allowClear
              className="w-56"
              prefix={<SearchOutlined className="text-slate-400" />}
              placeholder="搜索设备/端口/机柜"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          )}
          {currentProject && (
            <Button
              size="small"
              type="primary"
              icon={<FileExcelOutlined />}
              onClick={() => exportWiringWorkbook(currentProject)}
            >
              导出 Excel 连线表
            </Button>
          )}
        </div>
      }
    >
      {tab === 'links' ? (
        <Table
          size="small"
          pagination={false}
          dataSource={filteredRows}
          scroll={{ y: 245, x: 1100 }}
          onRow={(record) => ({
            onDoubleClick: () => {
              const edgeObj = currentProject?.edges.find((e) => e.id === record.edgeId);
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
            { title: '本端机柜', dataIndex: 'sourceRack', width: 78 },
            { title: '本端设备', dataIndex: 'sourceDeviceName', width: 220, ellipsis: true },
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
                  options={(currentProject?.settings.portTypes ?? []).map((p) => ({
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
            { title: '对端机柜', dataIndex: 'targetRack', width: 78 },
            { title: '对端设备', dataIndex: 'targetDeviceName', width: 220, ellipsis: true },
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
              width: 78,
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
              title: '线缆类型',
              dataIndex: 'cableType',
              width: 95,
              render: (val, rec) => (
                <Select
                  size="small"
                  className="w-full"
                  value={val}
                  onChange={(v) => updatePhysicalLink(rec.edgeId, rec.linkId, { cableType: v })}
                  options={(currentProject?.settings.cableTypes ?? []).map((c) => ({
                    value: c.name,
                    label: c.name,
                  }))}
                />
              ),
            },
          ]}
        />
      ) : (
        <div className="space-y-1.5">
          {issues.length === 0 ? (
            <div className="text-xs text-green-600 py-8 text-center">
              所有设备物理位置与端口连接校验通过！
            </div>
          ) : (
            issues.map((iss) => (
              <div
                key={iss.id}
                onClick={() =>
                  focusIssue({
                    deviceId: iss.deviceId,
                    edgeId: iss.edgeId,
                    linkId: iss.linkId,
                  })
                }
                className="flex items-center justify-between px-3 py-2 rounded border border-slate-200 hover:bg-slate-50 cursor-pointer text-xs"
              >
                <div className="flex items-center gap-2">
                  {iss.severity === 'error' ? (
                    <ExclamationCircleOutlined className="text-red-500" />
                  ) : (
                    <WarningOutlined className="text-amber-500" />
                  )}
                  <span className="text-slate-700">{iss.message}</span>
                </div>
                <span className="text-blue-500 text-[11px] shrink-0 ml-2">定位 →</span>
              </div>
            ))
          )}
        </div>
      )}
    </Drawer>
  );
};
