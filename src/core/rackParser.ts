import { DeviceNode } from '../types';

export interface ParsedUPos {
  startU: number;
  endU: number;
  heightU: number;
}

export interface RackDeviceItem {
  device: DeviceNode;
  parsed: ParsedUPos;
  hasConflict: boolean;
  outOfRange: boolean;
}

export interface RackGroup {
  key: string;       // `${room}::${rack}`
  room: string;
  floor: string;
  rack: string;
  totalU: number;
  items: RackDeviceItem[];
  conflictCount: number;
}

/**
 * 解析 U 位字符串：支持 "22-22U"、"19-20U"、"19~20"、"15U"、"15" 等格式
 */
export function parseUPos(uPosRaw: string | undefined): ParsedUPos | null {
  if (!uPosRaw) return null;
  const cleaned = uPosRaw.trim().toUpperCase();
  if (!cleaned || cleaned === '/' || cleaned === '-') return null;

  const rangeMatch = cleaned.match(/(\d+)\s*[-~—]\s*(\d+)/);
  if (rangeMatch) {
    const a = parseInt(rangeMatch[1], 10);
    const b = parseInt(rangeMatch[2], 10);
    if (a <= 0 || b <= 0) return null;
    const startU = Math.min(a, b);
    const endU = Math.max(a, b);
    return { startU, endU, heightU: endU - startU + 1 };
  }

  const singleMatch = cleaned.match(/^(\d+)\s*U?$/);
  if (singleMatch) {
    const u = parseInt(singleMatch[1], 10);
    if (u <= 0) return null;
    return { startU: u, endU: u, heightU: 1 };
  }

  return null;
}

export function buildRackGroups(
  devices: DeviceNode[],
  rackHeights: Record<string, number> = {}
): { racks: RackGroup[]; unlocatedDevices: DeviceNode[] } {
  const map = new Map<string, { room: string; floor: string; rack: string; items: RackDeviceItem[] }>();
  const unlocatedDevices: DeviceNode[] = [];

  for (const dev of devices) {
    if (dev.isExternal) continue;
    const rack = dev.location.rack?.trim();
    const parsed = parseUPos(dev.location.uPos);
    if (!rack || !parsed) {
      unlocatedDevices.push(dev);
      continue;
    }
    const room = dev.location.room?.trim() || '默认机房';
    const key = `${room}::${rack}`;
    if (!map.has(key)) {
      map.set(key, {
        room,
        floor: dev.location.floor?.trim() || '',
        rack,
        items: [],
      });
    }
    map.get(key)!.items.push({
      device: dev,
      parsed,
      hasConflict: false,
      outOfRange: false,
    });
  }

  const racks: RackGroup[] = [];
  for (const [key, grp] of map.entries()) {
    const totalU = rackHeights[key] ?? 42;
    const uOccupiedCount = new Map<number, number>();

    for (const item of grp.items) {
      if (item.parsed.endU > totalU) {
        item.outOfRange = true;
      }
      for (let u = item.parsed.startU; u <= item.parsed.endU; u++) {
        uOccupiedCount.set(u, (uOccupiedCount.get(u) ?? 0) + 1);
      }
    }

    let conflictCount = 0;
    for (const item of grp.items) {
      for (let u = item.parsed.startU; u <= item.parsed.endU; u++) {
        if ((uOccupiedCount.get(u) ?? 0) > 1) {
          item.hasConflict = true;
          break;
        }
      }
      if (item.hasConflict || item.outOfRange) conflictCount++;
    }

    grp.items.sort((a, b) => b.parsed.endU - a.parsed.endU);
    racks.push({
      key,
      room: grp.room,
      floor: grp.floor,
      rack: grp.rack,
      totalU,
      items: grp.items,
      conflictCount,
    });
  }

  racks.sort((a, b) => {
    const cmpRoom = a.room.localeCompare(b.room, 'zh-CN');
    if (cmpRoom !== 0) return cmpRoom;
    return a.rack.localeCompare(b.rack, 'zh-CN', { numeric: true });
  });

  return { racks, unlocatedDevices };
}
