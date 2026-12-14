import { DeviceNode, LengthRule } from '../types';

export function estimateCableLength(
  source: DeviceNode | undefined,
  target: DeviceNode | undefined,
  rules: LengthRule[]
): number {
  if (!source || !target) return 3;

  const findRule = (cond: LengthRule['condition'], fallback: number) =>
    rules.find((r) => r.condition === cond)?.defaultLength ?? fallback;

  if (source.isExternal || target.isExternal) {
    return findRule('external', 10);
  }

  const sLoc = source.location;
  const tLoc = target.location;

  if (
    sLoc.room &&
    tLoc.room &&
    sLoc.room === tLoc.room &&
    sLoc.floor === tLoc.floor
  ) {
    if (sLoc.rack && tLoc.rack && sLoc.rack === tLoc.rack) {
      return findRule('same_rack', 3);
    }
    return findRule('same_room_diff_rack', 10);
  }

  if (sLoc.room && tLoc.room && (sLoc.room !== tLoc.room || sLoc.floor !== tLoc.floor)) {
    return findRule('diff_room', 35);
  }

  return findRule('same_rack', 3);
}
