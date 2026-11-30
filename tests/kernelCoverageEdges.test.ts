import { describe, expect, it } from 'vitest';
import { computeScoobiiiVucProof, computeFeatureVolumeAndKt } from '../src/kernel/scoobiiiVuc';
import { evaluateStructuralFea } from '../src/kernel/structuralFea';
import { buildNurbsSurfaceFromParams, tessellateNurbsSurface } from '../src/kernel/nurbs';
import { resolvePartEngineeringProfile } from '../src/kernel/componentClassifier';
import { WORKSPACE_PROJECT_PRESETS } from '../src/kernel/workspacePresets';
import type { CadFeatureOperation, ParametricDesignParams } from '../src/types/cad';

const impellerParams: ParametricDesignParams = {
  preset: 'impeller',
  spanX: 320,
  spanY: 320,
  archHeight: 0,
  waveAmplitude: 0,
  twistDeg: 34.5,
  thicknessMm: 5,
  uDivisions: 12,
  vDivisions: 12,
  ribCountU: 6,
  ribCountV: 4,
  ribHeightMm: 14,
  attractorStrength: 0,
};

const slot = {
  id: 'test-firtree-slot',
  kind: 'slot-cutout',
  label: 'Slot de teste',
  targetComponentId: 'shell',
  point: [0, 0, 0],
  normal: [0, 1, 0],
  widthMm: 12,
  lengthMm: 30,
  diameterMm: 12,
  depthMm: 8,
  createdAt: 'test',
  slotProfile: 'oblong',
} as unknown as CadFeatureOperation;

describe('kernel coverage edge cases', () => {
  it('uses finite density defaults and impeller fallback dimensions for zero parameters', () => {
    const surface = buildNurbsSurfaceFromParams(impellerParams);
    const mesh = tessellateNurbsSurface(surface, 6, 4, 14, Number.NaN);

    expect(surface.id).toBe('nurbs-impeller');
    expect(surface.controlPoints[2][2].y).toBeGreaterThan(0);
    expect(mesh.triangleCount).toBeGreaterThan(0);
    expect(mesh.vertexCount).toBeGreaterThan(0);
    expect(mesh.volumeCm3).toBeGreaterThan(0);
  });

  it('rejects fir-tree slots for blisk LPBF feature-volume accounting', () => {
    const conventional = computeFeatureVolumeAndKt([slot], 120);
    const blisk = computeFeatureVolumeAndKt([slot], 120, {
      turbineArchitecture: 'blisk-lpbf',
    });

    expect(conventional.removedVolumeCm3).toBeGreaterThan(0);
    expect(blisk.removedVolumeCm3).toBe(0);
    expect(blisk.combinedKt).toBe(1);
    expect(blisk.netSectionRatio).toBe(1);
  });

  it('reports both monolithic blisk acceptance and explicit fir-tree violation paths', () => {
    const preset = WORKSPACE_PROJECT_PRESETS.find((item) => item.id === 'preset-aero-titanium');
    if (!preset) throw new Error('Required aero preset missing');

    const surface = buildNurbsSurfaceFromParams(preset.designParams);
    const meshData = tessellateNurbsSurface(
      surface,
      preset.designParams.ribCountU,
      preset.designParams.ribCountV,
      preset.designParams.ribHeightMm
    );
    const partProfile = resolvePartEngineeringProfile({
      filename: undefined,
      layers: undefined,
      preset: preset.designParams.preset,
      segmentOverride: preset.segment,
      surfaceName: surface.name,
    });

    const prove = (featureOps: CadFeatureOperation[], twistAngleDeg?: number) => {
      const feaResult = evaluateStructuralFea(
        surface,
        meshData,
        preset.designParams,
        preset.materialFinish,
        preset.feaSettings,
        'all',
        partProfile,
        null,
        featureOps
      );
      return computeScoobiiiVucProof({
        surface,
        meshData,
        designParams: preset.designParams,
        materialFinish: preset.materialFinish,
        feaSettings: preset.feaSettings,
        feaResult,
        partProfile,
        featureOps,
        turbineArchitecture: 'blisk-lpbf',
        camSettings: preset.camSettings,
        ...(twistAngleDeg === undefined ? {} : { rotorSpecs: { twistAngleDeg } }),
      });
    };

    const cleanProof = prove([]);
    const cleanCheck = cleanProof.checks.find((check) => check.id === 'vuc-blisk-monolithic');
    expect(cleanCheck?.passed).toBe(true);
    expect(cleanCheck?.resultText).toContain('Peça Única Blisk');

    const violationProof = prove([slot], 34.5);
    const violationCheck = violationProof.checks.find((check) => check.id === 'vuc-blisk-monolithic');
    expect(violationCheck?.passed).toBe(false);
    expect(violationCheck?.resultText).toContain('VIOLAÇÃO');
  });
});
