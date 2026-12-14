import React, { useState } from 'react';
import { Button, Input, List, Modal, Popconfirm, Space, Tag } from 'antd';
import { DeleteOutlined, FolderOpenOutlined, PlusOutlined } from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';

export const ProjectManagerModal: React.FC = () => {
  const open = useUIStore((s) => s.projectManagerOpen);
  const setOpen = useUIStore((s) => s.setProjectManagerOpen);
  const setSelection = useUIStore((s) => s.setSelection);

  const projects = useProjectStore((s) => s.projects);
  const currentProject = useProjectStore((s) => s.currentProject);
  const createProject = useProjectStore((s) => s.createProject);
  const switchProject = useProjectStore((s) => s.switchProject);
  const deleteProject = useProjectStore((s) => s.deleteProject);

  const [newName, setNewName] = useState('');

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    await createProject(trimmed);
    setNewName('');
    setSelection({ kind: 'none' });
    setOpen(false);
  };

  return (
    <Modal
      title="项目管理（本地 IndexedDB 离线存储）"
      open={open}
      onCancel={() => setOpen(false)}
      footer={null}
      width={620}
    >
      <div className="space-y-4">
        <div className="flex gap-2">
          <Input
            placeholder="输入新项目名称，例如：XX分中心核心网改造"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onPressEnter={handleCreate}
          />
          <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
            新建项目
          </Button>
        </div>

        <List
          bordered
          size="small"
          dataSource={projects}
          renderItem={(item) => {
            const isCurrent = item.id === currentProject?.id;
            const linkCount = item.edges.reduce((acc, e) => acc + e.links.length, 0);
            return (
              <List.Item
                actions={[
                  !isCurrent ? (
                    <Button
                      key="open"
                      size="small"
                      type="link"
                      icon={<FolderOpenOutlined />}
                      onClick={() => {
                        switchProject(item.id);
                        setSelection({ kind: 'none' });
                        setOpen(false);
                      }}
                    >
                      打开
                    </Button>
                  ) : (
                    <Tag key="cur" color="blue">
                      当前项目
                    </Tag>
                  ),
                  <Popconfirm
                    key="del"
                    title="确认删除该项目？"
                    onConfirm={() => deleteProject(item.id)}
                  >
                    <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                  </Popconfirm>,
                ]}
              >
                <List.Item.Meta
                  title={
                    <Space>
                      <span className="font-medium text-sm">{item.name}</span>
                    </Space>
                  }
                  description={
                    <span className="text-xs text-slate-400">
                      设备 {item.devices.length} 台 · 物理连线 {linkCount} 条 · 更新于{' '}
                      {new Date(item.updatedAt).toLocaleString()}
                    </span>
                  }
                />
              </List.Item>
            );
          }}
        />
      </div>
    </Modal>
  );
};
