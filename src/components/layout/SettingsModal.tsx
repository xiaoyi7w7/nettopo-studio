import React, { useEffect, useState } from 'react';
import { Button, Checkbox, Input, InputNumber, message, Modal, Space, Tabs } from 'antd';
import { ArrowDownOutlined, ArrowUpOutlined } from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';
import { ProjectSettings } from '../../types';

export const SettingsModal: React.FC = () => {
  const open = useUIStore((s) => s.settingsOpen);
  const setOpen = useUIStore((s) => s.setSettingsOpen);
  const currentProject = useProjectStore((s) => s.currentProject);
  const updateSettings = useProjectStore((s) => s.updateSettings);

  const [draft, setDraft] = useState<ProjectSettings | null>(null);
  const [portTypesText, setPortTypesText] = useState('');
  const [saveAsDefault, setSaveAsDefault] = useState(true);

  useEffect(() => {
    if (open && currentProject) {
      const cloned = structuredClone(currentProject.settings);
      setDraft(cloned);
      setPortTypesText(cloned.portTypes.join('\n'));
    }
  }, [open, currentProject]);

  if (!draft) return null;

  const moveCol = (idx: number, dir: -1 | 1) => {
    const next = [...draft.exportColumns];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setDraft({ ...draft, exportColumns: next });
  };

  const handleSave = () => {
    const portTypes = portTypesText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    updateSettings(
      {
        ...draft,
        portTypes: portTypes.length > 0 ? portTypes : draft.portTypes,
      },
      saveAsDefault
    );
    message.success(
      saveAsDefault ? '项目配置已保存，并设为新建项目默认参数' : '项目配置已保存'
    );
    setOpen(false);
  };

  return (
    <Modal
      title="项目通用配置（导出列 / 字典 / 线长规则）"
      open={open}
      width={680}
      onCancel={() => setOpen(false)}
      onOk={handleSave}
      okText="保存配置"
      footer={(_, { OkBtn, CancelBtn }) => (
        <div className="flex items-center justify-between">
          <Checkbox
            checked={saveAsDefault}
            onChange={(e) => setSaveAsDefault(e.target.checked)}
            className="text-xs text-slate-600"
          >
            同时设为新建项目的默认参数
          </Checkbox>
          <Space>
            <CancelBtn />
            <OkBtn />
          </Space>
        </div>
      )}
    >
      <Tabs
        size="small"
        items={[
          {
            key: 'columns',
            label: 'Excel 导出列定制',
            children: (
              <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1 text-xs">
                <div className="text-slate-400 mb-2">
                  勾选需要导出的列，并可调整列顺序与表头名称：
                </div>
                {draft.exportColumns.map((col, idx) => (
                  <div
                    key={col.key}
                    className="flex items-center justify-between p-1.5 rounded border border-slate-200 bg-slate-50/50"
                  >
                    <Space>
                      <Checkbox
                        checked={col.enabled}
                        onChange={(e) => {
                          const next = [...draft.exportColumns];
                          next[idx] = { ...col, enabled: e.target.checked };
                          setDraft({ ...draft, exportColumns: next });
                        }}
                      />
                      <span className="text-slate-400 w-12">[{col.group}]</span>
                      <Input
                        size="small"
                        className="w-36"
                        value={col.title}
                        onChange={(e) => {
                          const next = [...draft.exportColumns];
                          next[idx] = { ...col, title: e.target.value };
                          setDraft({ ...draft, exportColumns: next });
                        }}
                      />
                    </Space>
                    <Space size={4}>
                      <Button
                        size="small"
                        type="text"
                        disabled={idx === 0}
                        icon={<ArrowUpOutlined />}
                        onClick={() => moveCol(idx, -1)}
                      />
                      <Button
                        size="small"
                        type="text"
                        disabled={idx === draft.exportColumns.length - 1}
                        icon={<ArrowDownOutlined />}
                        onClick={() => moveCol(idx, 1)}
                      />
                    </Space>
                  </div>
                ))}
              </div>
            ),
          },
          {
            key: 'dict',
            label: '下拉字典与标签格式',
            children: (
              <div className="space-y-3 text-xs">
                <div>
                  <div className="text-slate-600 font-medium mb-1">端口类型字典（每行一个）</div>
                  <Input.TextArea
                    rows={6}
                    value={portTypesText}
                    onChange={(e) => setPortTypesText(e.target.value)}
                  />
                </div>
                <div>
                  <div className="text-slate-600 font-medium mb-1">
                    线缆标签拼接模板（支持 {'{rack}'}, {'{uPos}'}, {'{shortName}'}, {'{name}'}, {'{port}'}）
                  </div>
                  <Input
                    value={draft.cableLabelFormat}
                    onChange={(e) => setDraft({ ...draft, cableLabelFormat: e.target.value })}
                  />
                </div>
              </div>
            ),
          },
          {
            key: 'length',
            label: '默认线长规则',
            children: (
              <div className="space-y-2.5 text-xs">
                <div className="text-slate-400">
                  新建连线或变更设备机柜位置时，自动按以下规则估算默认线缆长度（米）：
                </div>
                {draft.lengthRules.map((rule, idx) => (
                  <div
                    key={rule.id}
                    className="flex items-center justify-between p-2 rounded border border-slate-200"
                  >
                    <span className="text-slate-700">{rule.label}</span>
                    <Space>
                      <InputNumber
                        size="small"
                        min={1}
                        max={500}
                        value={rule.defaultLength}
                        onChange={(v) => {
                          const next = [...draft.lengthRules];
                          next[idx] = { ...rule, defaultLength: v || 3 };
                          setDraft({ ...draft, lengthRules: next });
                        }}
                      />
                      <span>米</span>
                    </Space>
                  </div>
                ))}
              </div>
            ),
          },
        ]}
      />
    </Modal>
  );
};
