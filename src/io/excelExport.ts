import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { DeviceNode, ExportColumnConfig, Project } from '../types';
import { DEVICE_CATEGORY_META } from '../core/defaults';
import { buildRackGroups } from '../core/rackParser';

interface LinkExportRow {
  index: number;
  sourceRoom: string;
  sourceFloor: string;
  sourceRack: string;
  sourceUPos: string;
  sourceName: string;
  portType: string;
  sourcePort: string;
  targetRoom: string;
  targetFloor: string;
  targetRack: string;
  targetUPos: string;
  targetName: string;
  targetPort: string;
  cableLength: number | string;
  cableType: string;
  cableNo: string;
  remark: string;
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

function styleHeaderCell(cell: ExcelJS.Cell, bgArgb = 'FF1E3A8A', fgArgb = 'FFFFFFFF') {
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
  cell.font = { bold: true, color: { argb: fgArgb }, size: 10, name: '微软雅黑' };
  cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  cell.border = THIN_BORDER;
}

function styleDataCell(cell: ExcelJS.Cell, center = false) {
  cell.font = { size: 10, name: '微软雅黑', color: { argb: 'FF1E293B' } };
  cell.alignment = { vertical: 'middle', horizontal: center ? 'center' : 'left', wrapText: true };
  cell.border = THIN_BORDER;
}

function shortenDeviceName(name: string): string {
  return name.replace(/^[^_]+_/, '').slice(0, 22);
}

function formatCableLabel(
  template: string,
  dev: DeviceNode | undefined,
  port: string
): string {
  const rack = dev?.location.rack || '-';
  const uPos = dev?.location.uPos || '-';
  const name = dev?.name || '-';
  const shortName = shortenDeviceName(name);
  return template
    .replace(/\{rack\}/g, rack)
    .replace(/\{uPos\}/g, uPos)
    .replace(/\{name\}/g, name)
    .replace(/\{shortName\}/g, shortName)
    .replace(/\{port\}/g, port || '-');
}

export async function exportWiringWorkbook(project: Project) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'NetTopo Studio';
  wb.created = new Date();

  const devMap = new Map(project.devices.map((d) => [d.id, d]));

  // 构造并排序连线行（按本端设备名 + 端口号自然序）
  const rawRows: LinkExportRow[] = [];
  for (const edge of project.edges) {
    const src = devMap.get(edge.sourceDeviceId);
    const tgt = devMap.get(edge.targetDeviceId);
    for (const lnk of edge.links) {
      rawRows.push({
        index: 0,
        sourceRoom: src?.location.room ?? '',
        sourceFloor: src?.location.floor ?? '',
        sourceRack: src?.location.rack ?? '',
        sourceUPos: src?.location.uPos ?? '',
        sourceName: src?.name ?? '',
        portType: lnk.portType,
        sourcePort: lnk.sourcePort,
        targetRoom: tgt?.location.room ?? '',
        targetFloor: tgt?.location.floor ?? '',
        targetRack: tgt?.location.rack ?? '',
        targetUPos: tgt?.location.uPos ?? '',
        targetName: tgt?.name ?? '',
        targetPort: lnk.targetPort,
        cableLength: lnk.length,
        cableType: lnk.cableType,
        cableNo: lnk.cableNo ?? '',
        remark: lnk.remark ?? '',
      });
    }
  }

  rawRows.sort((a, b) => {
    const cmpDev = a.sourceName.localeCompare(b.sourceName, 'zh-CN', { numeric: true });
    if (cmpDev !== 0) return cmpDev;
    return a.sourcePort.localeCompare(b.sourcePort, 'zh-CN', { numeric: true });
  });
  rawRows.forEach((r, i) => {
    r.index = i + 1;
  });

  // =========================================================================
  // Sheet 1: 1、设备连线表（精确对标参考文件 8、设备连线表）
  // =========================================================================
  const wsLinks = wb.addWorksheet('1、设备连线表', {
    views: [{ state: 'frozen', ySplit: 2 }],
  });

  const enabledCols: ExportColumnConfig[] = project.settings.exportColumns.filter(
    (c) => c.enabled
  );

  // 第 1 行：一级分组表头；第 2 行：二级字段表头
  const groupLabels: Record<ExportColumnConfig['group'], string> = {
    index: '序号',
    source: '本端',
    target: '对端',
    cable: '线缆',
    extra: '扩展',
  };

  enabledCols.forEach((col, i) => {
    const colIdx = i + 1;
    const c1 = wsLinks.getCell(1, colIdx);
    const c2 = wsLinks.getCell(2, colIdx);
    c1.value = groupLabels[col.group];
    c2.value = col.title;

    const bg =
      col.group === 'source'
        ? 'FF1D4ED8'
        : col.group === 'target'
        ? 'FF047857'
        : col.group === 'cable'
        ? 'FFB45309'
        : 'FF334155';
    styleHeaderCell(c1, bg);
    styleHeaderCell(c2, 'FF334155');
  });

  // 合并一级表头连续同组列（或纵向合并序号）
  let startIdx = 1;
  while (startIdx <= enabledCols.length) {
    const grp = enabledCols[startIdx - 1].group;
    let endIdx = startIdx;
    while (endIdx < enabledCols.length && enabledCols[endIdx].group === grp) {
      endIdx++;
    }
    if (grp === 'index' && startIdx === endIdx) {
      wsLinks.mergeCells(1, startIdx, 2, startIdx);
    } else if (endIdx > startIdx) {
      wsLinks.mergeCells(1, startIdx, 1, endIdx);
    }
    startIdx = endIdx + 1;
  }

  wsLinks.getRow(1).height = 24;
  wsLinks.getRow(2).height = 22;

  rawRows.forEach((r, rIdx) => {
    const rowNum = rIdx + 3;
    const row = wsLinks.getRow(rowNum);
    row.height = 20;
    enabledCols.forEach((col, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      const val = r[col.key as keyof LinkExportRow];
      cell.value = val as ExcelJS.CellValue;
      const isCenter =
        col.key === 'index' ||
        col.key.endsWith('Room') ||
        col.key.endsWith('Floor') ||
        col.key.endsWith('Rack') ||
        col.key.endsWith('UPos') ||
        col.key === 'cableLength' ||
        col.key === 'cableType';
      styleDataCell(cell, isCenter);
    });
  });

  // 自动列宽
  const colWidths: Record<string, number> = {
    index: 7,
    sourceRoom: 10,
    sourceFloor: 8,
    sourceRack: 10,
    sourceUPos: 11,
    sourceName: 34,
    portType: 12,
    sourcePort: 15,
    targetRoom: 10,
    targetFloor: 8,
    targetRack: 10,
    targetUPos: 11,
    targetName: 34,
    targetPort: 15,
    cableLength: 9,
    cableType: 10,
    cableNo: 14,
    remark: 20,
  };
  enabledCols.forEach((col, i) => {
    wsLinks.getColumn(i + 1).width = colWidths[col.key] ?? 14;
  });

  // =========================================================================
  // Sheet 2: 2、设备清单
  // =========================================================================
  const wsDevs = wb.addWorksheet('2、设备清单', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  const devHeaders = [
    '序号',
    '设备名称',
    '设备类型',
    '外部节点',
    '品牌',
    '型号',
    '序列号',
    '机房',
    '楼层',
    '机柜',
    'U位',
    '管理地址',
    '备注',
  ];
  devHeaders.forEach((h, i) => {
    const c = wsDevs.getCell(1, i + 1);
    c.value = h;
    styleHeaderCell(c, 'FF1E3A8A');
  });
  wsDevs.getRow(1).height = 24;

  project.devices.forEach((d, idx) => {
    const row = wsDevs.getRow(idx + 2);
    row.height = 20;
    const vals = [
      idx + 1,
      d.name,
      DEVICE_CATEGORY_META[d.category]?.label ?? d.category,
      d.isExternal ? '是' : '否',
      d.asset?.brand ?? '',
      d.asset?.model ?? '',
      d.asset?.serialNumber ?? '',
      d.location.room,
      d.location.floor,
      d.location.rack,
      d.location.uPos,
      d.asset?.mgmtIp ?? '',
      d.asset?.remark ?? '',
    ];
    vals.forEach((v, ci) => {
      const c = row.getCell(ci + 1);
      c.value = v;
      styleDataCell(c, ci === 0 || ci === 3 || (ci >= 7 && ci <= 10));
    });
  });
  [7, 34, 14, 10, 12, 22, 22, 10, 8, 10, 11, 16, 16].forEach((w, i) => {
    wsDevs.getColumn(i + 1).width = w;
  });

  // =========================================================================
  // Sheet 3: 3、线缆标签【自动输出】
  // =========================================================================
  const wsLabels = wb.addWorksheet('3、线缆标签【自动输出】', {
    views: [{ state: 'frozen', ySplit: 2 }],
  });
  wsLabels.getCell('A1').value = '序号';
  wsLabels.getCell('B1').value = 'A端标签';
  wsLabels.getCell('D1').value = 'B端标签';
  wsLabels.mergeCells('A1:A2');
  wsLabels.mergeCells('B1:C1');
  wsLabels.mergeCells('D1:E1');
  wsLabels.getCell('B2').value = '本端【Fr：】';
  wsLabels.getCell('C2').value = '对端【To：】';
  wsLabels.getCell('D2').value = '本端【Fr：】';
  wsLabels.getCell('E2').value = '对端【To：】';
  ['A1', 'B1', 'D1'].forEach((addr) => styleHeaderCell(wsLabels.getCell(addr), 'FF1E3A8A'));
  ['B2', 'C2', 'D2', 'E2'].forEach((addr) => styleHeaderCell(wsLabels.getCell(addr), 'FF334155'));

  const tpl = project.settings.cableLabelFormat || '{rack}-{uPos}-{shortName}-{port}';
  let labelIdx = 1;
  for (const edge of project.edges) {
    const src = devMap.get(edge.sourceDeviceId);
    const tgt = devMap.get(edge.targetDeviceId);
    for (const lnk of edge.links) {
      const rNum = labelIdx + 2;
      const row = wsLabels.getRow(rNum);
      const aStr = formatCableLabel(tpl, src, lnk.sourcePort);
      const bStr = formatCableLabel(tpl, tgt, lnk.targetPort);
      const vals = [labelIdx, `Fr：${aStr}`, `To：${bStr}`, `Fr：${bStr}`, `To：${aStr}`];
      vals.forEach((v, ci) => {
        const c = row.getCell(ci + 1);
        c.value = v;
        styleDataCell(c, ci === 0);
      });
      labelIdx++;
    }
  }
  [8, 38, 38, 38, 38].forEach((w, i) => {
    wsLabels.getColumn(i + 1).width = w;
  });

  // =========================================================================
  // Sheet 4: 4、线缆及光模块统计表
  // =========================================================================
  const wsStats = wb.addWorksheet('4、线缆及光模块统计表');

  // 统计光模块/端口类型需求
  const moduleCounts = new Map<string, number>();
  const cableCounts = new Map<string, { cableType: string; length: string; count: number }>();

  for (const edge of project.edges) {
    const src = devMap.get(edge.sourceDeviceId);
    const tgt = devMap.get(edge.targetDeviceId);
    const endsOwned = (src?.isExternal ? 0 : 1) + (tgt?.isExternal ? 0 : 1);

    for (const lnk of edge.links) {
      const pt = lnk.portType || '未指定';
      if (!pt.includes('电') && !pt.toLowerCase().includes('console')) {
        moduleCounts.set(pt, (moduleCounts.get(pt) ?? 0) + endsOwned);
      }
      const lenStr = String(lnk.length || '未填');
      const key = `${lnk.cableType}::${lenStr}`;
      const prev = cableCounts.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        cableCounts.set(key, { cableType: lnk.cableType || '未指定', length: lenStr, count: 1 });
      }
    }
  }

  wsStats.getCell('A1').value = '一、光模块需求统计（按本方设备端数计）';
  wsStats.mergeCells('A1:C1');
  styleHeaderCell(wsStats.getCell('A1'), 'FF1E3A8A');

  ['端口/光模块类型', '需求数量(个)', '建议含10%备品(个)'].forEach((h, i) => {
    const c = wsStats.getCell(2, i + 1);
    c.value = h;
    styleHeaderCell(c, 'FF334155');
  });

  let statRow = 3;
  for (const [pt, cnt] of moduleCounts.entries()) {
    const row = wsStats.getRow(statRow++);
    [pt, cnt, Math.ceil(cnt * 1.1)].forEach((v, i) => {
      const c = row.getCell(i + 1);
      c.value = v;
      styleDataCell(c, i > 0);
    });
  }
  if (moduleCounts.size === 0) {
    wsStats.getCell(statRow, 1).value = '暂无光模块需求';
    styleDataCell(wsStats.getCell(statRow, 1));
    statRow++;
  }

  statRow += 1;
  wsStats.getCell(statRow, 1).value = '二、线缆耗材统计（按类型与长度）';
  wsStats.mergeCells(statRow, 1, statRow, 4);
  styleHeaderCell(wsStats.getCell(statRow, 1), 'FF047857');
  statRow++;

  ['线缆类型', '长度(米)', '需求根数', '建议含10%备品(根)'].forEach((h, i) => {
    const c = wsStats.getCell(statRow, i + 1);
    c.value = h;
    styleHeaderCell(c, 'FF334155');
  });
  statRow++;

  const sortedCables = Array.from(cableCounts.values()).sort((a, b) => {
    const cmp = a.cableType.localeCompare(b.cableType, 'zh-CN');
    if (cmp !== 0) return cmp;
    return Number(a.length) - Number(b.length);
  });

  for (const item of sortedCables) {
    const row = wsStats.getRow(statRow++);
    [item.cableType, item.length, item.count, Math.ceil(item.count * 1.1)].forEach((v, i) => {
      const c = row.getCell(i + 1);
      c.value = v;
      styleDataCell(c, i > 0);
    });
  }

  [24, 16, 16, 20].forEach((w, i) => {
    wsStats.getColumn(i + 1).width = w;
  });

  // =========================================================================
  // Sheet 5: 5、设备上架表（对标参考文件 4、设备上架表）
  // =========================================================================
  const { racks } = buildRackGroups(project.devices, project.settings.rackHeights);
  if (racks.length > 0) {
    const wsRack = wb.addWorksheet('5、设备上架表', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    wsRack.getRow(1).height = 24;

    racks.forEach((rack, rIdx) => {
      const baseCol = rIdx * 7 + 1; // 每个机柜 6 列 + 1 空列分隔
      const headers = [
        'U',
        `${rack.room} ${rack.rack}`,
        'SN',
        '设备高度',
        '结束U位',
        '开始U位',
      ];
      headers.forEach((h, offset) => {
        const c = wsRack.getCell(1, baseCol + offset);
        c.value = h;
        styleHeaderCell(c, offset === 1 ? 'FF1E3A8A' : 'FF334155');
      });

      // 绘制 U 位行（从 totalU 到 1U）
      for (let u = rack.totalU; u >= 1; u--) {
        const rowNum = rack.totalU - u + 2;
        wsRack.getRow(rowNum).height = 19;
        const uCell = wsRack.getCell(rowNum, baseCol);
        uCell.value = u;
        styleDataCell(uCell, true);
        for (let offset = 1; offset <= 5; offset++) {
          styleDataCell(wsRack.getCell(rowNum, baseCol + offset), offset !== 1);
        }
      }

      // 填充上架设备并合并多 U 单元格
      for (const item of rack.items) {
        const { device, parsed } = item;
        const clampedEnd = Math.min(parsed.endU, rack.totalU);
        const clampedStart = Math.max(parsed.startU, 1);
        const topRow = rack.totalU - clampedEnd + 2;
        const bottomRow = rack.totalU - clampedStart + 2;

        const nameCell = wsRack.getCell(topRow, baseCol + 1);
        nameCell.value = device.name;
        nameCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
        nameCell.font = { size: 10, bold: true, name: '微软雅黑', color: { argb: 'FF0F172A' } };

        wsRack.getCell(topRow, baseCol + 2).value = device.asset?.serialNumber ?? '';
        wsRack.getCell(topRow, baseCol + 3).value = parsed.heightU;
        wsRack.getCell(topRow, baseCol + 4).value = parsed.endU;
        wsRack.getCell(topRow, baseCol + 5).value = parsed.startU;

        if (bottomRow > topRow) {
          for (let offset = 1; offset <= 5; offset++) {
            wsRack.mergeCells(topRow, baseCol + offset, bottomRow, baseCol + offset);
          }
        }
      }

      wsRack.getColumn(baseCol).width = 5;
      wsRack.getColumn(baseCol + 1).width = 32;
      wsRack.getColumn(baseCol + 2).width = 20;
      wsRack.getColumn(baseCol + 3).width = 9;
      wsRack.getColumn(baseCol + 4).width = 9;
      wsRack.getColumn(baseCol + 5).width = 9;
      wsRack.getColumn(baseCol + 6).width = 3;
    });
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveAs(blob, `${project.name}-设备连线与布线表.xlsx`);
}

/**
 * 导出完整 12-Sheet 工程设计文件（对标参考设计文件全套工作流）
 */
export async function exportFullDesignWorkbook(
  project: Project,
  opts: { includePasswords?: boolean } = {}
) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'NetTopo Studio';
  wb.created = new Date();
  const devMap = new Map(project.devices.map((d) => [d.id, d]));

  // 1、硬件清单
  const wsHw = wb.addWorksheet('1、硬件清单', { views: [{ state: 'frozen', ySplit: 1 }] });
  ['序号', '设备类型', '厂商', '型号', '配置', '数量', '备注'].forEach((h, i) => {
    const c = wsHw.getCell(1, i + 1);
    c.value = h;
    styleHeaderCell(c, 'FF1E3A8A');
  });
  (project.hardwareItems ?? []).forEach((h, idx) => {
    const row = wsHw.getRow(idx + 2);
    [idx + 1, h.deviceType, h.brand, h.model, h.spec, h.quantity, h.remark ?? ''].forEach(
      (v, ci) => {
        const c = row.getCell(ci + 1);
        c.value = v;
        styleDataCell(c, ci === 0 || ci === 5);
      }
    );
  });
  [7, 14, 14, 24, 48, 8, 14].forEach((w, i) => (wsHw.getColumn(i + 1).width = w));

  // 2、设备清单【基线】
  const wsDev = wb.addWorksheet('2、设备清单【基线】', { views: [{ state: 'frozen', ySplit: 1 }] });
  ['序号', '设备名称', '所属区域', '品牌', '型号', '序列号', '机房', '楼层', '机柜', 'U位', '设备类型', '管理地址', '备注'].forEach(
    (h, i) => {
      const c = wsDev.getCell(1, i + 1);
      c.value = h;
      styleHeaderCell(c, 'FF1E3A8A');
    }
  );
  project.devices.forEach((d, idx) => {
    const row = wsDev.getRow(idx + 2);
    [
      idx + 1,
      d.name,
      d.asset?.zoneName ?? '',
      d.asset?.brand ?? '',
      d.asset?.model ?? '',
      d.asset?.serialNumber ?? '',
      d.location.room,
      d.location.floor,
      d.location.rack,
      d.location.uPos,
      DEVICE_CATEGORY_META[d.category]?.label ?? d.category,
      d.asset?.mgmtIp ?? '',
      d.asset?.remark ?? '',
    ].forEach((v, ci) => {
      const c = row.getCell(ci + 1);
      c.value = v;
      styleDataCell(c, ci === 0 || (ci >= 6 && ci <= 9));
    });
  });
  [7, 34, 12, 12, 22, 22, 10, 8, 10, 10, 14, 16, 14].forEach(
    (w, i) => (wsDev.getColumn(i + 1).width = w)
  );

  // 3、机房平面图
  const wsFloor = wb.addWorksheet('3、机房平面图');
  ['机房', '楼层', '列', '机柜', '总U数'].forEach((h, i) => {
    const c = wsFloor.getCell(1, i + 1);
    c.value = h;
    styleHeaderCell(c, 'FF1E3A8A');
  });
  (project.floorPlanRacks ?? []).forEach((r, idx) => {
    const row = wsFloor.getRow(idx + 2);
    [r.room, r.floor, r.rowLabel, r.rackName, r.totalU].forEach((v, ci) => {
      const c = row.getCell(ci + 1);
      c.value = v;
      styleDataCell(c, true);
    });
  });
  [14, 10, 12, 14, 10].forEach((w, i) => (wsFloor.getColumn(i + 1).width = w));

  // 4、设备上架表
  const { racks } = buildRackGroups(project.devices, project.settings.rackHeights);
  const wsRack = wb.addWorksheet('4、设备上架表', { views: [{ state: 'frozen', ySplit: 1 }] });
  racks.forEach((rack, rIdx) => {
    const baseCol = rIdx * 7 + 1;
    ['U', `${rack.room} ${rack.rack}`, 'SN', '设备高度', '结束U位', '开始U位'].forEach(
      (h, offset) => {
        const c = wsRack.getCell(1, baseCol + offset);
        c.value = h;
        styleHeaderCell(c, offset === 1 ? 'FF1E3A8A' : 'FF334155');
      }
    );
    for (let u = rack.totalU; u >= 1; u--) {
      const rowNum = rack.totalU - u + 2;
      const uCell = wsRack.getCell(rowNum, baseCol);
      uCell.value = u;
      styleDataCell(uCell, true);
      for (let offset = 1; offset <= 5; offset++) {
        styleDataCell(wsRack.getCell(rowNum, baseCol + offset), offset !== 1);
      }
    }
    for (const item of rack.items) {
      const { device, parsed } = item;
      const topRow = rack.totalU - Math.min(parsed.endU, rack.totalU) + 2;
      const bottomRow = rack.totalU - Math.max(parsed.startU, 1) + 2;
      const nameCell = wsRack.getCell(topRow, baseCol + 1);
      nameCell.value = device.name;
      nameCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
      wsRack.getCell(topRow, baseCol + 2).value = device.asset?.serialNumber ?? '';
      wsRack.getCell(topRow, baseCol + 3).value = parsed.heightU;
      wsRack.getCell(topRow, baseCol + 4).value = parsed.endU;
      wsRack.getCell(topRow, baseCol + 5).value = parsed.startU;
      if (bottomRow > topRow) {
        for (let offset = 1; offset <= 5; offset++) {
          wsRack.mergeCells(topRow, baseCol + offset, bottomRow, baseCol + offset);
        }
      }
    }
    wsRack.getColumn(baseCol).width = 5;
    wsRack.getColumn(baseCol + 1).width = 32;
    wsRack.getColumn(baseCol + 2).width = 20;
    wsRack.getColumn(baseCol + 3).width = 9;
    wsRack.getColumn(baseCol + 4).width = 9;
    wsRack.getColumn(baseCol + 5).width = 9;
    wsRack.getColumn(baseCol + 6).width = 3;
  });

  // 5、VLAN规划
  const wsVlan = wb.addWorksheet('5、VLAN规划', { views: [{ state: 'frozen', ySplit: 1 }] });
  ['用途', 'IPv4网段/掩码', 'IPv4网关', 'VLAN ID', '应用类型', 'IPv6网段/掩码', 'IPv6网关', '区域'].forEach(
    (h, i) => {
      const c = wsVlan.getCell(1, i + 1);
      c.value = h;
      styleHeaderCell(c, 'FF1E3A8A');
    }
  );
  (project.vlanPlans ?? []).forEach((v, idx) => {
    const row = wsVlan.getRow(idx + 2);
    [v.purpose, v.ipv4Cidr, v.ipv4Gateway, v.vlanId, v.appType, v.ipv6Cidr, v.ipv6Gateway, v.zone].forEach(
      (val, ci) => {
        const c = row.getCell(ci + 1);
        c.value = val;
        styleDataCell(c, ci === 3);
      }
    );
  });
  [16, 18, 16, 12, 12, 22, 22, 14].forEach((w, i) => (wsVlan.getColumn(i + 1).width = w));

  // 6、IP地址规划
  const wsIp = wb.addWorksheet('6、IP地址规划', { views: [{ state: 'frozen', ySplit: 1 }] });
  ['网络区域', '本端设备名', '管理地址', '本端物理接口', '本端聚合组号', '本端IP地址（放行VLAN）', '对端设备名', '对端物理接口', '对端聚合组号', '对端IP地址（放行VLAN）'].forEach(
    (h, i) => {
      const c = wsIp.getCell(1, i + 1);
      c.value = h;
      styleHeaderCell(c, 'FF1E3A8A');
    }
  );
  let ipRowIdx = 2;
  for (const edge of project.edges) {
    const sDev = devMap.get(edge.sourceDeviceId);
    const tDev = devMap.get(edge.targetDeviceId);
    for (const lnk of edge.links) {
      const ext = project.ipLinkExts?.[lnk.id] ?? {};
      const row = wsIp.getRow(ipRowIdx++);
      [
        ext.zoneName ?? sDev?.asset?.zoneName ?? '',
        sDev?.name ?? '',
        sDev?.asset?.mgmtIp ?? '',
        lnk.sourcePort,
        ext.sourceAgg ?? '',
        ext.sourceIp ?? '',
        tDev?.name ?? '',
        lnk.targetPort,
        ext.targetAgg ?? '',
        ext.targetIp ?? '',
      ].forEach((val, ci) => {
        const c = row.getCell(ci + 1);
        c.value = val;
        styleDataCell(c, ci === 4 || ci === 8);
      });
    }
  }
  [14, 30, 15, 14, 12, 24, 30, 14, 12, 24].forEach((w, i) => (wsIp.getColumn(i + 1).width = w));

  // 7、设备连线表（复用二级表头）
  const wsLinks = wb.addWorksheet('7、设备连线表', { views: [{ state: 'frozen', ySplit: 2 }] });
  const enabledCols = project.settings.exportColumns.filter((c) => c.enabled);
  const groupLabels: Record<ExportColumnConfig['group'], string> = {
    index: '序号',
    source: '本端',
    target: '对端',
    cable: '线缆',
    extra: '扩展',
  };
  enabledCols.forEach((col, i) => {
    const c1 = wsLinks.getCell(1, i + 1);
    const c2 = wsLinks.getCell(2, i + 1);
    c1.value = groupLabels[col.group];
    c2.value = col.title;
    styleHeaderCell(c1, 'FF1E3A8A');
    styleHeaderCell(c2, 'FF334155');
  });
  let lnkRow = 3;
  let lnkSeq = 1;
  for (const edge of project.edges) {
    const src = devMap.get(edge.sourceDeviceId);
    const tgt = devMap.get(edge.targetDeviceId);
    for (const lnk of edge.links) {
      const r: Record<string, string | number> = {
        index: lnkSeq++,
        sourceRoom: src?.location.room ?? '',
        sourceFloor: src?.location.floor ?? '',
        sourceRack: src?.location.rack ?? '',
        sourceUPos: src?.location.uPos ?? '',
        sourceName: src?.name ?? '',
        portType: lnk.portType,
        sourcePort: lnk.sourcePort,
        targetRoom: tgt?.location.room ?? '',
        targetFloor: tgt?.location.floor ?? '',
        targetRack: tgt?.location.rack ?? '',
        targetUPos: tgt?.location.uPos ?? '',
        targetName: tgt?.name ?? '',
        targetPort: lnk.targetPort,
        cableLength: lnk.length,
        cableType: lnk.cableType,
        cableNo: lnk.cableNo ?? '',
        remark: lnk.remark ?? '',
      };
      const row = wsLinks.getRow(lnkRow++);
      enabledCols.forEach((col, ci) => {
        const c = row.getCell(ci + 1);
        c.value = r[col.key] ?? '';
        styleDataCell(c, ci === 0);
      });
    }
  }
  enabledCols.forEach((_, i) => (wsLinks.getColumn(i + 1).width = 16));

  // 8、线缆标签【自动输出】
  const wsCabLbl = wb.addWorksheet('8、线缆标签【自动输出】', { views: [{ state: 'frozen', ySplit: 1 }] });
  ['序号', 'A端本端【Fr：】', 'A端对端【To：】', 'B端本端【Fr：】', 'B端对端【To：】'].forEach(
    (h, i) => {
      const c = wsCabLbl.getCell(1, i + 1);
      c.value = h;
      styleHeaderCell(c, 'FF1E3A8A');
    }
  );
  const tpl = project.settings.cableLabelFormat || '{rack}-{uPos}-{shortName}-{port}';
  let clIdx = 1;
  for (const edge of project.edges) {
    const src = devMap.get(edge.sourceDeviceId);
    const tgt = devMap.get(edge.targetDeviceId);
    for (const lnk of edge.links) {
      const aStr = formatCableLabel(tpl, src, lnk.sourcePort);
      const bStr = formatCableLabel(tpl, tgt, lnk.targetPort);
      const row = wsCabLbl.getRow(clIdx + 1);
      [clIdx++, `Fr：${aStr}`, `To：${bStr}`, `Fr：${bStr}`, `To：${aStr}`].forEach((v, ci) => {
        const c = row.getCell(ci + 1);
        c.value = v;
        styleDataCell(c, ci === 0);
      });
    }
  }
  [8, 38, 38, 38, 38].forEach((w, i) => (wsCabLbl.getColumn(i + 1).width = w));

  // 9、设备登录信息
  const wsLogin = wb.addWorksheet('9、设备登录信息', { views: [{ state: 'frozen', ySplit: 1 }] });
  ['设备名称', '设备类型', 'Console口密码', '带内管理地址', '账号密码'].forEach((h, i) => {
    const c = wsLogin.getCell(1, i + 1);
    c.value = h;
    styleHeaderCell(c, 'FF1E3A8A');
  });
  project.devices
    .filter((d) => !d.isExternal)
    .forEach((d, idx) => {
      const info = project.deviceLogins?.[d.id];
      const row = wsLogin.getRow(idx + 2);
      [
        d.name,
        DEVICE_CATEGORY_META[d.category]?.label ?? d.category,
        opts.includePasswords ? info?.consolePassword ?? '' : info?.consolePassword ? '******' : '',
        d.asset?.mgmtIp ?? '',
        opts.includePasswords ? info?.accountInfo ?? '' : info?.accountInfo ? '******' : '',
      ].forEach((v, ci) => {
        const c = row.getCell(ci + 1);
        c.value = v;
        styleDataCell(c);
      });
    });
  [34, 14, 18, 18, 28].forEach((w, i) => (wsLogin.getColumn(i + 1).width = w));

  // 10、设备标签及电源标签
  const wsDevLbl = wb.addWorksheet('10、设备标签及电源标签', { views: [{ state: 'frozen', ySplit: 1 }] });
  ['序号', '设备名称', '安装位置', '品牌', '型号', '序列号', '管理地址', 'PSU1', 'PSU2'].forEach(
    (h, i) => {
      const c = wsDevLbl.getCell(1, i + 1);
      c.value = h;
      styleHeaderCell(c, 'FF1E3A8A');
    }
  );
  project.devices
    .filter((d) => !d.isExternal)
    .forEach((d, idx) => {
      const row = wsDevLbl.getRow(idx + 2);
      [
        idx + 1,
        d.name,
        `${d.location.room} ${d.location.rack}[${d.location.uPos || '-'}]`,
        d.asset?.brand ?? '',
        d.asset?.model ?? '',
        d.asset?.serialNumber ?? '',
        d.asset?.mgmtIp ?? '',
        `${d.name}_PSU1`,
        `${d.name}_PSU2`,
      ].forEach((v, ci) => {
        const c = row.getCell(ci + 1);
        c.value = v;
        styleDataCell(c, ci === 0);
      });
    });
  [7, 32, 24, 12, 22, 20, 16, 30, 30].forEach((w, i) => (wsDevLbl.getColumn(i + 1).width = w));

  // 11、耗材
  const wsCons = wb.addWorksheet('11、耗材');
  ['类型', '品牌型号及规格', '数量[个/盒/卷]', '备注'].forEach((h, i) => {
    const c = wsCons.getCell(1, i + 1);
    c.value = h;
    styleHeaderCell(c, 'FF1E3A8A');
  });
  (project.consumables ?? []).forEach((item, idx) => {
    const row = wsCons.getRow(idx + 2);
    [item.type, item.spec, item.quantity, item.remark ?? ''].forEach((v, ci) => {
      const c = row.getCell(ci + 1);
      c.value = v;
      styleDataCell(c, ci === 2);
    });
  });
  [22, 34, 16, 24].forEach((w, i) => (wsCons.getColumn(i + 1).width = w));

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveAs(blob, `${project.name}-完整工程设计文件.xlsx`);
}
