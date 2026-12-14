import { describe, expect, it } from 'vitest';
import { createDemoProject } from '../../core/defaults';
import { buildDrawioXml } from '../drawioCodec';

describe('Diagram Codecs', () => {
  it('builds valid draw.io XML with nettopo metadata', () => {
    const demo = createDemoProject();
    const xml = buildDrawioXml(demo);
    expect(xml).toContain('<mxfile');
    expect(xml).toContain('<mxGraphModel');
    expect(xml).toContain('nettopoKind="device"');
    expect(xml).toContain('nettopoLinks=');
    expect(xml).toContain('互联网_接入交换机S5130S-36S-EI-G_01');
  });
});
