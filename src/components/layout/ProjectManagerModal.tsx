import React, { useState } from 'react';
import { Button, Input, List, Modal, Popconfirm, Space, Tag } from 'antd';
import { DeleteOutlined, FolderOpenOutlined, PlusOutlined } from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';
import { useAuthStore } from '../../store/useAuthStore';

export const ProjectManagerModal: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const canEditOnline = !!user && (user.role === 'admin' || user.canEditOnline);
  const canViewOnline = !!user && (user.role === 'admin' || user.canViewOnline || user.canEditOnline);

  const open = useUIStore((s) => s.projectManagerOpen);
  const setOpen = useUIStore((s) => s.setProjectManagerOpen);
  const setSelection = useUIStore((s) => s.setSelection);

  const projects = useProjectStore((s) => s.projects);
  const onlineProjects = useProjectStore((s) => s.onlineProjects);
  const currentProject = useProjectStore((s) => s.currentProject);
  const createProject = useProjectStore((s) => s.createProject);
  const switchProject = useProjectStore((s) => s.switchProject);
  const deleteProject = useProjectStore((s) => s.deleteProject);

  const [newName, setNewName] = useState('');

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    await createProject(trimmed, undefined, canEditOnline ? 'online' : 'local');
    setNewName('');
    setSelection({ kind: 'none' });
    setOpen(false);
  };

  const mergedProjects = [
    ...(canViewOnline ? onlineProjects.map((p) => ({ ...p, storage: 'online' as const })) : []),
    ...projects.map((p) => ({ ...p, storage: 'local' as const })),
  ];

  return (
    <Modal
      title={canViewOnline ? '切换项目（在线共享 / 本地存储）' : '切换项目（本地存储）'}
      open={open}
      onCancel={() => setOpen(false)}
      footer={null}
      width={660}
    >
      <div className="space-y-4">
        <div className="flex gap-2">
          <Input
            placeholder={
              canEditOnline
                ? '输入新在线项目名称，例如：XX分中心核心网改造'
                : '输入新本地项目名称，例如：XX分中心核心网改造'
            }
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onPressEnter={handleCreate}
          />
          <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
            {canEditOnline ? '新建在线项目' : '新建本地项目'}
          </Button>
        </div>

        <List
          bordered
          size="small"
          className="max-h-96 overflow-y-auto"
          dataSource={mergedProjects}
          renderItem={(item) => {
            const isCurrent =
              item.id === currentProject?.id &&
              (item.storage ?? 'local') === (currentProject?.storage ?? 'local');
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
                        switchProject(item.id, item.storage);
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
                  ...(item.storage === 'local' || canEditOnline
                    ? [
                        <Popconfirm
                          key="del"
                          title="确认删除该项目？"
                          onConfirm={() => deleteProject(item.id, item.storage)}
                        >
                          <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                        </Popconfirm>,
                      ]
                    : []),
                ]}
              >
                <List.Item.Meta
                  title={
                    <Space>
                      <Tag color={item.storage === 'online' ? 'cyan' : 'default'} className="m-0">
                        {item.storage === 'online' ? '在线' : '本地'}
                      </Tag>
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
