import { create } from 'zustand';
import { AnnotationArrow, AnnotationKind, AnnotationLayer, AnnotationLineStyle } from '../types';

export type SelectionType =
  | { kind: 'none' }
  | { kind: 'device'; id: string }
  | { kind: 'edge'; id: string }
  | { kind: 'zone'; id: string }
  | { kind: 'annotation'; id: string };

export interface AnnotationStyleConfig {
  layer: AnnotationLayer;
  arrow: AnnotationArrow;
  lineStyle: AnnotationLineStyle;
  strokeWidth: number;
  fontSize: number;
  fontWeight: 'normal' | 'bold';
  color: string;
}

export interface CanvasLayersState {
  showZones: boolean;
  showBehindAnnotations: boolean;
  showFrontAnnotations: boolean;
  lockAnnotations: boolean;
}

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
  // 画布标注与图层状态
  annotationPanelOpen: boolean;
  annotationTool: AnnotationKind | null;
  annotationStyle: AnnotationStyleConfig;
  canvasLayers: CanvasLayersState;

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
  setAnnotationPanelOpen: (open: boolean) => void;
  setAnnotationTool: (tool: AnnotationKind | null) => void;
  updateAnnotationStyle: (patch: Partial<AnnotationStyleConfig>) => void;
  updateCanvasLayers: (patch: Partial<CanvasLayersState>) => void;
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
  annotationPanelOpen: false,
  annotationTool: null,
  annotationStyle: {
    layer: 'behind',
    arrow: 'none',
    lineStyle: 'solid',
    strokeWidth: 3,
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ef4444',
  },
  canvasLayers: {
    showZones: true,
    showBehindAnnotations: true,
    showFrontAnnotations: true,
    lockAnnotations: false,
  },

  setActiveStep: (activeStep) => set({ activeStep }),
  setSelection: (selection) => set({ selection, highlightedLinkId: undefined }),
  setConnectMode: (connectMode) =>
    set((s) => ({
      connectMode,
      annotationTool: connectMode ? null : s.annotationTool,
    })),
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
  setAnnotationPanelOpen: (annotationPanelOpen) =>
    set((s) => ({
      annotationPanelOpen,
      annotationTool: annotationPanelOpen ? s.annotationTool : null,
    })),
  setAnnotationTool: (annotationTool) =>
    set((s) => ({
      annotationTool,
      connectMode: annotationTool ? false : s.connectMode,
    })),
  updateAnnotationStyle: (patch) =>
    set((s) => ({ annotationStyle: { ...s.annotationStyle, ...patch } })),
  updateCanvasLayers: (patch) =>
    set((s) => ({ canvasLayers: { ...s.canvasLayers, ...patch } })),
}));
