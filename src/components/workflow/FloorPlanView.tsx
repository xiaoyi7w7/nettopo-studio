import React, { useMemo, useState } from 'react';
import { Button, Empty, Input, InputNumber, Modal, Popconfirm, Space, Tag } from 'antd';
import { DeleteOutlined, HddOutlined, PlusOutlined } from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';
import { parseUPos } from '../../core/rackParser';

export const FloorPlanView: React.FC = () => {
  const currentProject = useProjectStore((s) => s.currentProject);
  const addFloorPlanRack = useProjectStore((s) => s.addFloorPlanRack);
  const deleteFloorPlanRack = useProjectStore((s) => s.deleteFloorPlanRack);
  const setActiveStep = useUIStore((s) => s.setActiveStep);

  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchForm, setBatchForm] = useState({
    room: '网络间',
    floor: '4F',
    rowLabel: 'A列',
    prefix: 'A-',
    start: 1,
    count: 5,
    totalU: 42,
  });

  // 合并平面图显式规划的机柜 + 设备清单中已出现的机柜
  const roomColumns = useMemo(() => {
    if (!currentProject) return [];
    const planned = currentProject.floorPlanRacks ?? [];
    const devMap = new Map<string, { count: number; usedU: number }>();

    for (const d of currentProject.devices) {
      if (d.isExternal || !d.location.rack?.trim()) continue;
      const room = d.location.room?.trim() || '网络间';
      const key = `${room}::${d.location.rack.trim()}`;
      const prev = devMap.get(key) ?? { count: 0, usedU: 0 };
      const parsed = parseUPos(d.location.uPos);
      devMap.set(key, {
        count: prev.count + 1,
        usedU: prev.usedU + (parsed?.heightU ?? 0),
      });
    }

    // 若尚未手工添加平面图机柜，自动从设备清单推导默认展示
    const allRacks = [...planned];
    const existingKeys = new Set(allRacks.map((r) => `${r.room}::${r.rackName}`));
    for (const d of currentProject.devices) {
      if (d.isExternal || !d.location.rack?.trim()) continue;
      const room = d.location.room?.trim() || '网络间';
      const rackName = d.location.rack.trim();
      const key = `${room}::${rackName}`;
      if (!existingKeys.has(key)) {
        existingKeys.add(key);
        const colPrefix = rackName.match(/^([A-Za-z]+)/)?.[1] || '默认';
        allRacks.push({
          id: `auto-${key}`,
          room,
          floor: d.location.floor || '4F',
          rowLabel: `${colPrefix}列`,
          rackName,
          order: allRacks.length + 1,
          totalU: currentProject.settings.rackHeights?.[key] ?? 42,
        });
      }
    }

    // 按 room -> rowLabel 分组
    const byRoom = new Map<string, Map<string, typeof allRacks>>();
    for (const r of allRacks) {
      if (!byRoom.has(r.room)) byRoom.set(r.room, new Map());
      const cols = byRoom.get(r.room)!;
      if (!cols.has(r.rowLabel)) cols.set(r.rowLabel, []);
      cols.get(r.rowLabel)!.push(r);
    }

    return Array.from(byRoom.entries()).map(([room, colsMap]) => ({
      room,
      columns: Array.from(colsMap.entries()).map(([rowLabel, racks]) => ({
        rowLabel,
        racks: racks.sort((a, b) =>
          a.rackName.localeCompare(b.rackName, 'zh-CN', { numeric: true })
        ),
      })),
      devStats: devMap,
    }));
  }, [currentProject]);

  if (!currentProject) return null;

  const handleBatchAdd = () => {
    for (let i = 0; i < batchForm.count; i++) {
      const numStr = String(batchForm.start + i).padStart(2, '0');
      addFloorPlanRack({
        room: batchForm.room.trim() || '网络间',
        floor: batchForm.floor.trim() || '4F',
        rowLabel: batchForm.rowLabel.trim() || 'A列',
        rackName: `${batchForm.prefix}${numStr}`,
        order: batchForm.start + i,
        totalU: batchForm.totalU || 42,
      });
    }
    setBatchModalOpen(false);
  };

  return (
    <div className="w-full h-full flex flex-col bg-slate-100 overflow-hidden">
      <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-sm text-slate-800">3、机房平面图</span>
          <span className="text-slate-400">
            规划机房与机柜列排布（如 A列 A-01~A-05），点击机柜可进入机柜上架图
          </span>
        </div>
        <Space>
          <Button
            size="small"
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setBatchModalOpen(true)}
          >
            批量添加机柜列
          </Button>
          <Button size="small" onClick={() => setActiveStep('rack')}>
            下一步：设备上架图 →
          </Button>
        </Space>
      </div>

      <div className="flex-1 overflow-auto p-5 space-y-5">
        {roomColumns.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-12">
            <Empty description="暂无机房机柜平面信息，点击右上角「批量添加机柜列」开始规划" />
          </div>
        ) : (
          roomColumns.map((rm) => (
            <div
              key={rm.room}
              className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div className="font-bold text-base text-slate-800 flex items-center gap-2">
                  <span className="w-2 h-5 rounded bg-blue-600 inline-block" />
                  <span>{rm.room}</span>
                </div>
                <Tag color="blue" className="m-0">
                  {rm.columns.reduce((s, c) => s + c.racks.length, 0)} 个机柜
                </Tag>
              </div>

              <div className="flex items-start gap-8 flex-wrap">
                {rm.columns.map((col) => (
                  <div
                    key={col.rowLabel}
                    className="bg-slate-50 border border-slate-200 rounded-xl p-3 min-w-[200px]"
                  >
                    <div className="text-xs font-bold text-slate-600 mb-2.5 text-center bg-slate-200/70 py-1 rounded">
                      {col.rowLabel}
                    </div>
                    <div className="space-y-2">
                      {col.racks.map((r) => {
                        const stat = rm.devStats.get(`${r.room}::${r.rackName}`);
                        const isManual = !r.id.startsWith('auto-');
                        return (
                          <div
                            key={r.id}
                            onClick={() => setActiveStep('rack')}
                            className="p-2.5 rounded-lg border border-slate-300 bg-white hover:border-blue-500 hover:bg-blue-50/40 cursor-pointer flex items-center justify-between gap-3 transition-all shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                          >
                            <div className="flex items-center gap-2">
                              <HddOutlined className="text-blue-600" />
                              <div>
                                <div className="text-xs font-bold text-slate-800">{r.rackName}</div>
                                <div className="text-[10px] text-slate-400">
                                  {r.floor} · {r.totalU}U
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {stat ? (
                                <Tag color="green" className="m-0 text-[10px]">
                                  {stat.count}台 / {stat.usedU}U
                                </Tag>
                              ) : (
                                <Tag className="m-0 text-[10px]">空柜</Tag>
                              )}
                              {isManual && (
                                <Popconfirm
                                  title="从平面图移除该机柜？"
                                  onConfirm={(e) => {
                                    e?.stopPropagation();
                                    deleteFloorPlanRack(r.id);
                                  }}
                                >
                                  <Button
                                    size="small"
                                    type="text"
                                    danger
                                    icon={<DeleteOutlined />}
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                </Popconfirm>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      <Modal
        title="批量添加机柜列"
        open={batchModalOpen}
        onCancel={() => setBatchModalOpen(false)}
        onOk={handleBatchAdd}
        okText="生成机柜"
      >
        <div className="space-y-3 text-xs pt-2">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-slate-500 mb-1">机房名称</div>
              <Input
                value={batchForm.room}
                onChange={(e) => setBatchForm({ ...batchForm, room: e.target.value })}
              />
            </div>
            <div>
              <div className="text-slate-500 mb-1">楼层</div>
              <Input
                value={batchForm.floor}
                onChange={(e) => setBatchForm({ ...batchForm, floor: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-slate-500 mb-1">列名称（如 A列 / B列）</div>
              <Input
                value={batchForm.rowLabel}
                onChange={(e) => setBatchForm({ ...batchForm, rowLabel: e.target.value })}
              />
            </div>
            <div>
              <div className="text-slate-500 mb-1">机柜编号前缀（如 A-）</div>
              <Input
                value={batchForm.prefix}
                onChange={(e) => setBatchForm({ ...batchForm, prefix: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <div className="text-slate-500 mb-1">起始序号</div>
              <InputNumber
                className="w-full"
                min={1}
                value={batchForm.start}
                onChange={(v) => setBatchForm({ ...batchForm, start: v || 1 })}
              />
            </div>
            <div>
              <div className="text-slate-500 mb-1">机柜数量</div>
              <InputNumber
                className="w-full"
                min={1}
                max={30}
                value={batchForm.count}
                onChange={(v) => setBatchForm({ ...batchForm, count: v || 1 })}
              />
            </div>
            <div>
              <div className="text-slate-500 mb-1">每柜总 U 数</div>
              <InputNumber
                className="w-full"
                min={6}
                max={60}
                value={batchForm.totalU}
                onChange={(v) => setBatchForm({ ...batchForm, totalU: v || 42 })}
              />
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};
