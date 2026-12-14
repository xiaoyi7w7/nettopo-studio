import ExcelJS from 'exceljs';
import { DeviceCategory, DeviceNode } from '../types';
import { uid } from '../store/useProjectStore';

export interface ParsedSheetPreview {
  sheetNames: string[];
  selectedSheet: string;
  headers: string[];
  rows: Record<string, string>[];
}

export interface ColumnMapping {
  name: string;
  category?: string;
  room?: string;
  floor?: string;
  rack?: string;
  uPos?: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  mgmtIp?: string;
  remark?: string;
}

function cellToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') {
    if ('result' in val && val.result !== undefined) return String(val.result);
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((t) => t.text).join('');
    }
    if ('text' in val && typeof val.text === 'string') return val.text;
  }
  return String(val).trim();
}

export async function readExcelSheetPreview(
  file: File,
  preferredSheetName?: string
): Promise<ParsedSheetPreview> {
  const buf = await file.arrayBuffer();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);

  const sheetNames = wb.worksheets.map((ws) => ws.name);
  const selectedSheet =
    preferredSheetName && sheetNames.includes(preferredSheetName)
      ? preferredSheetName
      : sheetNames.find((n) => n.includes('设备清单')) || sheetNames[0];

  const ws = wb.getWorksheet(selectedSheet);
  if (!ws) {
    return { sheetNames, selectedSheet, headers: [], rows: [] };
  }

  // 自动寻找表头行（包含“设备名称”或“设备名”的行，找不到则取第一非空行）
  let headerRowIdx = 1;
  for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
    const row = ws.getRow(r);
    const texts: string[] = [];
    row.eachCell((cell) => texts.push(cellToString(cell.value)));
    if (texts.some((t) => t.includes('设备名称') || t === '设备名')) {
      headerRowIdx = r;
      break;
    }
  }

  const headerRow = ws.getRow(headerRowIdx);
  const colToHeader = new Map<number, string>();
  const headers: string[] = [];
  headerRow.eachCell((cell, colNumber) => {
    const text = cellToString(cell.value) || `列${colNumber}`;
    colToHeader.set(colNumber, text);
    headers.push(text);
  });

  const rows: Record<string, string>[] = [];
  for (let r = headerRowIdx + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const record: Record<string, string> = {};
    let hasValue = false;
    colToHeader.forEach((hName, colNum) => {
      const v = cellToString(row.getCell(colNum).value);
      if (v) hasValue = true;
      record[hName] = v;
    });
    if (hasValue) rows.push(record);
  }

  return { sheetNames, selectedSheet, headers, rows };
}

export function guessColumnMapping(headers: string[]): ColumnMapping {
  const find = (keywords: string[]) =>
    headers.find((h) => keywords.some((kw) => h.includes(kw)));

  return {
    name: find(['设备名称', '设备名', '名称']) || headers[0] || '',
    category: find(['设备类型', '类型']),
    room: find(['机房']),
    floor: find(['楼层']),
    rack: find(['机柜']),
    uPos: find(['U位', 'u位']),
    brand: find(['品牌']),
    model: find(['型号']),
    serialNumber: find(['序列号', 'SN']),
    mgmtIp: find(['管理地址', '管理IP', 'IP']),
    remark: find(['备注']),
  };
}

function inferCategory(typeText: string, nameText: string): DeviceCategory {
  const combined = `${typeText} ${nameText}`.toLowerCase();
  if (combined.includes('核心') && combined.includes('交换')) return 'core_switch';
  if (combined.includes('交换机') || combined.includes('switch')) return 'switch';
  if (combined.includes('防火墙') || combined.includes('fw')) return 'firewall';
  if (combined.includes('负载') || combined.includes('adx') || combined.includes('f5')) return 'lb';
  if (combined.includes('路由') || combined.includes('router')) return 'router';
  if (combined.includes('服务器') || combined.includes('server')) return 'server';
  if (combined.includes('运营商') || combined.includes('电信') || combined.includes('联通') || combined.includes('移动'))
    return 'isp_cloud';
  if (combined.includes('安全') || combined.includes('waf') || combined.includes('ips') || combined.includes('堡垒'))
    return 'security';
  return 'generic';
}

export function convertRowsToDevices(
  rows: Record<string, string>[],
  mapping: ColumnMapping
): DeviceNode[] {
  const result: DeviceNode[] = [];
  for (const r of rows) {
    const name = (r[mapping.name] || '').trim();
    if (!name) continue;
    const catText = mapping.category ? r[mapping.category] || '' : '';
    const category = inferCategory(catText, name);
    result.push({
      id: uid('dev'),
      name,
      category,
      isExternal: category === 'isp_cloud',
      location: {
        room: mapping.room ? r[mapping.room] || '' : '',
        floor: mapping.floor ? r[mapping.floor] || '' : '',
        rack: mapping.rack ? r[mapping.rack] || '' : '',
        uPos: mapping.uPos ? r[mapping.uPos] || '' : '',
      },
      asset: {
        brand: mapping.brand ? r[mapping.brand] || undefined : undefined,
        model: mapping.model ? r[mapping.model] || undefined : undefined,
        serialNumber: mapping.serialNumber ? r[mapping.serialNumber] || undefined : undefined,
        mgmtIp: mapping.mgmtIp ? r[mapping.mgmtIp] || undefined : undefined,
        remark: mapping.remark ? r[mapping.remark] || undefined : undefined,
      },
      canvas: { x: 0, y: 0, width: 112, height: 78, placed: false },
    });
  }
  return result;
}
