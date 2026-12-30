import React, { useMemo, useState } from 'react';
import { Alert, Badge, Button, Empty, InputNumber, Select, Space, Tag, Tooltip } from 'antd';
import {
  ExclamationCircleOutlined,
  FileExcelOutlined,
  PlusOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';
import { buildRackGroups, RackDeviceItem } from '../../core/rackParser';
import { getDeviceCategoryMeta } from '../../core/defaults';
import { getDeviceSvgDataUri } from '../icons/deviceSvgs';
import { exportWiringWorkbook } from '../../io/excelExport';

const U_HEIGHT = 22; // 每个 U 槽位高度 (px)

export const RackLayoutView: React.FC = () => {
  const currentProject = useProjectStore((s) => s.currentProject);
  const setRackHeight = useProjectStore((s) => s.setRackHeight);
  const openAddNodeModal = useUIStore((s) => s.openAddNodeModal);

  const [selectedRoom, setSelectedRoom] = useState<string>('ALL');

  const { racks, unlocatedDevices, rooms } = useMemo(() => {
    if (!currentProject) return { racks: [], unlocatedDevices: [], rooms: [] };
    const { racks: allRacks, unlocatedDevices: unloc } = buildRackGroups(
      currentProject.devices,
      currentProject.settings.rackHeights
    );
    const roomSet = Array.from(new Set(allRacks.map((r) => r.room)));
    return { racks: allRacks, unlocatedDevices: unloc, rooms: roomSet };
  }, [currentProject]);

  const visibleRacks = useMemo(
    () => (selectedRoom === 'ALL' ? racks : racks.filter((r) => r.room === selectedRoom)),
    [racks, selectedRoom]
  );

  if (!currentProject) return null;

  const totalConflicts = racks.reduce((acc, r) => acc + r.conflictCount, 0);
  const placedInRacks = racks.reduce((acc, r) => acc + r.items.length, 0);

  return (
    <div className="w-full h-full flex flex-col bg-slate-100 overflow-hidden">
      {/* 顶部筛选与统计栏 */}
      <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between flex-wrap gap-2 shrink-0">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-sm text-slate-800">机柜设备落位图</span>
          <Select
            size="small"
            className="w-40"
            value={selectedRoom}
            onChange={setSelectedRoom}
            options={[
              { value: 'ALL', label: `全部机房 (${racks.length} 柜)` },
              ...rooms.map((rm) => ({ value: rm, label: rm })),
            ]}
          />
          <Tag color="blue" className="m-0">
            已上架 {placedInRacks} 台
          </Tag>
          {unlocatedDevices.length > 0 && (
            <Tag color="default" className="m-0">
              未填机柜/U位 {unlocatedDevices.length} 台
            </Tag>
          )}
          {totalConflicts > 0 && (
            <Tag color="error" icon={<ExclamationCircleOutlined />} className="m-0">
              发现 {totalConflicts} 处 U 位冲突或超限
            </Tag>
          )}
        </div>

        <Space size={8}>
          <Button
            size="small"
            icon={<PlusOutlined />}
            onClick={() => openAddNodeModal({ mode: 'create', defaultX: 260, defaultY: 180 })}
          >
            新增设备
          </Button>
          <Button
            size="small"
            type="primary"
            icon={<FileExcelOutlined />}
            onClick={() => exportWiringWorkbook(currentProject)}
          >
            导出含上架表的 Excel
          </Button>
        </Space>
      </div>

      {/* 主内容区 */}
      <div className="flex-1 overflow-auto p-4 flex flex-col gap-4">
        {unlocatedDevices.length > 0 && (
          <Alert
            type="info"
            showIcon
            message={
              <div className="flex items-center flex-wrap gap-2 text-xs">
                <span className="font-medium">以下设备尚未配置机柜或有效 U 位（点击可直接补充上架）：</span>
                {unlocatedDevices.map((d) => (
                  <Tag
                    key={d.id}
                    color="orange"
                    className="cursor-pointer m-0 hover:opacity-80"
                    onClick={() => openAddNodeModal({ mode: 'edit', editDeviceId: d.id })}
                  >
                    {d.name}
                  </Tag>
                ))}
              </div>
            }
          />
        )}

        {visibleRacks.length === 0 ? (
          <div className="flex-1 flex items-center justify-center bg-white rounded-xl border border-slate-200">
            <Empty
              description={
                <span className="text-xs text-slate-400">
                  暂无已配置机柜和 U 位的设备，请点击设备补充「机柜」与「U位」（如 22-22U）
                </span>
              }
            />
          </div>
        ) : (
          <div className="flex items-start gap-5 overflow-x-auto pb-4">
            {visibleRacks.map((rack) => {
              // 为每个 U 位建立映射，处理合并与冲突
              const itemsByTopU = new Map<number, RackDeviceItem[]>();
              for (const item of rack.items) {
                const topU = Math.min(item.parsed.endU, rack.totalU);
                const list = itemsByTopU.get(topU) ?? [];
                list.push(item);
                itemsByTopU.set(topU, list);
              }

              return (
                <div
                  key={rack.key}
                  className="w-80 shrink-0 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col"
                >
                  {/* 机柜头部 */}
                  <div className="px-3 py-2.5 bg-slate-800 text-white flex items-center justify-between">
                    <div>
                      <div className="text-sm font-bold flex items-center gap-1.5">
                        <span>{rack.rack}</span>
                        {rack.conflictCount > 0 && (
                          <Tooltip title="存在 U 位重叠或超出机柜总 U 数">
                            <Badge count={rack.conflictCount} size="small" />
                          </Tooltip>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-300">
                        {rack.room} {rack.floor ? `· ${rack.floor}` : ''} · 已用{' '}
                        {rack.items.reduce((s, i) => s + i.parsed.heightU, 0)}U
                      </div>
                    </div>

                    <Tooltip title="自定义机柜总 U 数">
                      <div className="flex items-center gap-1 text-xs">
                        <InputNumber
                          size="small"
                          min={6}
                          max={60}
                          value={rack.totalU}
                          className="w-16"
                          onChange={(v) => v && setRackHeight(rack.room, rack.rack, v)}
                        />
                        <span className="text-slate-300">U</span>
                      </div>
                    </Tooltip>
                  </div>

                  {/* 机架槽位主体 (从 totalU 到 1U) */}
                  <div className="p-2 bg-slate-900">
                    <div
                      className="relative bg-slate-950 border border-slate-700 rounded overflow-hidden"
                      style={{ height: rack.totalU * U_HEIGHT }}
                    >
                      {/* 背景 U 位网格标尺 */}
                      {Array.from({ length: rack.totalU }, (_, idx) => {
                        const uNum = rack.totalU - idx;
                        return (
                          <div
                            key={uNum}
                            style={{ height: U_HEIGHT }}
                            className="flex items-center border-b border-slate-800/80 text-[10px] font-mono text-slate-500 select-none"
                          >
                            <div className="w-7 text-center border-r border-slate-800 bg-slate-900/80 h-full flex items-center justify-center">
                              {uNum}
                            </div>
                            <div className="flex-1 h-full" />
                            <div className="w-7 text-center border-l border-slate-800 bg-slate-900/80 h-full flex items-center justify-center">
                              {uNum}
                            </div>
                          </div>
                        );
                      })}

                      {/* 已上架设备面板块（绝对定位精确跨越对应 U 位） */}
                      {rack.items.map((item) => {
                        const { device, parsed, hasConflict, outOfRange } = item;
                        const clampedEnd = Math.min(parsed.endU, rack.totalU);
                        const clampedStart = Math.max(parsed.startU, 1);
                        const topPx = (rack.totalU - clampedEnd) * U_HEIGHT + 1;
                        const heightPx = Math.max(
                          U_HEIGHT - 2,
                          (clampedEnd - clampedStart + 1) * U_HEIGHT - 2
                        );
                        const meta = getDeviceCategoryMeta(device.category);
                        const isErr = hasConflict || outOfRange;

                        return (
                          <Tooltip
                            key={device.id}
                            title={
                              <div className="text-xs space-y-0.5">
                                <div className="font-semibold">{device.name}</div>
                                <div>
                                  U位: {parsed.startU}-{parsed.endU}U ({parsed.heightU}U)
                                </div>
                                {device.asset?.model && <div>型号: {device.asset.model}</div>}
                                {device.asset?.serialNumber && (
                                  <div>SN: {device.asset.serialNumber}</div>
                                )}
                                {hasConflict && <div className="text-red-300">⚠ U位与其他设备冲突</div>}
                                {outOfRange && (
                                  <div className="text-red-300">⚠ 超出机柜最大 {rack.totalU}U</div>
                                )}
                                <div className="text-slate-300">点击修改设备与 U 位</div>
                              </div>
                            }
                          >
                            <div
                              onClick={() =>
                                openAddNodeModal({ mode: 'edit', editDeviceId: device.id })
                              }
                              style={{
                                top: topPx,
                                height: heightPx,
                                left: 29,
                                right: 29,
                                borderLeftColor: isErr ? '#ef4444' : meta.color,
                              }}
                              className={`absolute rounded px-2 flex items-center justify-between gap-1.5 cursor-pointer transition-all border-l-4 shadow-sm ${
                                isErr
                                  ? 'bg-red-950/90 border border-red-500 text-red-100 hover:bg-red-900'
                                  : 'bg-slate-800/95 border border-slate-600 text-slate-100 hover:bg-slate-700 hover:border-blue-400'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                <img
                                  src={getDeviceSvgDataUri(device.category)}
                                  alt=""
                                  className="w-4 h-3.5 shrink-0 rounded-[2px]"
                                />
                                <span className="text-[11px] font-medium truncate">
                                  {device.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {isErr && <WarningOutlined className="text-red-400 text-xs" />}
                                <span className="text-[10px] font-mono text-slate-400">
                                  {parsed.heightU > 1
                                    ? `${parsed.startU}-${parsed.endU}U`
                                    : `${parsed.startU}U`}
                                </span>
                              </div>
                            </div>
                          </Tooltip>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
