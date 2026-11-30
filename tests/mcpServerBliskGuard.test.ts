import { describe, expect, it, vi } from 'vitest';
import { executeMcpToolCall, type McpRuntimeContext } from '../src/kernel/mcpServer';

function makeContext(overrides: Record<string, unknown> = {}) {
  const onAddFeatureOp = vi.fn((feature: Record<string, unknown>) => ({
    ...feature,
    id: 'feature-created',
    createdAt: 'test',
  }));
  const context = {
    designParams: { preset: 'shell' },
    camSettings: { machineType: 'cnc-5axis' },
    partProfile: { partName: 'Componente genérico' },
    meshData: {
      boundingBox: {
        min: [0, 0, 0],
        max: [10, 10, 10],
      },
    },
    display: { selectedComponentId: 'shell' },
    featureOps: [],
    onAddFeatureOp,
    ...overrides,
  } as unknown as McpRuntimeContext;
  return { context, onAddFeatureOp };
}

describe('MCP blisk feature guard', () => {
  const args = {
    kind: 'slot-cutout',
    point: [1, 2, 3],
    normal: [0, 1, 0],
  };

  it.each([
    ['impeller preset', { designParams: { preset: 'impeller' } }],
    ['powder-metal process', { camSettings: { machineType: 'powder-metal' } }],
    ['blisk part profile', { partProfile: { partName: 'UGEE1000BR Blisk' } }],
  ])('rejects fir-tree slots in %s context', (_label, overrides) => {
    const { context, onAddFeatureOp } = makeContext(overrides);
    const result = executeMcpToolCall('cad_magic_pen_feature', args, context);

    expect(result.status).toBe('error');
    expect(JSON.parse(result.responseJson).error.message).toContain('VUC_REJECT');
    expect(onAddFeatureOp).not.toHaveBeenCalled();
  });

  it('allows the same feature when no blisk condition is present', () => {
    const { context, onAddFeatureOp } = makeContext();
    const result = executeMcpToolCall('cad_magic_pen_feature', args, context);

    expect(result.status).toBe('ok');
    expect(onAddFeatureOp).toHaveBeenCalledOnce();
    expect(JSON.parse(result.responseJson).result.content[0].text).toContain('appliedFeature');
  });

  it('handles a missing optional part profile without treating it as a blisk', () => {
    const { context } = makeContext({ partProfile: undefined });
    const result = executeMcpToolCall('cad_magic_pen_feature', args, context);
    expect(result.status).toBe('ok');
  });
});
