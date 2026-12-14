import { saveAs } from 'file-saver';
import { DEVICE_CATEGORY_META, DEFAULT_SETTINGS } from '../core/defaults';
import { uid } from '../store/useProjectStore';
import { DeviceCategory, DeviceNode, PhysicalLink, Project, TopologyEdge, ZoneGroup } from '../types';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function stripHtml(str: string): string {
  return str
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function inferCategoryFromLabel(label: string): DeviceCategory {
  const s = label.toLowerCase();
  if (s.includes('核心') && s.includes('交换')) return 'core_switch';
  if (s.includes('交换') || s.includes('sw') || s.includes('s5130')) return 'switch';
  if (s.includes('防火墙') || s.includes('fw') || s.includes('sg-6000')) return 'firewall';
  if (s.includes('负载') || s.includes('adx') || s.includes('f5') || s.includes('lb')) return 'lb';
  if (s.includes('路由') || s.includes('router')) return 'router';
  if (s.includes('服务器') || s.includes('server')) return 'server';
  if (s.includes('运营商') || s.includes('电信') || s.includes('联通') || s.includes('移动') || s.includes('cloud'))
    return 'isp_cloud';
  if (s.includes('安全') || s.includes('waf') || s.includes('ips')) return 'security';
  return 'generic';
}

export function buildDrawioXml(project: Project): string {
  const lines: string[] = [];
  lines.push(`<mxfile host="NetTopo Studio" modified="${new Date().toISOString()}" version="1.0" type="device">`);
  lines.push(`  <diagram id="${escapeXml(project.id)}" name="${escapeXml(project.name)}">`);
  lines.push(`    <mxGraphModel dx="1420" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1600" pageHeight="1100">`);
  lines.push(`      <root>`);
  lines.push(`        <mxCell id="0" />`);
  lines.push(`        <mxCell id="1" parent="0" />`);

  // 1. 区域分组框
  for (const z of project.zones) {
    const cellId = `zone-${z.id}`;
    const style = `rounded=1;whiteSpace=wrap;html=1;dashed=1;fillColor=#e6f4ff;strokeColor=#69b1ff;verticalAlign=top;align=left;spacingLeft=10;spacingTop=6;fontStyle=1;fontColor=#0958d9;`;
    lines.push(
      `        <UserObject id="${escapeXml(cellId)}" label="${escapeXml(z.name)}" nettopoKind="zone" nettopoColor="${escapeXml(z.color || '')}">`
    );
    lines.push(
      `          <mxCell style="${style}" vertex="1" parent="1">`
    );
    lines.push(
      `            <mxGeometry x="${z.x}" y="${z.y}" width="${z.width}" height="${z.height}" as="geometry" />`
    );
    lines.push(`          </mxCell>`);
    lines.push(`        </UserObject>`);
  }

  // 2. 设备节点
  for (const d of project.devices) {
    if (!d.canvas?.placed) continue;
    const cellId = `dev-${d.id}`;
    const meta = DEVICE_CATEGORY_META[d.category] ?? DEVICE_CATEGORY_META.generic;
    const locHint = d.location.rack ? `<br/><font style="font-size:10px;color:#666">[${escapeXml(d.location.rack)} ${escapeXml(d.location.uPos || '')}]</font>` : '';
    const displayLabel = `${escapeXml(d.name)}${locHint}`;
    const style = `rounded=1;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=${meta.color};strokeWidth=2;fontSize=11;fontStyle=1;`;

    lines.push(
      `        <UserObject id="${escapeXml(cellId)}" label="${escapeXml(displayLabel)}" nettopoKind="device" nettopoName="${escapeXml(d.name)}" nettopoCategory="${escapeXml(d.category)}" nettopoRoom="${escapeXml(d.location.room)}" nettopoFloor="${escapeXml(d.location.floor)}" nettopoRack="${escapeXml(d.location.rack)}" nettopoUPos="${escapeXml(d.location.uPos)}" nettopoExternal="${d.isExternal ? '1' : '0'}" nettopoAsset="${escapeXml(JSON.stringify(d.asset || {}))}">`
    );
    lines.push(`          <mxCell style="${style}" vertex="1" parent="1">`);
    lines.push(
      `            <mxGeometry x="${d.canvas.x}" y="${d.canvas.y}" width="${d.canvas.width || 112}" height="${d.canvas.height || 78}" as="geometry" />`
    );
    lines.push(`          </mxCell>`);
    lines.push(`        </UserObject>`);
  }

  // 3. 连线
  const cableColorMap = new Map(project.settings.cableTypes.map((c) => [c.name, c]));
  for (const e of project.edges) {
    const cellId = `edge-${e.id}`;
    const first = e.links[0];
    const cfg = first ? cableColorMap.get(first.cableType) : undefined;
    const stroke = cfg?.color || '#64748b';
    const dashed = cfg?.dashed ? 'dashed=1;' : '';
    const sw = e.links.length > 1 ? 3 : 2;
    const label =
      e.links.length > 1
        ? `${e.label ? e.label + ' ' : ''}(×${e.links.length})`
        : first
        ? `${first.sourcePort || '?'} ↔ ${first.targetPort || '?'}`
        : '';

    const style = `edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;endArrow=none;strokeColor=${stroke};strokeWidth=${sw};${dashed}`;
    lines.push(
      `        <UserObject id="${escapeXml(cellId)}" label="${escapeXml(label)}" nettopoKind="edge" nettopoEdgeLabel="${escapeXml(e.label || '')}" nettopoLinks="${escapeXml(JSON.stringify(e.links))}">`
    );
    lines.push(
      `          <mxCell style="${style}" edge="1" parent="1" source="dev-${escapeXml(e.sourceDeviceId)}" target="dev-${escapeXml(e.targetDeviceId)}">`
    );
    lines.push(`            <mxGeometry relative="1" as="geometry" />`);
    lines.push(`          </mxCell>`);
    lines.push(`        </UserObject>`);
  }

  lines.push(`      </root>`);
  lines.push(`    </mxGraphModel>`);
  lines.push(`  </diagram>`);
  lines.push(`</mxfile>`);
  return lines.join('\n');
}

export function exportDrawioFile(project: Project) {
  const xml = buildDrawioXml(project);
  const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
  saveAs(blob, `${project.name}.drawio`);
}

export function parseDrawioXml(xmlText: string, fileName = '导入的draw.io拓扑'): Project {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const parseErr = doc.querySelector('parsererror');
  if (parseErr) {
    throw new Error('XML 格式解析失败，请确认文件为有效的未压缩 .drawio 文件');
  }

  const diagramEl = doc.querySelector('diagram');
  const projectName = diagramEl?.getAttribute('name') || fileName.replace(/\.drawio$/i, '');
  const rootEl = doc.querySelector('mxGraphModel > root');
  if (!rootEl) {
    throw new Error('未找到 mxGraphModel/root 节点（暂不支持压缩加密的 draw.io 文档，请在 draw.io 中关闭“压缩”后另存）');
  }

  const zones: ZoneGroup[] = [];
  const devices: DeviceNode[] = [];
  const edges: TopologyEdge[] = [];
  const cellIdToDeviceId = new Map<string, string>();

  const children = Array.from(rootEl.children);

  // 第一遍：收集节点与区域
  for (const el of children) {
    const isUserObj = el.tagName === 'UserObject' || el.tagName === 'object';
    const mxCell = isUserObj ? el.querySelector('mxCell') : el.tagName === 'mxCell' ? el : null;
    if (!mxCell) continue;

    const id = el.getAttribute('id') || uid('cell');
    if (id === '0' || id === '1') continue;

    const isVertex = mxCell.getAttribute('vertex') === '1';
    if (!isVertex) continue;

    const geom = mxCell.querySelector('mxGeometry');
    const x = Math.round(parseFloat(geom?.getAttribute('x') || '100'));
    const y = Math.round(parseFloat(geom?.getAttribute('y') || '100'));
    const width = Math.round(parseFloat(geom?.getAttribute('width') || '112'));
    const height = Math.round(parseFloat(geom?.getAttribute('height') || '78'));

    const kind = el.getAttribute('nettopoKind');
    const rawLabel = el.getAttribute('label') || mxCell.getAttribute('value') || '';

    if (kind === 'zone' || (!kind && width >= 250 && height >= 180 && (mxCell.getAttribute('style') || '').includes('dashed=1'))) {
      zones.push({
        id: uid('zone'),
        name: stripHtml(rawLabel) || '导入区域',
        x,
        y,
        width,
        height,
        color: el.getAttribute('nettopoColor') || 'rgba(230, 244, 255, 0.45)',
      });
      continue;
    }

    const devId = uid('dev');
    cellIdToDeviceId.set(id, devId);

    if (kind === 'device') {
      let asset = {};
      try {
        asset = JSON.parse(el.getAttribute('nettopoAsset') || '{}');
      } catch {
        asset = {};
      }
      const cat = (el.getAttribute('nettopoCategory') as DeviceCategory) || 'generic';
      devices.push({
        id: devId,
        name: el.getAttribute('nettopoName') || stripHtml(rawLabel) || '未命名设备',
        category: cat,
        isExternal: el.getAttribute('nettopoExternal') === '1',
        location: {
          room: el.getAttribute('nettopoRoom') || '',
          floor: el.getAttribute('nettopoFloor') || '',
          rack: el.getAttribute('nettopoRack') || '',
          uPos: el.getAttribute('nettopoUPos') || '',
        },
        asset,
        canvas: { x, y, width, height, placed: true },
      });
    } else {
      const name = stripHtml(rawLabel) || `设备_${devices.length + 1}`;
      const cat = inferCategoryFromLabel(name);
      devices.push({
        id: devId,
        name,
        category: cat,
        isExternal: cat === 'isp_cloud',
        location: { room: '网络间', floor: '4F', rack: '', uPos: '' },
        canvas: { x, y, width: Math.max(96, Math.min(width, 140)), height: Math.max(68, Math.min(height, 90)), placed: true },
      });
    }
  }

  // 第二遍：收集连线
  for (const el of children) {
    const isUserObj = el.tagName === 'UserObject' || el.tagName === 'object';
    const mxCell = isUserObj ? el.querySelector('mxCell') : el.tagName === 'mxCell' ? el : null;
    if (!mxCell) continue;

    if (mxCell.getAttribute('edge') !== '1') continue;
    const srcCell = mxCell.getAttribute('source') || '';
    const tgtCell = mxCell.getAttribute('target') || '';
    const srcDevId = cellIdToDeviceId.get(srcCell);
    const tgtDevId = cellIdToDeviceId.get(tgtCell);
    if (!srcDevId || !tgtDevId || srcDevId === tgtDevId) continue;

    let links: PhysicalLink[] = [];
    const linksJson = el.getAttribute('nettopoLinks');
    if (linksJson) {
      try {
        links = JSON.parse(linksJson);
      } catch {
        links = [];
      }
    }
    if (links.length === 0) {
      links = [
        {
          id: uid('lnk'),
          sourcePort: '',
          targetPort: '',
          portType: '10G多模',
          cableType: '光纤',
          length: 3,
        },
      ];
    }

    edges.push({
      id: uid('edge'),
      sourceDeviceId: srcDevId,
      targetDeviceId: tgtDevId,
      label: el.getAttribute('nettopoEdgeLabel') || undefined,
      links,
    });
  }

  return {
    id: uid('proj'),
    name: projectName,
    updatedAt: Date.now(),
    zones,
    devices,
    edges,
    settings: structuredClone(DEFAULT_SETTINGS),
  };
}
