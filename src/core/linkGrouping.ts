import { PhysicalLink, TopologyEdge } from '../types';

export interface GroupedLinkItem {
  edge: TopologyEdge;
  link: PhysicalLink;
}

export interface LinkRenderGroup {
  groupKey: string;
  groupKind: 'agg' | 'stack' | 'single';
  groupDisplayName: string;
  items: GroupedLinkItem[];
}

/**
 * 将同一对设备之间的所有物理链路按“聚合组 / 堆叠图例名 / 独立物理线”精确分组：
 * 1. 填了 aggGroup 的链路：按 aggGroup 名成组；
 * 2. 线缆类型包含“堆叠”的链路：按具体的线缆类型名（如 堆叠1、堆叠2）各自成组；
 * 3. 其他普通物理链路：每条各自独立（groupKind = 'single'），绝不混入聚合/堆叠组。
 */
export function groupPairEdgesLinks(pairEdges: TopologyEdge[]): LinkRenderGroup[] {
  const groupsMap = new Map<string, LinkRenderGroup>();

  for (const edge of pairEdges) {
    for (const link of edge.links) {
      const aggName = link.aggGroup?.trim();
      let groupKey: string;
      let groupKind: LinkRenderGroup['groupKind'];
      let groupDisplayName: string;

      if (aggName) {
        groupKey = `agg::${aggName}`;
        groupKind = 'agg';
        groupDisplayName = aggName;
      } else if (link.cableType.includes('堆叠')) {
        groupKey = `stack::${link.cableType}`;
        groupKind = 'stack';
        groupDisplayName = link.cableType;
      } else {
        groupKey = `single::${link.id}`;
        groupKind = 'single';
        groupDisplayName = link.cableType;
      }

      let grp = groupsMap.get(groupKey);
      if (!grp) {
        grp = {
          groupKey,
          groupKind,
          groupDisplayName,
          items: [],
        };
        groupsMap.set(groupKey, grp);
      }
      grp.items.push({ edge, link });
    }
  }

  return Array.from(groupsMap.values());
}
