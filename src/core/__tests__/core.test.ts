import { describe, expect, it } from 'vitest';
import { createDemoProject, DEFAULT_SETTINGS } from '../defaults';
import { validateTopology } from '../validator';
import { estimateCableLength } from '../lengthEstimator';
import { generatePortsFromTemplate, incrementPortName } from '../portGenerator';
import { buildRackGroups, parseUPos } from '../rackParser';
import { sha256Hex } from '../../utils/sha256';
import { groupPairEdgesLinks } from '../linkGrouping';
import { TopologyEdge } from '../../types';

describe('NetTopo Core Engines', () => {
  it('validates demo project without port conflict errors', () => {
    const demo = createDemoProject();
    const issues = validateTopology(demo.devices, demo.edges);
    const errors = issues.filter((i) => i.severity === 'error');
    expect(errors).toHaveLength(0);
  });

  it('detects duplicate port conflict on same device', () => {
    const demo = createDemoProject();
    // 人为制造同一台设备端口冲突
    demo.edges[0].links[0].sourcePort = '10GE1/0/36';
    const issues = validateTopology(demo.devices, demo.edges);
    const conflicts = issues.filter((i) => i.code === 'PORT_CONFLICT');
    expect(conflicts.length).toBeGreaterThanOrEqual(1);
    expect(conflicts[0].severity).toBe('error');
  });

  it('estimates cable length by rack and room rules', () => {
    const demo = createDemoProject();
    const sw1 = demo.devices.find((d) => d.id === 'dev-acc-sw1'); // 网络间 4F A-01
    const lb1 = demo.devices.find((d) => d.id === 'dev-lb1');     // 网络间 4F A-01
    const lb2 = demo.devices.find((d) => d.id === 'dev-lb2');     // 网络间 4F A-02
    const isp = demo.devices.find((d) => d.id === 'dev-isp-ct');  // external

    expect(estimateCableLength(sw1, lb1, DEFAULT_SETTINGS.lengthRules)).toBe(3);
    expect(estimateCableLength(sw1, lb2, DEFAULT_SETTINGS.lengthRules)).toBe(10);
    expect(estimateCableLength(sw1, isp, DEFAULT_SETTINGS.lengthRules)).toBe(10);
  });

  it('increments port names and generates ports from template', () => {
    expect(incrementPortName('10GE1/0/33', 2)).toBe('10GE1/0/35');
    expect(incrementPortName('GE0/1', 3)).toBe('GE0/4');

    const tpl = DEFAULT_SETTINGS.portTemplates[0];
    const ports = generatePortsFromTemplate(tpl);
    expect(ports).toHaveLength(36);
    expect(ports[0].portName).toBe('GE1/0/1');
    expect(ports[24].portName).toBe('10GE1/0/25');
  });

  it('parses U-positions and detects rack conflicts', () => {
    expect(parseUPos('22-22U')).toEqual({ startU: 22, endU: 22, heightU: 1 });
    expect(parseUPos('19-20U')).toEqual({ startU: 19, endU: 20, heightU: 2 });
    expect(parseUPos('15')).toEqual({ startU: 15, endU: 15, heightU: 1 });
    expect(parseUPos('/')).toBeNull();

    const demo = createDemoProject();
    const { racks } = buildRackGroups(demo.devices, { '网络间::A-01': 47 });
    const a01 = racks.find((r) => r.rack === 'A-01');
    expect(a01).toBeDefined();
    expect(a01?.totalU).toBe(47);
    expect(a01?.conflictCount).toBe(0);

    // 制造同一机柜 A-01 U 位冲突
    demo.devices[1].location.uPos = '19-20U';
    const { racks: conflictRacks } = buildRackGroups(demo.devices);
    const conflictA01 = conflictRacks.find((r) => r.rack === 'A-01');
    expect(conflictA01?.conflictCount).toBeGreaterThan(0);
  });

  it('computes standard SHA-256 digest', () => {
    // NIST 标准测试向量: sha256("abc")
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
  });

  it('separates multiple stack legend groups and keeps non-aggregated links independent', () => {
    const edge: TopologyEdge = {
      id: 'e1',
      sourceDeviceId: 'A',
      targetDeviceId: 'B',
      links: [
        { id: '1', sourcePort: 'G0/0/1', targetPort: 'G0/0/1', portType: '1G电', cableType: '堆叠1', length: 3 },
        { id: '2', sourcePort: 'G0/0/2', targetPort: 'G0/0/2', portType: '1G电', cableType: '堆叠1', length: 3 },
        { id: '3', sourcePort: 'G0/0/3', targetPort: 'G0/0/3', portType: '10G多模', cableType: '光纤', length: 3 },
        { id: '4', sourcePort: 'G0/0/4', targetPort: 'G0/0/4', portType: '10G多模', cableType: '光纤', length: 3 },
        { id: '5', sourcePort: 'G0/0/5', targetPort: 'G0/0/5', portType: '1G电', cableType: '堆叠2', length: 3 },
        { id: '6', sourcePort: 'G0/0/6', targetPort: 'G0/0/6', portType: '1G电', cableType: '堆叠2', length: 3 },
      ],
    };

    const groups = groupPairEdgesLinks([edge]);
    expect(groups).toHaveLength(4);
    expect(groups[0]).toMatchObject({ groupKind: 'stack', groupDisplayName: '堆叠1' });
    expect(groups[0].items).toHaveLength(2);
    expect(groups[1]).toMatchObject({ groupKind: 'single' });
    expect(groups[2]).toMatchObject({ groupKind: 'single' });
    expect(groups[3]).toMatchObject({ groupKind: 'stack', groupDisplayName: '堆叠2' });
    expect(groups[3].items).toHaveLength(2);
  });
});
