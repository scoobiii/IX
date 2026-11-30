import { describe, expect, it } from 'vitest';
import { assertMagicPenOperationAllowed } from '../src/kernel/mcpServer';

describe('MCP Magic Pen manufacturing safety guard', () => {
  it('rejects fir-tree slots for the monolithic impeller architecture', () => {
    expect(() => assertMagicPenOperationAllowed('slot-cutout', {
      designPreset: 'impeller',
      machineType: 'cnc-5axis',
      partName: 'Generic Rotor',
    })).toThrow('VUC_REJECT');
  });

  it('rejects fir-tree slots when the selected process is LPBF powder metal', () => {
    expect(() => assertMagicPenOperationAllowed('slot-cutout', {
      designPreset: 'shell',
      machineType: 'powder-metal',
      partName: 'Generic Part',
    })).toThrow('VUC_REJECT');
  });

  it('rejects fir-tree slots when the part profile identifies a Blisk', () => {
    expect(() => assertMagicPenOperationAllowed('slot-cutout', {
      designPreset: 'shell',
      machineType: 'cnc-5axis',
      partName: 'UGEE1000BR Blisk Rotor',
    })).toThrow('VUC_REJECT');
  });

  it('allows ordinary slots outside Blisk/LPBF context', () => {
    expect(() => assertMagicPenOperationAllowed('slot-cutout', {
      designPreset: 'shell',
      machineType: 'cnc-5axis',
      partName: 'Mounting Bracket',
    })).not.toThrow();
  });

  it('does not reject unrelated Magic Pen operations in Blisk context', () => {
    expect(() => assertMagicPenOperationAllowed('through-hole', {
      designPreset: 'impeller',
      machineType: 'powder-metal',
      partName: 'UGEE1000BR Blisk Rotor',
    })).not.toThrow();
  });
});
