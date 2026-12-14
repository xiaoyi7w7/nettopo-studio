import React, { useRef, useState } from 'react';
import { Button, Dropdown, Input, message, Space, Tag, Tooltip } from 'antd';
import {
  CloudOutlined,
  DatabaseOutlined,
  FileExcelOutlined,
  FolderOpenOutlined,
  HistoryOutlined,
  HomeOutlined,
  LaptopOutlined,
  LogoutOutlined,
  ReloadOutlined,
  SaveOutlined,
  SettingOutlined,
  TeamOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';
import { useAuthStore } from '../../store/useAuthStore';
import { exportFullDesignWorkbook, exportWiringWorkbook } from '../../io/excelExport';
import { exportProjectJson, parseProjectJsonFile } from '../../io/projectFile';
import { UserPermissionsModal } from '../modals/UserPermissionsModal';
import { AuditLogModal } from '../modals/AuditLogModal';

interface TopToolbarProps {
  onExitProject?: () => void;
  onLock?: () => void;
}

export const TopToolbar: React.FC<TopToolbarProps> = ({ onExitProject, onLock }) => {
  const user = useAuthStore((s) => s.user);
  const canEditOnline = !!user && (user.role === 'admin' || user.canEditOnline);
  const isAdmin = user?.role === 'admin';

  const currentProject = useProjectStore((s) => s.currentProject);
  const onlineSyncState = useProjectStore((s) => s.onlineSyncState);
  const refreshCurrentOnlineProject = useProjectStore((s) => s.refreshCurrentOnlineProject);
  const updateProjectMeta = useProjectStore((s) => s.updateProjectMeta);
  const importFullProject = useProjectStore((s) => s.importFullProject);

  const setProjectManagerOpen = useUIStore((s) => s.setProjectManagerOpen);
  const setSettingsOpen = useUIStore((s) => s.setSettingsOpen);
  const setModelLibraryOpen = useUIStore((s) => s.setModelLibraryOpen);
  const setImportExcelOpen = useUIStore((s) => s.setImportExcelOpen);

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [permOpen, setPermOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  if (!currentProject) return null;

  const handleExportWiring = async () => {
    try {
      await exportWiringWorkbook(currentProject);
      message.success('Excel 物理布线套件（5个Sheet）导出成功');
    } catch (err) {
      message.error(`导出失败: ${(err as Error).message}`);
    }
  };

  const handleExportFull = async () => {
    try {
      await exportFullDesignWorkbook(currentProject, { includePasswords: false });
      message.success('全套工程设计文件（11个Sheet，密码已脱敏）导出成功');
    } catch (err) {
      message.error(`导出失败: ${(err as Error).message}`);
    }
  };

  const totalLinks = currentProject.edges.reduce((acc, e) => acc + e.links.length, 0);
  const placedCount = currentProject.devices.filter((d) => d.canvas?.placed).length;

  return (
    <header className="h-12 px-4 bg-white/90 backdrop-blur-md border-b border-slate-200/80 flex items-center justify-between shrink-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] z-30">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-xs shadow-sm shadow-blue-500/30">
            NT
          </div>
          <span className="font-bold text-slate-800 text-sm tracking-tight hidden sm:inline">
            NetTopo Studio
          </span>
        </div>

        <span className="text-slate-200">|</span>

        {editingName ? (
          <Input
            size="small"
            className="w-64"
            autoFocus
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            onBlur={() => {
              if (nameInput.trim()) updateProjectMeta(nameInput.trim());
              setEditingName(false);
            }}
            onPressEnter={() => {
              if (nameInput.trim()) updateProjectMeta(nameInput.trim());
              setEditingName(false);
            }}
          />
        ) : (
          <Tooltip title="点击重命名项目">
            <button
              className="text-sm font-semibold text-slate-700 hover:text-blue-600 bg-transparent border-0 cursor-pointer px-2 py-1 rounded-lg hover:bg-slate-100 max-w-xs truncate transition-colors"
              onClick={() => {
                setNameInput(currentProject.name);
                setEditingName(true);
              }}
            >
              {currentProject.name}
            </button>
          </Tooltip>
        )}

        <div className="hidden xl:flex items-center gap-1.5 text-[11px] text-slate-500 bg-slate-100/80 px-2.5 py-1 rounded-full border border-slate-200/60">
          <span className="font-medium text-slate-700">{placedCount}</span> 台设备
          <span className="text-slate-300">·</span>
          <span className="font-medium text-blue-600">{totalLinks}</span> 条物理线
        </div>

        {currentProject.storage === 'online' ? (
          <Space size={4}>
            <Tag
              color={canEditOnline ? 'cyan' : 'warning'}
              icon={<CloudOutlined />}
              className="m-0 text-[11px]"
            >
              {canEditOnline ? (
                <>
                  在线共享
                  {onlineSyncState === 'saving'
                    ? ' · 保存中'
                    : onlineSyncState === 'saved'
                    ? ' · 已同步'
                    : onlineSyncState === 'error'
                    ? ' · 同步失败'
                    : ''}
                </>
              ) : (
                '在线只读（无编辑权限）'
              )}
            </Tag>
            <Tooltip title="从云服务器拉取最新修改">
              <Button
                size="small"
                type="text"
                icon={<ReloadOutlined />}
                onClick={async () => {
                  try {
                    await refreshCurrentOnlineProject();
                    message.success('已同步云端最新版本');
                  } catch (err) {
                    message.error((err as Error).message);
                  }
                }}
              />
            </Tooltip>
            <Tooltip title="查看本项目操作日志">
              <Button
                size="small"
                type="text"
                icon={<HistoryOutlined />}
                onClick={() => setLogOpen(true)}
              >
                日志
              </Button>
            </Tooltip>
          </Space>
        ) : (
          <Tag icon={<LaptopOutlined />} className="m-0 text-[11px]">
            本地项目
          </Tag>
        )}
      </div>

      <Space size={8}>
        {onExitProject && (
          <Button size="small" icon={<HomeOutlined />} onClick={onExitProject}>
            项目大厅
          </Button>
        )}

        <Button
          size="small"
          icon={<FolderOpenOutlined />}
          onClick={() => setProjectManagerOpen(true)}
        >
          切换项目
        </Button>

        <Dropdown
          menu={{
            items: [
              {
                key: 'import-excel',
                icon: <FileExcelOutlined />,
                label: '导入 Excel 设备清单',
                onClick: () => setImportExcelOpen(true),
              },
              { type: 'divider' },
              {
                key: 'import-json',
                icon: <UploadOutlined />,
                label: '导入工程文件 (.nettopo.json)',
                onClick: () => jsonInputRef.current?.click(),
              },
              {
                key: 'export-json',
                icon: <SaveOutlined />,
                label: '保存工程文件 (.nettopo.json)',
                onClick: () => exportProjectJson(currentProject),
              },
            ],
          }}
        >
          <Button size="small" icon={<UploadOutlined />}>
            工程备份/导入
          </Button>
        </Dropdown>

        <Button
          size="small"
          icon={<DatabaseOutlined />}
          onClick={() => setModelLibraryOpen(true)}
        >
          设备型号库
        </Button>

        <Button
          size="small"
          icon={<SettingOutlined />}
          onClick={() => setSettingsOpen(true)}
        >
          全局配置
        </Button>

        <Dropdown
          menu={{
            items: [
              {
                key: 'wiring',
                icon: <FileExcelOutlined />,
                label: '导出设备连线与布线套件 (5-Sheet)',
                onClick: handleExportWiring,
              },
              {
                key: 'full',
                icon: <FileExcelOutlined />,
                label: '导出完整工程设计文件 (11-Sheet)',
                onClick: handleExportFull,
              },
            ],
          }}
        >
          <Button size="small" type="primary" icon={<FileExcelOutlined />}>
            导出 Excel
          </Button>
        </Dropdown>

        {isAdmin && (
          <Tooltip title="用户权限管理">
            <Button size="small" icon={<TeamOutlined />} onClick={() => setPermOpen(true)}>
              权限
            </Button>
          </Tooltip>
        )}

        {onLock && (
          <Tooltip title={`当前账号：${user?.username ?? ''}（点击退出登录）`}>
            <Button size="small" icon={<LogoutOutlined />} onClick={onLock} />
          </Tooltip>
        )}
      </Space>

      <UserPermissionsModal open={permOpen} onClose={() => setPermOpen(false)} />
      <AuditLogModal
        open={logOpen}
        projectId={currentProject.id}
        projectName={currentProject.name}
        onClose={() => setLogOpen(false)}
      />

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
            message.success(`已导入工程「${proj.name}」`);
          } catch (err) {
            message.error((err as Error).message);
          } finally {
            e.target.value = '';
          }
        }}
      />
    </header>
  );
};
