import { create } from 'zustand';
import { db } from './db';
import {
  CanvasAnnotation,
  ConsumableItem,
  DeviceCategory,
  DeviceLoginInfo,
  DeviceNode,
  DevicePort,
  FloorPlanRack,
  GlobalDeviceModel,
  HardwareItem,
  IpLinkExtension,
  PhysicalLink,
  Project,
  ProjectSettings,
  TopologyEdge,
  VlanPlanItem,
  ZoneGroup,
} from '../types';
import {
  createDefaultGlobalModels,
  createDemoProject,
  loadUserDefaultSettings,
  saveUserDefaultSettings,
} from '../core/defaults';
import { estimateCableLength } from '../core/lengthEstimator';
import { incrementPortName } from '../core/portGenerator';
import {
  apiBatchSyncDeviceModels,
  apiBatchUploadOnlineProjects,
  apiDeleteDeviceModel,
  apiDeleteOnlineProject,
  apiFetchDeviceModels,
  apiFetchOnlineProject,
  apiFetchOnlineProjects,
  apiSaveDeviceModel,
  apiSaveOnlineProject,
} from '../api/onlineApi';
import { useAuthStore } from './useAuthStore';

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

interface ProjectStore {
  projects: Project[];
  onlineProjects: Project[];
  currentProject: Project | null;
  deviceModels: GlobalDeviceModel[];
  loading: boolean;
  onlineSyncState: 'idle' | 'saving' | 'saved' | 'error';

  initStore: () => Promise<void>;
  fetchOnlineProjects: () => Promise<void>;
  fetchDeviceModels: () => Promise<void>;
  exitProject: () => void;
  saveDeviceModel: (input: {
    id?: string;
    brand?: string;
    model: string;
    category: DeviceCategory;
    ports: DevicePort[];
  }) => Promise<GlobalDeviceModel>;
  deleteDeviceModel: (modelId: string) => Promise<void>;
  createProject: (
    name: string,
    description?: string,
    storage?: 'local' | 'online'
  ) => Promise<void>;
  switchProject: (projectId: string, storage?: 'local' | 'online') => Promise<void>;
  deleteProject: (projectId: string, storage?: 'local' | 'online') => Promise<void>;
  syncLocalProjectsToOnline: (projectIds?: string[]) => Promise<number>;
  refreshCurrentOnlineProject: () => Promise<void>;
  importFullProject: (project: Project, storage?: 'local' | 'online') => Promise<void>;
  updateProjectMeta: (name: string, description?: string) => void;
  updateSettings: (settings: ProjectSettings, saveAsGlobalDefault?: boolean) => void;
  setRackHeight: (room: string, rack: string, uCount: number) => void;

  // 设备操作
  addDevice: (device: Omit<DeviceNode, 'id'> & { id?: string }) => DeviceNode;
  batchAddDevices: (devices: DeviceNode[]) => void;
  updateDevice: (deviceId: string, patch: Partial<DeviceNode>) => void;
  updateDevicePosition: (deviceId: string, x: number, y: number, placed?: boolean) => void;
  removeDeviceFromCanvas: (deviceId: string) => void;
  deleteDevicePermanently: (deviceId: string) => void;
  duplicateDevice: (deviceId: string) => DeviceNode | null;

  // 区域操作
  addZone: (zone: Omit<ZoneGroup, 'id'>) => ZoneGroup;
  updateZone: (zoneId: string, patch: Partial<ZoneGroup>) => void;
  deleteZone: (zoneId: string) => void;

  // 画布标注操作
  addAnnotation: (ann: Omit<CanvasAnnotation, 'id'>) => CanvasAnnotation;
  updateAnnotation: (annId: string, patch: Partial<CanvasAnnotation>) => void;
  moveAnnotation: (annId: string, dx: number, dy: number) => void;
  deleteAnnotation: (annId: string) => void;
  clearAnnotations: () => void;

  // 连线与物理链路操作
  addEdgeWithLink: (
    sourceDeviceId: string,
    targetDeviceId: string,
    initialLink?: Partial<PhysicalLink>,
    mergeIfExists?: boolean
  ) => TopologyEdge;
  createEdgeWithLinks: (
    sourceDeviceId: string,
    targetDeviceId: string,
    links: PhysicalLink[],
    label?: string,
    isAggregated?: boolean
  ) => TopologyEdge;
  replaceEdgeLinks: (
    edgeId: string,
    links: PhysicalLink[],
    label?: string,
    isAggregated?: boolean
  ) => void;
  updateEdge: (edgeId: string, patch: Partial<TopologyEdge>) => void;
  deleteEdge: (edgeId: string) => void;
  swapEdgeDirection: (edgeId: string) => void;

  // 物理链路明细操作
  addPhysicalLink: (edgeId: string, link?: Partial<PhysicalLink>) => void;
  batchAddPhysicalLinks: (
    edgeId: string,
    opts: {
      sourceStartPort: string;
      targetStartPort: string;
      count: number;
      portType: string;
      cableType: string;
      length: number | string;
    }
  ) => void;
  updatePhysicalLink: (edgeId: string, linkId: string, patch: Partial<PhysicalLink>) => void;
  deletePhysicalLink: (edgeId: string, linkId: string) => void;

  // 工作流扩展操作
  addHardwareItem: (item: Omit<HardwareItem, 'id'>) => void;
  updateHardwareItem: (id: string, patch: Partial<HardwareItem>) => void;
  deleteHardwareItem: (id: string) => void;
  splitHardwareToDevices: (item: HardwareItem) => number;

  addFloorPlanRack: (rack: Omit<FloorPlanRack, 'id'>) => void;
  updateFloorPlanRack: (id: string, patch: Partial<FloorPlanRack>) => void;
  deleteFloorPlanRack: (id: string) => void;

  addVlanPlan: (item: Omit<VlanPlanItem, 'id'>) => void;
  updateVlanPlan: (id: string, patch: Partial<VlanPlanItem>) => void;
  deleteVlanPlan: (id: string) => void;

  updateIpLinkExt: (linkId: string, patch: Partial<IpLinkExtension>) => void;
  updateDeviceLogin: (deviceId: string, patch: Partial<DeviceLoginInfo>) => void;

  addConsumable: (item: Omit<ConsumableItem, 'id'>) => void;
  updateConsumable: (id: string, patch: Partial<ConsumableItem>) => void;
  deleteConsumable: (id: string) => void;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

export const useProjectStore = create<ProjectStore>((set, get) => {
  const scheduleSave = (project: Project | null) => {
    if (!project) return;
    if (saveTimer) clearTimeout(saveTimer);
    if (project.storage === 'online') {
      const user = useAuthStore.getState().user;
      if (!user || (user.role !== 'admin' && !user.canEditOnline)) {
        set({ onlineSyncState: 'error' });
        return;
      }
      set({ onlineSyncState: 'saving' });
      saveTimer = setTimeout(() => {
        apiSaveOnlineProject(project)
          .then((saved) => {
            set((state) => ({
              onlineSyncState: 'saved',
              onlineProjects: state.onlineProjects.map((p) => (p.id === saved.id ? saved : p)),
            }));
          })
          .catch((err) => {
            console.error(err);
            set({ onlineSyncState: 'error' });
          });
      }, 350);
    } else {
      saveTimer = setTimeout(() => {
        db.projects.put(project).catch(console.error);
      }, 250);
    }
  };

  const commitProject = (updater: (p: Project) => Project) => {
    const cur = get().currentProject;
    if (!cur) return;
    const next: Project = {
      ...updater(cur),
      updatedAt: Date.now(),
    };
    set((state) => ({
      currentProject: next,
      projects:
        next.storage === 'online'
          ? state.projects
          : state.projects.map((p) => (p.id === next.id ? next : p)),
      onlineProjects:
        next.storage === 'online'
          ? state.onlineProjects.map((p) => (p.id === next.id ? next : p))
          : state.onlineProjects,
    }));
    scheduleSave(next);
  };

  return {
    projects: [],
    onlineProjects: [],
    currentProject: null,
    deviceModels: [],
    loading: true,
    onlineSyncState: 'idle',

    initStore: async () => {
      const [all, models] = await Promise.all([
        db.projects.orderBy('updatedAt').reverse().toArray(),
        db.deviceModels.orderBy('updatedAt').reverse().toArray(),
      ]);

      let activeModels = models;
      if (activeModels.length === 0) {
        activeModels = createDefaultGlobalModels();
        await db.deviceModels.bulkPut(activeModels);
      }

      // 优先从云端同步共享设备型号库；若云端为空，则将本地已有型号合并上传，避免历史数据丢失
      try {
        const cloudModels = await apiFetchDeviceModels();
        if (cloudModels.length > 0) {
          activeModels = cloudModels;
          await db.deviceModels.clear();
          await db.deviceModels.bulkPut(cloudModels);
        } else if (activeModels.length > 0) {
          const merged = await apiBatchSyncDeviceModels(activeModels);
          if (merged.length > 0) {
            activeModels = merged;
            await db.deviceModels.clear();
            await db.deviceModels.bulkPut(merged);
          }
        }
      } catch {
        // 离线或未登录时降级使用本地缓存
      }

      let onlineList: Project[] = [];
      const authUser = useAuthStore.getState().user;
      const canViewOnline =
        !!authUser && (authUser.role === 'admin' || authUser.canViewOnline || authUser.canEditOnline);
      if (canViewOnline) {
        try {
          onlineList = await apiFetchOnlineProjects();
        } catch {
          onlineList = [];
        }
      }

      if (all.length === 0) {
        const demo = createDemoProject();
        await db.projects.put(demo);
        set({
          projects: [demo],
          onlineProjects: onlineList,
          currentProject: null,
          deviceModels: activeModels,
          loading: false,
        });
      } else {
        set({
          projects: all,
          onlineProjects: onlineList,
          currentProject: null,
          deviceModels: activeModels,
          loading: false,
        });
      }
    },

    fetchOnlineProjects: async () => {
      const authUser = useAuthStore.getState().user;
      const canViewOnline =
        !!authUser && (authUser.role === 'admin' || authUser.canViewOnline || authUser.canEditOnline);
      if (!canViewOnline) {
        set({ onlineProjects: [] });
        return;
      }
      const list = await apiFetchOnlineProjects();
      set({ onlineProjects: list });
    },

    fetchDeviceModels: async () => {
      const cloudModels = await apiFetchDeviceModels();
      await db.deviceModels.clear();
      if (cloudModels.length > 0) {
        await db.deviceModels.bulkPut(cloudModels);
      }
      set({ deviceModels: cloudModels });
    },

    exitProject: () => {
      set({ currentProject: null, onlineSyncState: 'idle' });
    },

    saveDeviceModel: async ({ id, brand, model, category, ports }) => {
      const cleanModel = model.trim();
      if (!cleanModel) {
        throw new Error('设备型号名称不能为空');
      }
      const list = get().deviceModels;
      let targetId: string;
      let fallbackBrand: string | undefined;

      if (id) {
        // 编辑已有型号：按 id 原地修改，同时检查新名称是否与其他型号重名
        const conflict = list.find(
          (m) => m.id !== id && m.model.toLowerCase() === cleanModel.toLowerCase()
        );
        if (conflict) {
          throw new Error(`设备型号「${cleanModel}」已存在，请更换其他名称`);
        }
        targetId = id;
        fallbackBrand = undefined;
      } else {
        // 新增或节点弹窗快速绑定：同名覆盖，否则新建
        const existing = list.find(
          (m) => m.model.toLowerCase() === cleanModel.toLowerCase()
        );
        targetId = existing?.id ?? uid('gm');
        fallbackBrand = existing?.brand;
      }

      const record: GlobalDeviceModel = {
        id: targetId,
        brand: brand !== undefined ? brand.trim() : fallbackBrand,
        model: cleanModel,
        category,
        ports: structuredClone(ports),
        updatedAt: Date.now(),
      };

      const saved = await apiSaveDeviceModel(record);
      await db.deviceModels.put(saved);
      set((state) => ({
        deviceModels: [
          saved,
          ...state.deviceModels.filter((m) => m.id !== saved.id),
        ],
      }));
      return saved;
    },

    deleteDeviceModel: async (modelId) => {
      await apiDeleteDeviceModel(modelId);
      await db.deviceModels.delete(modelId);
      set((state) => ({
        deviceModels: state.deviceModels.filter((m) => m.id !== modelId),
      }));
    },

    createProject: async (name, description, storage = 'local') => {
      const proj: Project = {
        id: uid('proj'),
        name,
        description,
        storage,
        updatedAt: Date.now(),
        zones: [],
        devices: [],
        edges: [],
        settings: loadUserDefaultSettings(),
      };
      if (storage === 'online') {
        const saved = await apiSaveOnlineProject(proj);
        set((state) => ({
          onlineProjects: [saved, ...state.onlineProjects],
          currentProject: saved,
          onlineSyncState: 'saved',
        }));
      } else {
        await db.projects.put(proj);
        set((state) => ({
          projects: [proj, ...state.projects],
          currentProject: proj,
        }));
      }
    },

    switchProject: async (projectId, storage) => {
      if (storage === 'online') {
        const latest = await apiFetchOnlineProject(projectId);
        set((state) => ({
          currentProject: latest,
          onlineSyncState: 'saved',
          onlineProjects: state.onlineProjects.map((p) => (p.id === latest.id ? latest : p)),
        }));
        return;
      }
      const foundLocal = get().projects.find((p) => p.id === projectId);
      if (foundLocal) {
        set({ currentProject: { ...foundLocal, storage: 'local' } });
        return;
      }
      const foundOnline = get().onlineProjects.find((p) => p.id === projectId);
      if (foundOnline) {
        const latest = await apiFetchOnlineProject(projectId);
        set({ currentProject: latest, onlineSyncState: 'saved' });
      }
    },

    deleteProject: async (projectId, storage) => {
      const targetIsOnline =
        storage === 'online' ||
        (storage === undefined && get().onlineProjects.some((p) => p.id === projectId));

      if (targetIsOnline) {
        await apiDeleteOnlineProject(projectId);
        const cur = get().currentProject;
        set((state) => ({
          onlineProjects: state.onlineProjects.filter((p) => p.id !== projectId),
          currentProject: cur?.id === projectId ? null : cur,
        }));
        return;
      }

      await db.projects.delete(projectId);
      const remaining = get().projects.filter((p) => p.id !== projectId);
      const cur = get().currentProject;
      set({
        projects: remaining,
        currentProject: cur?.id === projectId ? null : cur,
      });
    },

    syncLocalProjectsToOnline: async (projectIds) => {
      const allLocal = get().projects;
      const toUpload = projectIds
        ? allLocal.filter((p) => projectIds.includes(p.id))
        : allLocal;
      if (toUpload.length === 0) return 0;

      const uploaded = await apiBatchUploadOnlineProjects(
        toUpload.map((p) => ({ ...p, storage: 'online' }))
      );
      const latestOnline = await apiFetchOnlineProjects();
      set({ onlineProjects: latestOnline });
      return uploaded.length;
    },

    refreshCurrentOnlineProject: async () => {
      const cur = get().currentProject;
      if (!cur || cur.storage !== 'online') return;
      const latest = await apiFetchOnlineProject(cur.id);
      set((state) => ({
        currentProject: latest,
        onlineSyncState: 'saved',
        onlineProjects: state.onlineProjects.map((p) => (p.id === latest.id ? latest : p)),
      }));
    },

    importFullProject: async (project, storage = 'local') => {
      const imported: Project = {
        ...project,
        id: uid('proj'),
        storage,
        updatedAt: Date.now(),
        settings: {
          ...loadUserDefaultSettings(),
          ...project.settings,
        },
      };
      if (storage === 'online') {
        const saved = await apiSaveOnlineProject(imported);
        set((state) => ({
          onlineProjects: [saved, ...state.onlineProjects],
          currentProject: saved,
          onlineSyncState: 'saved',
        }));
      } else {
        await db.projects.put(imported);
        set((state) => ({
          projects: [imported, ...state.projects],
          currentProject: imported,
        }));
      }
    },

    updateProjectMeta: (name, description) => {
      commitProject((p) => ({ ...p, name, description }));
    },

    updateSettings: (settings, saveAsGlobalDefault = false) => {
      if (saveAsGlobalDefault) {
        saveUserDefaultSettings(settings);
      }
      commitProject((p) => ({ ...p, settings }));
    },

    setRackHeight: (room, rack, uCount) => {
      const key = `${room || '默认机房'}::${rack}`;
      commitProject((p) => ({
        ...p,
        settings: {
          ...p.settings,
          rackHeights: {
            ...(p.settings.rackHeights ?? {}),
            [key]: uCount,
          },
        },
      }));
    },

    addDevice: (input) => {
      const newDev: DeviceNode = {
        ...input,
        id: input.id || uid('dev'),
      };
      commitProject((p) => ({ ...p, devices: [...p.devices, newDev] }));
      return newDev;
    },

    batchAddDevices: (devices) => {
      commitProject((p) => ({ ...p, devices: [...p.devices, ...devices] }));
    },

    updateDevice: (deviceId, patch) => {
      commitProject((p) => {
        const nextDevices = p.devices.map((d) =>
          d.id === deviceId
            ? {
                ...d,
                ...patch,
                location: patch.location ? { ...d.location, ...patch.location } : d.location,
                asset: patch.asset ? { ...d.asset, ...patch.asset } : d.asset,
                canvas: patch.canvas ? { ...d.canvas!, ...patch.canvas } : d.canvas,
              }
            : d
        );

        // 若修改了位置，自动更新未锁定线长的相关链路
        let nextEdges = p.edges;
        if (patch.location) {
          const devMap = new Map(nextDevices.map((d) => [d.id, d]));
          nextEdges = p.edges.map((edge) => {
            if (edge.sourceDeviceId !== deviceId && edge.targetDeviceId !== deviceId) return edge;
            const autoLen = estimateCableLength(
              devMap.get(edge.sourceDeviceId),
              devMap.get(edge.targetDeviceId),
              p.settings.lengthRules
            );
            return {
              ...edge,
              links: edge.links.map((lnk) =>
                lnk.lengthLocked ? lnk : { ...lnk, length: autoLen }
              ),
            };
          });
        }
        return { ...p, devices: nextDevices, edges: nextEdges };
      });
    },

    updateDevicePosition: (deviceId, x, y, placed = true) => {
      commitProject((p) => ({
        ...p,
        devices: p.devices.map((d) =>
          d.id === deviceId
            ? {
                ...d,
                canvas: {
                  width: d.canvas?.width ?? 104,
                  height: d.canvas?.height ?? 74,
                  ...(d.canvas ?? {}),
                  x,
                  y,
                  placed,
                },
              }
            : d
        ),
      }));
    },

    removeDeviceFromCanvas: (deviceId) => {
      commitProject((p) => ({
        ...p,
        devices: p.devices.map((d) =>
          d.id === deviceId && d.canvas ? { ...d, canvas: { ...d.canvas, placed: false } } : d
        ),
        edges: p.edges.filter(
          (e) => e.sourceDeviceId !== deviceId && e.targetDeviceId !== deviceId
        ),
      }));
    },

    deleteDevicePermanently: (deviceId) => {
      commitProject((p) => ({
        ...p,
        devices: p.devices.filter((d) => d.id !== deviceId),
        edges: p.edges.filter(
          (e) => e.sourceDeviceId !== deviceId && e.targetDeviceId !== deviceId
        ),
      }));
    },

    duplicateDevice: (deviceId) => {
      const p = get().currentProject;
      if (!p) return null;
      const src = p.devices.find((d) => d.id === deviceId);
      if (!src) return null;
      const nextName = incrementPortName(src.name, 1);
      const copy: DeviceNode = {
        ...structuredClone(src),
        id: uid('dev'),
        name: nextName === src.name ? `${src.name}_副本` : nextName,
        canvas: src.canvas
          ? { ...src.canvas, x: src.canvas.x + 150, y: src.canvas.y + 20, placed: true }
          : { x: 200, y: 200, width: 104, height: 74, placed: true },
      };
      commitProject((cur) => ({ ...cur, devices: [...cur.devices, copy] }));
      return copy;
    },

    addZone: (zone) => {
      const newZone: ZoneGroup = { ...zone, id: uid('zone') };
      commitProject((p) => ({ ...p, zones: [...p.zones, newZone] }));
      return newZone;
    },

    updateZone: (zoneId, patch) => {
      commitProject((p) => ({
        ...p,
        zones: p.zones.map((z) => (z.id === zoneId ? { ...z, ...patch } : z)),
      }));
    },

    deleteZone: (zoneId) => {
      commitProject((p) => ({
        ...p,
        zones: p.zones.filter((z) => z.id !== zoneId),
        devices: p.devices.map((d) => (d.zoneId === zoneId ? { ...d, zoneId: undefined } : d)),
      }));
    },

    addAnnotation: (ann) => {
      const nextAnn: CanvasAnnotation = { ...ann, id: uid('ann') };
      commitProject((p) => ({
        ...p,
        annotations: [...(p.annotations ?? []), nextAnn],
      }));
      return nextAnn;
    },

    updateAnnotation: (annId, patch) => {
      commitProject((p) => ({
        ...p,
        annotations: (p.annotations ?? []).map((a) =>
          a.id === annId ? { ...a, ...patch } : a
        ),
      }));
    },

    moveAnnotation: (annId, dx, dy) => {
      if (dx === 0 && dy === 0) return;
      commitProject((p) => ({
        ...p,
        annotations: (p.annotations ?? []).map((a) => {
          if (a.id !== annId) return a;
          if (a.kind === 'text') {
            return {
              ...a,
              x: Math.round((a.x ?? 0) + dx),
              y: Math.round((a.y ?? 0) + dy),
            };
          }
          return {
            ...a,
            points: (a.points ?? []).map((pt) => ({
              x: Math.round(pt.x + dx),
              y: Math.round(pt.y + dy),
            })),
          };
        }),
      }));
    },

    deleteAnnotation: (annId) => {
      commitProject((p) => ({
        ...p,
        annotations: (p.annotations ?? []).filter((a) => a.id !== annId),
      }));
    },

    clearAnnotations: () => {
      commitProject((p) => ({
        ...p,
        annotations: [],
      }));
    },

    addEdgeWithLink: (sourceDeviceId, targetDeviceId, initialLink, mergeIfExists = true) => {
      const p = get().currentProject!;
      const srcDev = p.devices.find((d) => d.id === sourceDeviceId);
      const tgtDev = p.devices.find((d) => d.id === targetDeviceId);
      const defaultLen = estimateCableLength(srcDev, tgtDev, p.settings.lengthRules);

      const newLink: PhysicalLink = {
        id: uid('lnk'),
        sourcePort: initialLink?.sourcePort ?? '',
        targetPort: initialLink?.targetPort ?? '',
        portType: initialLink?.portType ?? p.settings.portTypes[1] ?? '10G多模',
        cableType: initialLink?.cableType ?? p.settings.cableTypes[0]?.name ?? '光纤',
        length: initialLink?.length ?? defaultLen,
        cableNo: initialLink?.cableNo,
        remark: initialLink?.remark,
      };

      if (mergeIfExists) {
        const existing = p.edges.find(
          (e) =>
            (e.sourceDeviceId === sourceDeviceId && e.targetDeviceId === targetDeviceId) ||
            (e.sourceDeviceId === targetDeviceId && e.targetDeviceId === sourceDeviceId)
        );
        if (existing) {
          const updated: TopologyEdge = {
            ...existing,
            links: [...existing.links, newLink],
          };
          commitProject((cur) => ({
            ...cur,
            edges: cur.edges.map((e) => (e.id === existing.id ? updated : e)),
          }));
          return updated;
        }
      }

      const newEdge: TopologyEdge = {
        id: uid('edge'),
        sourceDeviceId,
        targetDeviceId,
        links: [newLink],
      };
      commitProject((cur) => ({ ...cur, edges: [...cur.edges, newEdge] }));
      return newEdge;
    },

    createEdgeWithLinks: (sourceDeviceId, targetDeviceId, links, label, isAggregated) => {
      const newEdge: TopologyEdge = {
        id: uid('edge'),
        sourceDeviceId,
        targetDeviceId,
        label,
        isAggregated,
        links,
      };
      commitProject((cur) => ({ ...cur, edges: [...cur.edges, newEdge] }));
      return newEdge;
    },

    replaceEdgeLinks: (edgeId, links, label, isAggregated) => {
      if (links.length === 0) {
        commitProject((p) => ({
          ...p,
          edges: p.edges.filter((e) => e.id !== edgeId),
        }));
        return;
      }
      commitProject((p) => ({
        ...p,
        edges: p.edges.map((e) =>
          e.id === edgeId
            ? {
                ...e,
                links,
                label: label !== undefined ? label : e.label,
                isAggregated: isAggregated !== undefined ? isAggregated : e.isAggregated,
              }
            : e
        ),
      }));
    },

    updateEdge: (edgeId, patch) => {
      commitProject((p) => ({
        ...p,
        edges: p.edges.map((e) => (e.id === edgeId ? { ...e, ...patch } : e)),
      }));
    },

    deleteEdge: (edgeId) => {
      commitProject((p) => ({
        ...p,
        edges: p.edges.filter((e) => e.id !== edgeId),
      }));
    },

    swapEdgeDirection: (edgeId) => {
      commitProject((p) => ({
        ...p,
        edges: p.edges.map((e) => {
          if (e.id !== edgeId) return e;
          return {
            ...e,
            sourceDeviceId: e.targetDeviceId,
            targetDeviceId: e.sourceDeviceId,
            sourceAnchor: e.targetAnchor,
            targetAnchor: e.sourceAnchor,
            links: e.links.map((l) => ({
              ...l,
              sourcePort: l.targetPort,
              targetPort: l.sourcePort,
            })),
          };
        }),
      }));
    },

    addPhysicalLink: (edgeId, link) => {
      commitProject((p) => {
        const edge = p.edges.find((e) => e.id === edgeId);
        if (!edge) return p;
        const srcDev = p.devices.find((d) => d.id === edge.sourceDeviceId);
        const tgtDev = p.devices.find((d) => d.id === edge.targetDeviceId);
        const defaultLen = estimateCableLength(srcDev, tgtDev, p.settings.lengthRules);
        const last = edge.links[edge.links.length - 1];
        const newLink: PhysicalLink = {
          id: uid('lnk'),
          sourcePort: link?.sourcePort ?? (last?.sourcePort ? incrementPortName(last.sourcePort, 1) : ''),
          targetPort: link?.targetPort ?? (last?.targetPort ? incrementPortName(last.targetPort, 1) : ''),
          portType: link?.portType ?? last?.portType ?? p.settings.portTypes[1] ?? '10G多模',
          cableType: link?.cableType ?? last?.cableType ?? p.settings.cableTypes[0]?.name ?? '光纤',
          length: link?.length ?? last?.length ?? defaultLen,
        };
        return {
          ...p,
          edges: p.edges.map((e) =>
            e.id === edgeId ? { ...e, links: [...e.links, newLink] } : e
          ),
        };
      });
    },

    batchAddPhysicalLinks: (edgeId, opts) => {
      commitProject((p) => ({
        ...p,
        edges: p.edges.map((e) => {
          if (e.id !== edgeId) return e;
          const generated: PhysicalLink[] = [];
          for (let i = 0; i < opts.count; i++) {
            generated.push({
              id: uid('lnk'),
              sourcePort: incrementPortName(opts.sourceStartPort, i),
              targetPort: incrementPortName(opts.targetStartPort, i),
              portType: opts.portType,
              cableType: opts.cableType,
              length: opts.length,
            });
          }
          return { ...e, links: [...e.links, ...generated] };
        }),
      }));
    },

    updatePhysicalLink: (edgeId, linkId, patch) => {
      commitProject((p) => ({
        ...p,
        edges: p.edges.map((e) => {
          if (e.id !== edgeId) return e;
          return {
            ...e,
            links: e.links.map((l) => {
              if (l.id !== linkId) return l;
              const isManualLength =
                patch.length !== undefined && patch.length !== l.length && patch.lengthLocked === undefined;
              return {
                ...l,
                ...patch,
                lengthLocked: isManualLength ? true : patch.lengthLocked ?? l.lengthLocked,
              };
            }),
          };
        }),
      }));
    },

    deletePhysicalLink: (edgeId, linkId) => {
      commitProject((p) => ({
        ...p,
        edges: p.edges
          .map((e) =>
            e.id === edgeId ? { ...e, links: e.links.filter((l) => l.id !== linkId) } : e
          )
          .filter((e) => e.links.length > 0),
      }));
    },

    // =========================================================================
    // 工作流扩展操作
    // =========================================================================
    addHardwareItem: (item) => {
      commitProject((p) => ({
        ...p,
        hardwareItems: [...(p.hardwareItems ?? []), { ...item, id: uid('hw') }],
      }));
    },

    updateHardwareItem: (id, patch) => {
      commitProject((p) => ({
        ...p,
        hardwareItems: (p.hardwareItems ?? []).map((h) => (h.id === id ? { ...h, ...patch } : h)),
      }));
    },

    deleteHardwareItem: (id) => {
      commitProject((p) => ({
        ...p,
        hardwareItems: (p.hardwareItems ?? []).filter((h) => h.id !== id),
      }));
    },

    splitHardwareToDevices: (item) => {
      const count = Math.max(1, item.quantity || 1);
      const gm = get().deviceModels.find(
        (m) => m.model.toLowerCase() === item.model.trim().toLowerCase()
      );
      const inferCat = (txt: string): DeviceCategory => {
        const s = txt.toLowerCase();
        if (s.includes('核心') && s.includes('交换')) return 'core_switch';
        if (s.includes('交换')) return 'switch';
        if (s.includes('防火墙')) return 'firewall';
        if (s.includes('负载')) return 'lb';
        if (s.includes('路由')) return 'router';
        if (s.includes('服务器')) return 'server';
        if (s.includes('安全') || s.includes('waf')) return 'security';
        return 'generic';
      };
      const cat = gm?.category ?? inferCat(`${item.deviceType} ${item.model}`);
      const baseName = `${item.deviceType}${item.model ? '_' + item.model.split(' ').pop() : ''}`;
      const newDevs: DeviceNode[] = [];
      for (let i = 1; i <= count; i++) {
        newDevs.push({
          id: uid('dev'),
          name: count === 1 ? baseName : `${baseName}_${String(i).padStart(2, '0')}`,
          category: cat,
          location: { room: '网络间', floor: '4F', rack: '', uPos: '' },
          asset: {
            brand: item.brand,
            model: item.model,
            remark: item.remark || '新购',
          },
          ports: gm ? structuredClone(gm.ports) : undefined,
          canvas: { x: 0, y: 0, width: 64, height: 50, placed: false },
        });
      }
      commitProject((p) => ({
        ...p,
        devices: [...p.devices, ...newDevs],
      }));
      return newDevs.length;
    },

    addFloorPlanRack: (rack) => {
      commitProject((p) => ({
        ...p,
        floorPlanRacks: [...(p.floorPlanRacks ?? []), { ...rack, id: uid('fpr') }],
      }));
    },

    updateFloorPlanRack: (id, patch) => {
      commitProject((p) => ({
        ...p,
        floorPlanRacks: (p.floorPlanRacks ?? []).map((r) => (r.id === id ? { ...r, ...patch } : r)),
      }));
    },

    deleteFloorPlanRack: (id) => {
      commitProject((p) => ({
        ...p,
        floorPlanRacks: (p.floorPlanRacks ?? []).filter((r) => r.id !== id),
      }));
    },

    addVlanPlan: (item) => {
      commitProject((p) => ({
        ...p,
        vlanPlans: [...(p.vlanPlans ?? []), { ...item, id: uid('vlan') }],
      }));
    },

    updateVlanPlan: (id, patch) => {
      commitProject((p) => ({
        ...p,
        vlanPlans: (p.vlanPlans ?? []).map((v) => (v.id === id ? { ...v, ...patch } : v)),
      }));
    },

    deleteVlanPlan: (id) => {
      commitProject((p) => ({
        ...p,
        vlanPlans: (p.vlanPlans ?? []).filter((v) => v.id !== id),
      }));
    },

    updateIpLinkExt: (linkId, patch) => {
      commitProject((p) => ({
        ...p,
        ipLinkExts: {
          ...(p.ipLinkExts ?? {}),
          [linkId]: { ...(p.ipLinkExts?.[linkId] ?? {}), ...patch },
        },
      }));
    },

    updateDeviceLogin: (deviceId, patch) => {
      commitProject((p) => ({
        ...p,
        deviceLogins: {
          ...(p.deviceLogins ?? {}),
          [deviceId]: { ...(p.deviceLogins?.[deviceId] ?? {}), ...patch },
        },
      }));
    },

    addConsumable: (item) => {
      commitProject((p) => ({
        ...p,
        consumables: [...(p.consumables ?? []), { ...item, id: uid('cons') }],
      }));
    },

    updateConsumable: (id, patch) => {
      commitProject((p) => ({
        ...p,
        consumables: (p.consumables ?? []).map((c) => (c.id === id ? { ...c, ...patch } : c)),
      }));
    },

    deleteConsumable: (id) => {
      commitProject((p) => ({
        ...p,
        consumables: (p.consumables ?? []).filter((c) => c.id !== id),
      }));
    },
  };
});
