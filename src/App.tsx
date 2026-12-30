import React, { useEffect, useRef } from 'react';
import { ConfigProvider, message, Spin } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { useProjectStore } from './store/useProjectStore';
import { useUIStore } from './store/useUIStore';
import { useAuthStore } from './store/useAuthStore';
import { TopToolbar } from './components/layout/TopToolbar';
import { LoginGate } from './components/auth/LoginGate';
import { ProjectLobby } from './components/auth/ProjectLobby';
import { WorkflowBar } from './components/layout/WorkflowBar';
import { FloatingLeftBar } from './components/layout/FloatingLeftBar';
import { CanvasHandle, TopologyCanvas } from './components/canvas/TopologyCanvas';
import { RackLayoutView } from './components/rack/RackLayoutView';
import { HardwareListView } from './components/workflow/HardwareListView';
import { DeviceListView } from './components/workflow/DeviceListView';
import { FloorPlanView } from './components/workflow/FloorPlanView';
import { VlanPlanView } from './components/workflow/VlanPlanView';
import { IpPlanView } from './components/workflow/IpPlanView';
import { LinksTableView } from './components/workflow/LinksTableView';
import { LoginInfoView } from './components/workflow/LoginInfoView';
import { DeliverablesView } from './components/workflow/DeliverablesView';
import { ProjectManagerModal } from './components/layout/ProjectManagerModal';
import { SettingsModal } from './components/layout/SettingsModal';
import { ImportExcelModal } from './components/layout/ImportExcelModal';
import { AddNodeModal } from './components/modals/AddNodeModal';
import { ConnectEdgeModal } from './components/modals/ConnectEdgeModal';
import { DeviceModelLibraryModal } from './components/modals/DeviceModelLibraryModal';
import { DevicePoolDrawer } from './components/modals/DevicePoolDrawer';
import { LinksTableDrawer } from './components/modals/LinksTableDrawer';

export const App: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const checking = useAuthStore((s) => s.checking);
  const checkSession = useAuthStore((s) => s.checkSession);
  const logout = useAuthStore((s) => s.logout);

  const initStore = useProjectStore((s) => s.initStore);
  const currentProject = useProjectStore((s) => s.currentProject);
  const exitProject = useProjectStore((s) => s.exitProject);
  const loading = useProjectStore((s) => s.loading);
  const deleteDevicePermanently = useProjectStore((s) => s.deleteDevicePermanently);
  const deleteEdge = useProjectStore((s) => s.deleteEdge);
  const deleteZone = useProjectStore((s) => s.deleteZone);
  const deleteAnnotation = useProjectStore((s) => s.deleteAnnotation);
  const activeStep = useUIStore((s) => s.activeStep);
  const setConnectMode = useUIStore((s) => s.setConnectMode);
  const setAnnotationTool = useUIStore((s) => s.setAnnotationTool);
  const setSelection = useUIStore((s) => s.setSelection);
  const canvasRef = useRef<CanvasHandle | null>(null);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  useEffect(() => {
    if (user) {
      initStore();
    }
  }, [user, initStore]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConnectMode(false);
        setAnnotationTool(null);
        return;
      }

      if (e.key === 'Delete') {
        const active = document.activeElement as HTMLElement | null;
        const tag = active?.tagName?.toUpperCase();
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          active?.isContentEditable
        ) {
          return;
        }

        const ui = useUIStore.getState();
        if (
          ui.activeStep !== 'topology' ||
          ui.addNodeModal.open ||
          ui.connectModal.open ||
          ui.projectManagerOpen ||
          ui.settingsOpen ||
          ui.importExcelOpen
        ) {
          return;
        }

        if (ui.selection.kind === 'device') {
          deleteDevicePermanently(ui.selection.id);
          setSelection({ kind: 'none' });
          message.success('已删除选中设备');
        } else if (ui.selection.kind === 'edge') {
          deleteEdge(ui.selection.id);
          setSelection({ kind: 'none' });
          message.success('已删除选中连线');
        } else if (ui.selection.kind === 'zone') {
          deleteZone(ui.selection.id);
          setSelection({ kind: 'none' });
          message.success('已删除选中区域框');
        } else if (ui.selection.kind === 'annotation') {
          deleteAnnotation(ui.selection.id);
          setSelection({ kind: 'none' });
          message.success('已删除选中标注');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setConnectMode, setAnnotationTool, deleteDevicePermanently, deleteEdge, deleteZone, deleteAnnotation, setSelection]);

  const renderStepView = () => {
    switch (activeStep) {
      case 'hardware':
        return <HardwareListView />;
      case 'devices':
        return <DeviceListView />;
      case 'floorplan':
        return <FloorPlanView />;
      case 'rack':
        return <RackLayoutView />;
      case 'topology':
        return (
          <>
            <TopologyCanvas canvasRef={canvasRef} />
            <FloatingLeftBar canvasRef={canvasRef} />
          </>
        );
      case 'vlan':
        return <VlanPlanView />;
      case 'ip':
        return <IpPlanView />;
      case 'links':
        return <LinksTableView />;
      case 'login':
        return <LoginInfoView />;
      case 'deliverables':
        return <DeliverablesView />;
      default:
        return null;
    }
  };

  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: '#1677ff',
          borderRadius: 6,
        },
      }}
    >
      {checking ? (
        <div className="w-screen h-screen flex items-center justify-center bg-slate-50">
          <Spin size="large" tip="正在验证登录状态..." />
        </div>
      ) : !user ? (
        <LoginGate />
      ) : loading ? (
        <div className="w-screen h-screen flex items-center justify-center bg-slate-50">
          <Spin size="large" tip="正在加载工程项目..." />
        </div>
      ) : !currentProject ? (
        <>
          <ProjectLobby
            onLogout={() => {
              logout();
              exitProject();
            }}
          />
          <DeviceModelLibraryModal />
        </>
      ) : (
        <div className="w-screen h-screen flex flex-col overflow-hidden bg-white">
          <TopToolbar
            onExitProject={exitProject}
            onLock={() => {
              logout();
              exitProject();
            }}
          />
          <WorkflowBar />
          <div className="relative flex-1 overflow-hidden">{renderStepView()}</div>

          <AddNodeModal />
          <ConnectEdgeModal />
          <DeviceModelLibraryModal />
          <DevicePoolDrawer />
          <LinksTableDrawer />
          <ProjectManagerModal />
          <SettingsModal />
          <ImportExcelModal />
        </div>
      )}
    </ConfigProvider>
  );
};

export default App;
