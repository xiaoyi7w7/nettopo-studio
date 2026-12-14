import React, { useEffect, useState } from 'react';
import {
  AutoComplete,
  Button,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Tag,
} from 'antd';
import { DeleteOutlined, PlusOutlined, SwapOutlined } from '@ant-design/icons';
import { useProjectStore, uid } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';
import { PhysicalLink } from '../../types';
import {
  getDevicePorts,
  getOccupiedPortsMap,
  incrementPortName,
} from '../../core/portGenerator';
import { estimateCableLength } from '../../core/lengthEstimator';

export const ConnectEdgeModal: React.FC = () => {
  const modalState = useUIStore((s) => s.connectModal);
  const closeModal = useUIStore((s) => s.closeConnectModal);
  const setSelection = useUIStore((s) => s.setSelection);

  const currentProject = useProjectStore((s) => s.currentProject);
  const createEdgeWithLinks = useProjectStore((s) => s.createEdgeWithLinks);
  const replaceEdgeLinks = useProjectStore((s) => s.replaceEdgeLinks);

  const [srcId, setSrcId] = useState('');
  const [tgtId, setTgtId] = useState('');
  const [edgeLabel, setEdgeLabel] = useState('');
  const [draftLinks, setDraftLinks] = useState<PhysicalLink[]>([]);

  useEffect(() => {
    if (!modalState.open || !currentProject) return;
    setSrcId(modalState.sourceDeviceId);
    setTgtId(modalState.targetDeviceId);

    if (modalState.mode === 'edit' && modalState.edgeId) {
      const existing = currentProject.edges.find((e) => e.id === modalState.edgeId);
      if (existing) {
        setEdgeLabel(existing.label ?? '');
        setDraftLinks(structuredClone(existing.links));
        return;
      }
    }

    // 新建模式：自动挑选双方第一个空闲端口！
    const sDev = currentProject.devices.find((d) => d.id === modalState.sourceDeviceId);
    const tDev = currentProject.devices.find((d) => d.id === modalState.targetDeviceId);
    const sPorts = getDevicePorts(sDev, currentProject.settings.portTemplates);
    const tPorts = getDevicePorts(tDev, currentProject.settings.portTemplates);
    const sOcc = getOccupiedPortsMap(modalState.sourceDeviceId, currentProject.edges);
    const tOcc = getOccupiedPortsMap(modalState.targetDeviceId, currentProject.edges);

    const firstFreeSrc = sPorts.find((p) => !sOcc.has(p.name));
    const firstFreeTgt = tPorts.find((p) => !tOcc.has(p.name));
    const pt = firstFreeSrc?.portType || firstFreeTgt?.portType || '10G多模';
    const ct = pt.includes('电') ? '网线' : '光纤';
    const estLen = estimateCableLength(sDev, tDev, currentProject.settings.lengthRules);

    setEdgeLabel('');
    setDraftLinks([
      {
        id: uid('lnk'),
        sourcePort: firstFreeSrc?.name ?? '',
        targetPort: firstFreeTgt?.name ?? '',
        portType: pt,
        cableType: ct,
        length: estLen,
      },
    ]);
  }, [modalState, currentProject]);

  if (!currentProject) return null;

  const srcDev = currentProject.devices.find((d) => d.id === srcId);
  const tgtDev = currentProject.devices.find((d) => d.id === tgtId);
  const devNameMap = new Map(currentProject.devices.map((d) => [d.id, d.name]));

  const buildPortOptions = (devId: string, currentLinkId: string) => {
    const dev = currentProject.devices.find((d) => d.id === devId);
    const ports = getDevicePorts(dev, currentProject.settings.portTemplates);
    const occ = getOccupiedPortsMap(devId, currentProject.edges, currentLinkId);
    // 也过滤掉当前草稿箱里已被其它行选中的端口
    const draftUsed = new Set(
      draftLinks
        .filter((l) => l.id !== currentLinkId)
        .map((l) => (devId === srcId ? l.sourcePort : l.targetPort))
        .filter(Boolean)
    );

    return ports.map((p) => {
      const used = occ.get(p.name);
      const usedInDraft = draftUsed.has(p.name);
      return {
        value: p.name,
        label: (
          <div className="flex justify-between items-center text-xs gap-2">
            <span className={used || usedInDraft ? 'text-slate-400 line-through' : 'font-medium'}>
              {p.name}
            </span>
            <span className="text-[10px] text-slate-400">
              {used
                ? `已连: ${devNameMap.get(used.peerDeviceId)?.slice(0, 12) ?? ''}`
                : usedInDraft
                ? '草稿已选'
                : p.portType}
            </span>
          </div>
        ),
      };
    });
  };

  const handleAddPair = () => {
    const last = draftLinks[draftLinks.length - 1];
    const sDev = currentProject.devices.find((d) => d.id === srcId);
    const tDev = currentProject.devices.find((d) => d.id === tgtId);
    const estLen = estimateCableLength(sDev, tDev, currentProject.settings.lengthRules);

    setDraftLinks([
      ...draftLinks,
      {
        id: uid('lnk'),
        sourcePort: last?.sourcePort ? incrementPortName(last.sourcePort, 1) : '',
        targetPort: last?.targetPort ? incrementPortName(last.targetPort, 1) : '',
        portType: last?.portType || '10G多模',
        cableType: last?.cableType || '光纤',
        length: last?.length ?? estLen,
        aggGroup: last?.aggGroup,
      },
    ]);
  };

  const handleSwap = () => {
    setSrcId(tgtId);
    setTgtId(srcId);
    setDraftLinks(
      draftLinks.map((l) => ({
        ...l,
        sourcePort: l.targetPort,
        targetPort: l.sourcePort,
      }))
    );
  };

  const handleSave = () => {
    if (modalState.mode === 'edit' && modalState.edgeId) {
      replaceEdgeLinks(modalState.edgeId, draftLinks, edgeLabel);
      setSelection({ kind: 'edge', id: modalState.edgeId });
    } else if (draftLinks.length > 0) {
      const created = createEdgeWithLinks(
        srcId,
        tgtId,
        draftLinks,
        edgeLabel || undefined
      );
      setSelection({ kind: 'edge', id: created.id });
    }
    closeModal();
  };

  return (
    <Modal
      title={
        <div className="flex items-center gap-2">
          <span>🔌 设备接口互联 (Connect Interfaces)</span>
        </div>
      }
      open={modalState.open}
      width={760}
      onCancel={closeModal}
      onOk={handleSave}
      okText="保存连线"
    >
      <div className="space-y-3 text-xs pt-1">
        {/* 本端 <-> 对端 头部 */}
        <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg p-2.5">
          <div className="flex-1 min-w-0">
            <Tag color="blue" className="mb-1">本端设备</Tag>
            <div className="font-semibold text-sm text-slate-800 truncate">{srcDev?.name}</div>
            <div className="text-[11px] text-slate-400">
              {srcDev?.location.room} · {srcDev?.location.rack || '-'} · {srcDev?.location.uPos || '-'}
            </div>
          </div>

          <Button
            size="small"
            icon={<SwapOutlined />}
            onClick={handleSwap}
            title="互换本端与对端"
            className="mx-3"
          >
            互换
          </Button>

          <div className="flex-1 min-w-0 text-right">
            <Tag color="green" className="mb-1">对端设备</Tag>
            <div className="font-semibold text-sm text-slate-800 truncate">{tgtDev?.name}</div>
            <div className="text-[11px] text-slate-400">
              {tgtDev?.location.room} · {tgtDev?.location.rack || '-'} · {tgtDev?.location.uPos || '-'}
            </div>
          </div>
        </div>

        {/* 接口对连列表 */}
        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {draftLinks.map((lnk, idx) => (
            <div
              key={lnk.id}
              className="grid grid-cols-12 gap-1.5 items-center p-2 rounded-lg border border-slate-200 bg-white"
            >
              <div className="col-span-2">
                <div className="text-[10px] text-slate-400 mb-0.5">本端 #{idx + 1}</div>
                <AutoComplete
                  size="small"
                  className="w-full"
                  placeholder="端口"
                  value={lnk.sourcePort}
                  options={buildPortOptions(srcId, lnk.id)}
                  onChange={(v) =>
                    setDraftLinks(
                      draftLinks.map((item) =>
                        item.id === lnk.id ? { ...item, sourcePort: v } : item
                      )
                    )
                  }
                />
              </div>

              <div className="col-span-2">
                <div className="text-[10px] text-slate-400 mb-0.5">对端端口</div>
                <AutoComplete
                  size="small"
                  className="w-full"
                  placeholder="端口"
                  value={lnk.targetPort}
                  options={buildPortOptions(tgtId, lnk.id)}
                  onChange={(v) =>
                    setDraftLinks(
                      draftLinks.map((item) =>
                        item.id === lnk.id ? { ...item, targetPort: v } : item
                      )
                    )
                  }
                />
              </div>

              <div className="col-span-2">
                <div className="text-[10px] text-slate-400 mb-0.5">端口类型</div>
                <Select
                  size="small"
                  className="w-full"
                  value={lnk.portType}
                  onChange={(v) =>
                    setDraftLinks(
                      draftLinks.map((item) =>
                        item.id === lnk.id ? { ...item, portType: v } : item
                      )
                    )
                  }
                  options={currentProject.settings.portTypes.map((p) => ({
                    value: p,
                    label: p,
                  }))}
                />
              </div>

              <div className="col-span-2">
                <div className="text-[10px] text-slate-400 mb-0.5">线缆类型</div>
                <Select
                  size="small"
                  className="w-full"
                  value={lnk.cableType}
                  onChange={(v) =>
                    setDraftLinks(
                      draftLinks.map((item) =>
                        item.id === lnk.id ? { ...item, cableType: v } : item
                      )
                    )
                  }
                  options={currentProject.settings.cableTypes.map((c) => ({
                    value: c.name,
                    label: c.name,
                  }))}
                />
              </div>

              <div className="col-span-2">
                <div className="text-[10px] text-slate-400 mb-0.5">聚合组(选填)</div>
                <Input
                  size="small"
                  placeholder="如 Trunk1"
                  value={lnk.aggGroup ?? ''}
                  onChange={(e) =>
                    setDraftLinks(
                      draftLinks.map((item) =>
                        item.id === lnk.id ? { ...item, aggGroup: e.target.value } : item
                      )
                    )
                  }
                />
              </div>

              <div className="col-span-1">
                <div className="text-[10px] text-slate-400 mb-0.5">米</div>
                <InputNumber
                  size="small"
                  className="w-full"
                  min={0.5}
                  max={500}
                  value={Number(lnk.length) || 0}
                  onChange={(v) =>
                    setDraftLinks(
                      draftLinks.map((item) =>
                        item.id === lnk.id ? { ...item, length: v ?? 3 } : item
                      )
                    )
                  }
                />
              </div>

              <div className="col-span-1 flex justify-end pt-3">
                <Button
                  size="small"
                  type="text"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() => setDraftLinks(draftLinks.filter((i) => i.id !== lnk.id))}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between pt-1 flex-wrap gap-2">
          <Space>
            <Button size="small" type="dashed" icon={<PlusOutlined />} onClick={handleAddPair}>
              + 再连一对接口（自动递增）
            </Button>
          </Space>
          <Input
            size="small"
            className="w-52"
            placeholder="可选：备注标签"
            value={edgeLabel}
            onChange={(e) => setEdgeLabel(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  );
};
