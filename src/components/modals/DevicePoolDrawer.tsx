import React, { useState } from 'react';
import { Button, Drawer, Empty, Input, Space, Tooltip } from 'antd';
import { PlusOutlined, SearchOutlined, UploadOutlined } from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';

export const DevicePoolDrawer: React.FC = () => {
  const open = useUIStore((s) => s.poolDrawerOpen);
  const setOpen = useUIStore((s) => s.setPoolDrawerOpen);
  const setImportExcelOpen = useUIStore((s) => s.setImportExcelOpen);
  const setSelection = useUIStore((s) => s.setSelection);

  const currentProject = useProjectStore((s) => s.currentProject);
  const updateDevicePosition = useProjectStore((s) => s.updateDevicePosition);

  const [search, setSearch] = useState('');

  const unplaced = (currentProject?.devices ?? []).filter(
    (d) =>
      !d.canvas?.placed &&
      (!search.trim() ||
        d.name.toLowerCase().includes(search.trim().toLowerCase()) ||
        d.location.rack.toLowerCase().includes(search.trim().toLowerCase()))
  );

  return (
    <Drawer
      title="待摆放设备池"
      placement="left"
      width={320}
      mask={false}
      open={open}
      onClose={() => setOpen(false)}
      extra={
        <Button
          size="small"
          type="primary"
          icon={<UploadOutlined />}
          onClick={() => setImportExcelOpen(true)}
        >
          导入清单
        </Button>
      }
    >
      <div className="space-y-3">
        <Input
          size="small"
          allowClear
          prefix={<SearchOutlined className="text-slate-400" />}
          placeholder="搜索设备名或机柜..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {unplaced.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <span className="text-xs text-slate-400">
                暂无待摆放设备，可点击右上角「导入清单」从 Excel 导入
              </span>
            }
          />
        ) : (
          <div className="space-y-2">
            {unplaced.map((dev) => (
              <div
                key={dev.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(
                    'application/nettopo-drag',
                    JSON.stringify({ type: 'pool-device', deviceId: dev.id })
                  );
                }}
                className="p-2.5 rounded-lg border border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/40 cursor-grab flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-800 truncate" title={dev.name}>
                    {dev.name}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {dev.location.room} · {dev.location.rack || '-'} · {dev.location.uPos || '-'}
                  </div>
                </div>
                <Space size={4}>
                  <Tooltip title="放到画布">
                    <Button
                      size="small"
                      type="text"
                      icon={<PlusOutlined />}
                      onClick={() => {
                        updateDevicePosition(dev.id, 260, 180, true);
                        setSelection({ kind: 'device', id: dev.id });
                      }}
                    />
                  </Tooltip>
                </Space>
              </div>
            ))}
          </div>
        )}
      </div>
    </Drawer>
  );
};
