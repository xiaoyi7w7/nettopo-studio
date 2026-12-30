import { create } from 'zustand';
import JSZip from 'jszip';
import { db } from './db';
import { ExternalIconItem, ExternalIconPack } from '../types';

const IMAGE_EXT_RE = /\.(png|svg|jpg|jpeg|webp)$/i;

function mimeFromName(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/png';
}

function stripExt(filename: string): string {
  const base = filename.split('/').pop()?.split('\\').pop() ?? filename;
  return base.replace(/\.[^.]+$/, '').trim() || '自定义图标';
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('读取图片失败'));
    reader.readAsDataURL(blob);
  });
}

interface IconPackStore {
  builtinPacks: ExternalIconPack[];
  customPacks: ExternalIconPack[];
  loaded: boolean;
  loading: boolean;
  loadPacks: () => Promise<void>;
  importIconPack: (packName: string, files: File[]) => Promise<ExternalIconPack>;
  deleteCustomPack: (packId: string) => Promise<void>;
}

export const useIconPackStore = create<IconPackStore>((set, get) => ({
  builtinPacks: [],
  customPacks: [],
  loaded: false,
  loading: false,

  loadPacks: async () => {
    if (get().loaded || get().loading) return;
    set({ loading: true });
    try {
      const [manifestRes, customList] = await Promise.all([
        fetch('/icon-packs/manifest.json')
          .then((r) => (r.ok ? r.json() : { packs: [] }))
          .catch(() => ({ packs: [] })),
        db.customIconPacks.orderBy('createdAt').reverse().toArray().catch(() => []),
      ]);
      const builtinPacks: ExternalIconPack[] = Array.isArray(manifestRes?.packs)
        ? manifestRes.packs
        : [];
      set({ builtinPacks, customPacks: customList, loaded: true, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  importIconPack: async (packName: string, files: File[]) => {
    const cleanPackName = packName.trim() || `自定义外挂库_${new Date().toLocaleDateString()}`;
    const packId = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const icons: ExternalIconItem[] = [];
    let idx = 0;

    for (const file of files) {
      if (file.name.toLowerCase().endsWith('.zip')) {
        const zip = await JSZip.loadAsync(file);
        const entries = Object.values(zip.files).filter(
          (e) => !e.dir && !e.name.startsWith('__MACOSX/') && IMAGE_EXT_RE.test(e.name)
        );
        entries.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
        for (const entry of entries) {
          idx += 1;
          const rawBlob = await entry.async('blob');
          const typedBlob = new Blob([rawBlob], { type: mimeFromName(entry.name) });
          const dataUrl = await blobToDataUrl(typedBlob);
          icons.push({
            id: `${packId}-${idx}`,
            name: stripExt(entry.name),
            url: dataUrl,
          });
        }
      } else if (IMAGE_EXT_RE.test(file.name)) {
        idx += 1;
        const dataUrl = await blobToDataUrl(file);
        icons.push({
          id: `${packId}-${idx}`,
          name: stripExt(file.name),
          url: dataUrl,
        });
      }
    }

    if (icons.length === 0) {
      throw new Error('未在所选文件中找到支持的图标（支持 .zip 图标包及 .png/.svg/.jpg/.webp）');
    }

    const pack: ExternalIconPack = {
      id: packId,
      name: cleanPackName,
      source: 'custom',
      createdAt: Date.now(),
      icons,
    };

    await db.customIconPacks.put(pack);
    set((s) => ({ customPacks: [pack, ...s.customPacks] }));
    return pack;
  },

  deleteCustomPack: async (packId: string) => {
    await db.customIconPacks.delete(packId);
    set((s) => ({ customPacks: s.customPacks.filter((p) => p.id !== packId) }));
  },
}));
