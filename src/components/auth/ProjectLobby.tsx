import React, { useMemo, useRef, useState } from 'react';
import { Button, Empty, Input, message, Modal, Popconfirm, Space, Tag } from 'antd';
import {
  ArrowRightOutlined,
  DatabaseOutlined,
  DeleteOutlined,
  FolderOpenOutlined,
  LockOutlined,
  PlusOutlined,
  SearchOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';
import { parseProjectJsonFile } from '../../io/projectFile';

interface ProjectLobbyProps {
  onLock: () => void;
}

export const ProjectLobby: React.FC<ProjectLobbyProps> = ({ onLock }) => {
  const projects = useProjectStore((s) => s.projects);
  const createProject = useProjectStore((s) => s.createProject);
  const switchProject = useProjectStore((s) => s.switchProject);
  const deleteProject = useProjectStore((s) => s.deleteProject);
  const importFullProject = useProjectStore((s) => s.importFullProject);

  const setSelection = useUIStore((s) => s.setSelection);
  const setActiveStep = useUIStore((s) => s.setActiveStep);
  const setModelLibraryOpen = useUIStore((s) => s.setModelLibraryOpen);

  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    if (!search.trim()) return projects;
    const q = search.trim().toLowerCase();
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || (p.description ?? '').toLowerCase().includes(q)
    );
  }, [projects, search]);

  const handleEnterProject = async (id: string) => {
    await switchProject(id);
    setSelection({ kind: 'none' });
    setActiveStep('topology');
  };

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      message.warning('请输入新项目名称');
      return;
    }
    await createProject(trimmed, newDesc.trim() || undefined);
    setNewName('');
    setNewDesc('');
    setCreateOpen(false);
    setSelection({ kind: 'none' });
    setActiveStep('hardware'); // 新建项目默认从第 1 步硬件清单或可随时切换开始
  };

  return (
    <div className="w-screen h-screen flex flex-col bg-slate-100 overflow-hidden">
      {/* 顶部栏 */}
      <header className="h-14 px-6 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-sm shadow-sm">
            NT
          </div>
          <div>
            <div className="font-bold text-slate-800 text-base leading-tight">NetTopo Studio</div>
            <div className="text-[11px] text-slate-400">请选择已有项目或新建项目后进入工作台</div>
          </div>
        </div>

        <Space>
          <Button icon={<DatabaseOutlined />} onClick={() => setModelLibraryOpen(true)}>
            设备型号库
          </Button>
          <Button icon={<UploadOutlined />} onClick={() => jsonInputRef.current?.click()}>
            导入工程 (.nettopo.json)
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
            新建项目
          </Button>
          <Button icon={<LockOutlined />} onClick={onLock}>
            退出锁定
          </Button>
        </Space>
      </header>

      {/* 项目选择列表主体 */}
      <main className="flex-1 overflow-y-auto p-6 max-w-6xl w-full mx-auto space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            <FolderOpenOutlined className="text-blue-600" />
            <span>本地已有项目 ({projects.length})</span>
          </div>
          <Input
            allowClear
            className="w-72"
            prefix={<SearchOutlined className="text-slate-400" />}
            placeholder="搜索项目名称..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {filtered.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-14">
            <Empty description="暂无匹配项目，请点击右上角「新建项目」开始" />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((proj) => {
              const linkCount = proj.edges.reduce((acc, e) => acc + e.links.length, 0);
              return (
                <div
                  key={proj.id}
                  className="bg-white rounded-xl border border-slate-200 hover:border-blue-400 hover:shadow-md transition-all p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-800 m-0 line-clamp-2">
                        {proj.name}
                      </h3>
                      <Popconfirm
                        title="确认删除该项目及其所有拓扑数据？"
                        onConfirm={() => deleteProject(proj.id)}
                      >
                        <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                      </Popconfirm>
                    </div>
                    {proj.description && (
                      <p className="text-xs text-slate-500 m-0 line-clamp-2">
                        {proj.description}
                      </p>
                    )}
                    <div className="flex items-center gap-1.5 flex-wrap pt-1">
                      <Tag color="blue" className="m-0 text-[11px]">
                        设备 {proj.devices.length} 台
                      </Tag>
                      <Tag color="green" className="m-0 text-[11px]">
                        物理线 {linkCount} 条
                      </Tag>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">
                      {new Date(proj.updatedAt).toLocaleString()}
                    </span>
                    <Button
                      size="small"
                      type="primary"
                      icon={<ArrowRightOutlined />}
                      onClick={() => handleEnterProject(proj.id)}
                    >
                      进入项目
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* 新建项目弹窗 */}
      <Modal
        title="新建网络工程项目"
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={handleCreate}
        okText="创建并进入"
      >
        <div className="space-y-3 text-xs pt-2">
          <div>
            <div className="text-slate-500 mb-1">* 项目名称</div>
            <Input
              autoFocus
              placeholder="例如：XX银行生产中心DMZ区改造项目"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onPressEnter={handleCreate}
            />
          </div>
          <div>
            <div className="text-slate-500 mb-1">项目描述（选填）</div>
            <Input.TextArea
              rows={2}
              placeholder="简要记录项目范围或建设背景..."
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
            />
          </div>
        </div>
      </Modal>

      <input
        ref={jsonInputRef}
        type="file"
        accept=".json,.nettopo.json"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            const proj = await parseProjectJsonFile(f);
            await importFullProject(proj);
            message.success(`已导入并进入「${proj.name}」`);
          } catch (err) {
            message.error((err as Error).message);
          } finally {
            e.target.value = '';
          }
        }}
      />
    </div>
  );
};
