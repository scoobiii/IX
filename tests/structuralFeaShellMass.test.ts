import { describe, expect, it } from 'vitest';
import { resolvePartEngineeringProfile } from '../src/kernel/componentClassifier';
import { buildNurbsSurfaceFromParams, tessellateNurbsSurface } from '../src/kernel/nurbs';
import { evaluateStructuralFea } from '../src/kernel/structuralFea';
import type { ParametricDesignParams } from '../src/types/cad';

const params: ParametricDesignParams = {
  preset: 'shell',
  spanX: 180,
  spanY: 140,
  archHeight: 38,
  waveAmplitude: 12,
  twistDeg: 10,
  thicknessMm: 5,
  uDivisions: 12,
  vDivisions: 12,
  ribCountU: 0,
  ribCountV: 0,
  ribHeightMm: 0,
  attractorStrength: 0,
};

const feaSettings = {
  loadNewtons: 3200,
  supportMode: 'edge-clamped' as const,
  loadPattern: 'center-point' as const,
  targetSafetyFactor: 1.5,
};

describe('FEA mass estimation for open NURBS shells', () => {
  it('estimates open-shell mass from surface area and wall thickness', () => {
    const surface = buildNurbsSurfaceFromParams(params);
    const mesh = tessellateNurbsSurface(surface, params.ribCountU, params.ribCountV, params.ribHeightMm);
    const openShellMesh = { ...mesh, volumeCm3: 0 };
    const profile = resolvePartEngineeringProfile({ preset: 'shell' });

    const result = evaluateStructuralFea(
      surface,
      openShellMesh,
      params,
      'titanium',
      feaSettings,
      'shell',
      profile,
    );

    const expectedMassKg = Number(
      ((mesh.surfaceAreaCm2 * (params.thicknessMm / 10) * 2.75) / 1000).toFixed(2),
    );
    expect(result.totalMassKg).toBe(expectedMassKg);
    expect(result.totalMassKg).toBeGreaterThan(0.02);
  });

  it('uses the conservative mass floor when area and thickness are non-finite', () => {
    const surface = buildNurbsSurfaceFromParams(params);
    const mesh = tessellateNurbsSurface(surface, params.ribCountU, params.ribCountV, params.ribHeightMm);
    const invalidMesh = { ...mesh, volumeCm3: 0, surfaceAreaCm2: Number.NaN };
    const invalidParams = { ...params, thicknessMm: Number.NaN };
    const profile = resolvePartEngineeringProfile({ preset: 'shell' });

    const result = evaluateStructuralFea(
      surface,
      invalidMesh,
      invalidParams,
      'titanium',
      feaSettings,
      'shell',
      profile,
    );

    expect(result.totalMassKg).toBe(0.02);
  });

  it('keeps enclosed solid volume authoritative when a valid mesh volume exists', () => {
    const surface = buildNurbsSurfaceFromParams(params);
    const mesh = tessellateNurbsSurface(surface, params.ribCountU, params.ribCountV, params.ribHeightMm);
    const solidMesh = { ...mesh, volumeCm3: 100 };
    const profile = resolvePartEngineeringProfile({ preset: 'shell' });

    const result = evaluateStructuralFea(
      surface,
      solidMesh,
      params,
      'titanium',
      feaSettings,
      'shell',
      profile,
    );

    expect(result.totalMassKg).toBe(Number(((100 * 2.75) / 1000).toFixed(2)));
  });
});
