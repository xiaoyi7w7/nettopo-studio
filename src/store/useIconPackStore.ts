import { create } from 'zustand';
import JSZip from 'jszip';
import { db } from './db';
import { ExternalIconPack } from '../types';
import {
  apiDeleteCustomIconPack,
  apiFetchCustomIconPacks,
  apiUploadCustomIconPack,
} from '../api/onlineApi';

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

/** 对超大位图做轻量缩放（最长边 <= 256px），加速云端同步并节省带宽；SVG 原样保留 */
async function compressImageBlobToDataUrl(blob: Blob, mime: string): Promise<string> {
  const rawUrl = await blobToDataUrl(blob);
  if (mime === 'image/svg+xml') return rawUrl;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxSide = 256;
      const { naturalWidth: w, naturalHeight: h } = img;
      if (!w || !h || Math.max(w, h) <= maxSide) {
        resolve(rawUrl);
        return;
      }
      const scale = maxSide / Math.max(w, h);
      const nw = Math.max(1, Math.round(w * scale));
      const nh = Math.max(1, Math.round(h * scale));
      const canvas = document.createElement('canvas');
      canvas.width = nw;
      canvas.height = nh;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, nw, nh);
      try {
        const outMime = mime === 'image/jpeg' ? 'image/jpeg' : 'image/png';
        resolve(canvas.toDataURL(outMime, 0.9));
      } catch {
        resolve(rawUrl);
      }
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

interface IconPackStore {
  builtinPacks: ExternalIconPack[];
  customPacks: ExternalIconPack[];
  builtinLoaded: boolean;
  loading: boolean;
  loadPacks: (forceRefreshCloud?: boolean) => Promise<void>;
  importIconPack: (packName: string, files: File[]) => Promise<ExternalIconPack>;
  deleteCustomPack: (packId: string) => Promise<void>;
}

export const useIconPackStore = create<IconPackStore>((set, get) => ({
  builtinPacks: [],
  customPacks: [],
  builtinLoaded: false,
  loading: false,

  loadPacks: async (forceRefreshCloud = false) => {
    if (get().loading) return;
    if (get().builtinLoaded && !forceRefreshCloud) return;
    set({ loading: true });
    try {
      const needBuiltin = !get().builtinLoaded;
      const [builtinPacks, cloudPacks] = await Promise.all([
        needBuiltin
          ? fetch('/icon-packs/manifest.json')
              .then((r) => (r.ok ? r.json() : { packs: [] }))
              .then((d) => (Array.isArray(d?.packs) ? (d.packs as ExternalIconPack[]) : []))
              .catch(() => [] as ExternalIconPack[])
          : Promise.resolve(get().builtinPacks),
        apiFetchCustomIconPacks().catch(() => null),
      ]);

      let finalCustomPacks: ExternalIconPack[];
      if (cloudPacks !== null) {
        finalCustomPacks = cloudPacks;
        // 兼容迁移：若当前浏览器 IndexedDB 存在旧版纯本地图库，自动上传至云端共享并清理本地旧记录
        try {
          const legacyLocal = await db.customIconPacks.toArray();
          if (legacyLocal.length > 0) {
            const uploaded: ExternalIconPack[] = [];
            for (const oldPack of legacyLocal) {
              const validIcons = (oldPack.icons ?? [])
                .filter((ic) => ic.url.startsWith('data:'))
                .map((ic) => ({ name: ic.name, dataUrl: ic.url }));
              if (validIcons.length > 0) {
                const synced = await apiUploadCustomIconPack(oldPack.name, validIcons);
                uploaded.push(synced);
              }
              await db.customIconPacks.delete(oldPack.id);
            }
            if (uploaded.length > 0) {
              finalCustomPacks = [...uploaded, ...finalCustomPacks];
            }
          }
        } catch {
          // ignore legacy migration error
        }
      } else {
        // 离线兜底读取本地
        finalCustomPacks = await db.customIconPacks
          .orderBy('createdAt')
          .reverse()
          .toArray()
          .catch(() => []);
      }

      set({
        builtinPacks,
        customPacks: finalCustomPacks,
        builtinLoaded: true,
        loading: false,
      });
    } catch {
      set({ loading: false });
    }
  },

  importIconPack: async (packName: string, files: File[]) => {
    const cleanPackName = packName.trim() || `自定义外挂库_${new Date().toLocaleDateString()}`;
    const prepared: Array<{ name: string; dataUrl: string }> = [];

    for (const file of files) {
      if (file.name.toLowerCase().endsWith('.zip')) {
        const zip = await JSZip.loadAsync(file);
        const entries = Object.values(zip.files).filter(
          (e) => !e.dir && !e.name.startsWith('__MACOSX/') && IMAGE_EXT_RE.test(e.name)
        );
        entries.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
        for (const entry of entries) {
          const mime = mimeFromName(entry.name);
          const rawBlob = await entry.async('blob');
          const typedBlob = new Blob([rawBlob], { type: mime });
          const dataUrl = await compressImageBlobToDataUrl(typedBlob, mime);
          prepared.push({ name: stripExt(entry.name), dataUrl });
        }
      } else if (IMAGE_EXT_RE.test(file.name)) {
        const mime = file.type || mimeFromName(file.name);
        const dataUrl = await compressImageBlobToDataUrl(file, mime);
        prepared.push({ name: stripExt(file.name), dataUrl });
      }
    }

    if (prepared.length === 0) {
      throw new Error('未在所选文件中找到支持的图标（支持 .zip 图标包及 .png/.svg/.jpg/.webp）');
    }

    // 上传至云服务器，全员共享使用
    const uploadedPack = await apiUploadCustomIconPack(cleanPackName, prepared);
    set((s) => ({ customPacks: [uploadedPack, ...s.customPacks] }));
    return uploadedPack;
  },

  deleteCustomPack: async (packId: string) => {
    await apiDeleteCustomIconPack(packId);
    set((s) => ({ customPacks: s.customPacks.filter((p) => p.id !== packId) }));
  },
}));
