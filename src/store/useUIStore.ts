import { create } from 'zustand';

export type SelectionType =
  | { kind: 'none' }
  | { kind: 'device'; id: string }
  | { kind: 'edge'; id: string }
  | { kind: 'zone'; id: string };

export interface ConnectModalState {
  open: boolean;
  mode: 'create' | 'edit';
  sourceDeviceId: string;
  targetDeviceId: string;
  edgeId?: string;
}

export interface AddNodeModalState {
  open: boolean;
  mode: 'create' | 'edit';
  editDeviceId?: string;
  defaultX?: number;
  defaultY?: number;
}

export type WorkflowStepKey =
  | 'hardware'
  | 'devices'
  | 'floorplan'
  | 'rack'
  | 'topology'
  | 'vlan'
  | 'ip'
  | 'links'
  | 'login'
  | 'deliverables';

interface UIState {
  activeStep: WorkflowStepKey;
  selection: SelectionType;
  connectMode: boolean; // 是否处于顶部/左侧主动点击“连线工具”模式
  linksDrawerOpen: boolean;
  linksDrawerTab: 'links' | 'issues';
  poolDrawerOpen: boolean;
  projectManagerOpen: boolean;
  settingsOpen: boolean;
  modelLibraryOpen: boolean;
  importExcelOpen: boolean;
  addNodeModal: AddNodeModalState;
  connectModal: ConnectModalState;
  showPortLabelsOnCanvas: boolean;
  showLocationBadgeOnCanvas: boolean;
  showLegendOnCanvas: boolean;
  edgeDisplayMode: 'parallel' | 'bundled';
  highlightedLinkId?: string;

  setActiveStep: (step: WorkflowStepKey) => void;
  setSelection: (sel: SelectionType) => void;
  setConnectMode: (active: boolean) => void;
  setLinksDrawerOpen: (open: boolean) => void;
  setLinksDrawerTab: (tab: 'links' | 'issues') => void;
  setPoolDrawerOpen: (open: boolean) => void;
  setProjectManagerOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setModelLibraryOpen: (open: boolean) => void;
  setImportExcelOpen: (open: boolean) => void;
  openAddNodeModal: (opts?: Partial<AddNodeModalState>) => void;
  closeAddNodeModal: () => void;
  openConnectModal: (opts: Omit<ConnectModalState, 'open'>) => void;
  closeConnectModal: () => void;
  setShowPortLabelsOnCanvas: (show: boolean) => void;
  setShowLocationBadgeOnCanvas: (show: boolean) => void;
  setShowLegendOnCanvas: (show: boolean) => void;
  setEdgeDisplayMode: (mode: 'parallel' | 'bundled') => void;
  focusIssue: (opts: { deviceId?: string; edgeId?: string; linkId?: string }) => void;
}

export const useUIStore = create<UIState>((set) => ({
  activeStep: 'topology',
  selection: { kind: 'none' },
  connectMode: false,
  linksDrawerOpen: false,
  linksDrawerTab: 'links',
  poolDrawerOpen: false,
  projectManagerOpen: false,
  settingsOpen: false,
  modelLibraryOpen: false,
  importExcelOpen: false,
  addNodeModal: { open: false, mode: 'create' },
  connectModal: { open: false, mode: 'create', sourceDeviceId: '', targetDeviceId: '' },
  showPortLabelsOnCanvas: true,
  showLocationBadgeOnCanvas: false,
  showLegendOnCanvas: true,
  edgeDisplayMode: 'parallel',
  highlightedLinkId: undefined,

  setActiveStep: (activeStep) => set({ activeStep }),
  setSelection: (selection) => set({ selection, highlightedLinkId: undefined }),
  setConnectMode: (connectMode) => set({ connectMode }),
  setLinksDrawerOpen: (linksDrawerOpen) => set({ linksDrawerOpen }),
  setLinksDrawerTab: (linksDrawerTab) => set({ linksDrawerTab, linksDrawerOpen: true }),
  setPoolDrawerOpen: (poolDrawerOpen) => set({ poolDrawerOpen }),
  setProjectManagerOpen: (projectManagerOpen) => set({ projectManagerOpen }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setModelLibraryOpen: (modelLibraryOpen) => set({ modelLibraryOpen }),
  setImportExcelOpen: (importExcelOpen) => set({ importExcelOpen }),
  openAddNodeModal: (opts) =>
    set({
      addNodeModal: {
        open: true,
        mode: opts?.mode ?? 'create',
        editDeviceId: opts?.editDeviceId,
        defaultX: opts?.defaultX,
        defaultY: opts?.defaultY,
      },
    }),
  closeAddNodeModal: () =>
    set((s) => ({ addNodeModal: { ...s.addNodeModal, open: false } })),
  openConnectModal: (opts) =>
    set({
      connectModal: { ...opts, open: true },
    }),
  closeConnectModal: () =>
    set((s) => ({ connectModal: { ...s.connectModal, open: false } })),
  setShowPortLabelsOnCanvas: (showPortLabelsOnCanvas) => set({ showPortLabelsOnCanvas }),
  setShowLocationBadgeOnCanvas: (showLocationBadgeOnCanvas) => set({ showLocationBadgeOnCanvas }),
  setShowLegendOnCanvas: (showLegendOnCanvas) => set({ showLegendOnCanvas }),
  setEdgeDisplayMode: (edgeDisplayMode) => set({ edgeDisplayMode }),
  focusIssue: ({ deviceId, edgeId, linkId }) =>
    set({
      selection: edgeId
        ? { kind: 'edge', id: edgeId }
        : deviceId
        ? { kind: 'device', id: deviceId }
        : { kind: 'none' },
      highlightedLinkId: linkId,
      linksDrawerOpen: false,
      ...(edgeId ? {} : {}),
    }),
}));
