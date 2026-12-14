import React, { useMemo, useRef, useState } from 'react';
import { Button, Empty, Input, message, Modal, Popconfirm, Radio, Space, Tag } from 'antd';
import {
  ArrowRightOutlined,
  CloudOutlined,
  CloudUploadOutlined,
  DatabaseOutlined,
  DeleteOutlined,
  LaptopOutlined,
  LockOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';
import { parseProjectJsonFile } from '../../io/projectFile';
import { Project } from '../../types';

interface ProjectLobbyProps {
  onLock: () => void;
}

export const ProjectLobby: React.FC<ProjectLobbyProps> = ({ onLock }) => {
  const projects = useProjectStore((s) => s.projects);
  const onlineProjects = useProjectStore((s) => s.onlineProjects);
  const fetchOnlineProjects = useProjectStore((s) => s.fetchOnlineProjects);
  const createProject = useProjectStore((s) => s.createProject);
  const switchProject = useProjectStore((s) => s.switchProject);
  const deleteProject = useProjectStore((s) => s.deleteProject);
  const syncLocalProjectsToOnline = useProjectStore((s) => s.syncLocalProjectsToOnline);
  const importFullProject = useProjectStore((s) => s.importFullProject);

  const setSelection = useUIStore((s) => s.setSelection);
  const setActiveStep = useUIStore((s) => s.setActiveStep);
  const setModelLibraryOpen = useUIStore((s) => s.setModelLibraryOpen);

  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newStorage, setNewStorage] = useState<'local' | 'online'>('online');
  const [syncingAll, setSyncingAll] = useState(false);
  const [refreshingOnline, setRefreshingOnline] = useState(false);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const filterList = (list: Project[]) => {
    if (!search.trim()) return list;
    const q = search.trim().toLowerCase();
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || (p.description ?? '').toLowerCase().includes(q)
    );
  };

  const filteredOnline = useMemo(() => filterList(onlineProjects), [onlineProjects, search]);
  const filteredLocal = useMemo(() => filterList(projects), [projects, search]);

  const handleEnterProject = async (id: string, storage: 'local' | 'online') => {
    try {
      await switchProject(id, storage);
      setSelection({ kind: 'none' });
      setActiveStep('topology');
    } catch (err) {
      message.error(`打开项目失败: ${(err as Error).message}`);
    }
  };

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      message.warning('请输入新项目名称');
      return;
    }
    try {
      await createProject(trimmed, newDesc.trim() || undefined, newStorage);
      setNewName('');
      setNewDesc('');
      setCreateOpen(false);
      setSelection({ kind: 'none' });
      setActiveStep('hardware');
    } catch (err) {
      message.error(`创建失败: ${(err as Error).message}`);
    }
  };

  const handleSyncAllLocal = async () => {
    if (projects.length === 0) {
      message.info('当前没有本地项目可同步');
      return;
    }
    setSyncingAll(true);
    try {
      const cnt = await syncLocalProjectsToOnline();
      message.success(`已成功将 ${cnt} 个本地项目同步到云服务器作为在线项目`);
    } catch (err) {
      message.error(`同步失败: ${(err as Error).message}`);
    } finally {
      setSyncingAll(false);
    }
  };

  const handleRefreshOnline = async () => {
    setRefreshingOnline(true);
    try {
      await fetchOnlineProjects();
      message.success('已刷新在线项目列表');
    } catch (err) {
      message.error(`刷新失败: ${(err as Error).message}`);
    } finally {
      setRefreshingOnline(false);
    }
  };

  const renderProjectCard = (proj: Project, storage: 'local' | 'online') => {
    const linkCount = proj.edges.reduce((acc, e) => acc + e.links.length, 0);
    return (
      <div
        key={`${storage}-${proj.id}`}
        className="bg-white rounded-xl border border-slate-200 hover:border-blue-400 hover:shadow-md transition-all p-4 flex flex-col justify-between gap-4"
      >
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-800 m-0 line-clamp-2 flex-1">
              {proj.name}
            </h3>
            <Popconfirm
              title={
                storage === 'online'
                  ? '确认删除该云端在线项目？（所有人将同步删除）'
                  : '确认删除该本地项目？'
              }
              onConfirm={() => deleteProject(proj.id, storage)}
            >
              <Button size="small" type="text" danger icon={<DeleteOutlined />} />
            </Popconfirm>
          </div>
          {proj.description && (
            <p className="text-xs text-slate-500 m-0 line-clamp-2">{proj.description}</p>
          )}
          <div className="flex items-center gap-1.5 flex-wrap pt-1">
            <Tag
              color={storage === 'online' ? 'cyan' : 'default'}
              icon={storage === 'online' ? <CloudOutlined /> : <LaptopOutlined />}
              className="m-0 text-[11px]"
            >
              {storage === 'online' ? '在线共享' : '本地'}
            </Tag>
            <Tag color="blue" className="m-0 text-[11px]">
              设备 {proj.devices.length} 台
            </Tag>
            <Tag color="green" className="m-0 text-[11px]">
              物理线 {linkCount} 条
            </Tag>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400 truncate">
            {new Date(proj.updatedAt).toLocaleString()}
          </span>
          <Space size={4}>
            {storage === 'local' && (
              <Button
                size="small"
                icon={<CloudUploadOutlined />}
                title="上传同步为在线项目"
                onClick={async () => {
                  try {
                    await syncLocalProjectsToOnline([proj.id]);
                    message.success(`已将「${proj.name}」同步为在线项目`);
                  } catch (err) {
                    message.error((err as Error).message);
                  }
                }}
              >
                同步云端
              </Button>
            )}
            <Button
              size="small"
              type="primary"
              icon={<ArrowRightOutlined />}
              onClick={() => handleEnterProject(proj.id, storage)}
            >
              进入项目
            </Button>
          </Space>
        </div>
      </div>
    );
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
            <div className="text-[11px] text-slate-400">
              请选择在线项目或本地项目，或新建项目后进入工作台
            </div>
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
      <main className="flex-1 overflow-y-auto p-6 max-w-6xl w-full mx-auto space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <Input
            allowClear
            className="w-80"
            prefix={<SearchOutlined className="text-slate-400" />}
            placeholder="搜索在线或本地项目名称..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Space>
            <Button
              icon={<ReloadOutlined />}
              loading={refreshingOnline}
              onClick={handleRefreshOnline}
            >
              刷新在线列表
            </Button>
            {projects.length > 0 && (
              <Button
                type="primary"
                ghost
                icon={<CloudUploadOutlined />}
                loading={syncingAll}
                onClick={handleSyncAllLocal}
              >
                将全部本地项目同步为在线项目 ({projects.length})
              </Button>
            )}
          </Space>
        </div>

        {/* 一、在线项目区 */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <CloudOutlined className="text-blue-600" />
            <span>在线项目 — 团队共享，所有人可编辑 ({filteredOnline.length})</span>
          </div>
          {filteredOnline.length === 0 ? (
            <div className="bg-white rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-400">
              暂无在线项目，可点击「新建项目」选择在线项目，或点击上方「将全部本地项目同步为在线项目」
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredOnline.map((proj) => renderProjectCard(proj, 'online'))}
            </div>
          )}
        </section>

        {/* 二、本地项目区 */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <LaptopOutlined className="text-slate-600" />
            <span>本地项目 — 仅当前浏览器保存 ({filteredLocal.length})</span>
          </div>
          {filteredLocal.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8">
              <Empty description="暂无本地项目" />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredLocal.map((proj) => renderProjectCard(proj, 'local'))}
            </div>
          )}
        </section>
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
            <div className="text-slate-500 mb-1">项目存储方式</div>
            <Radio.Group
              value={newStorage}
              onChange={(e) => setNewStorage(e.target.value)}
              className="w-full"
            >
              <Radio.Button value="online">
                <CloudOutlined className="mr-1" />
                在线项目（所有人可编辑）
              </Radio.Button>
              <Radio.Button value="local">
                <LaptopOutlined className="mr-1" />
                本地项目（仅当前浏览器）
              </Radio.Button>
            </Radio.Group>
          </div>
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
            await importFullProject(proj, 'local');
            message.success(`已导入并进入本地项目「${proj.name}」`);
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
