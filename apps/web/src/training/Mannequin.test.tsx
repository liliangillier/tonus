import { EXERCISES } from '@tonus/core';
import { describe, expect, it } from 'vitest';
import { solvePose } from './Mannequin';

const FLOOR_Y = 184;

describe('mannequin', () => {
  it.each(Object.values(EXERCISES).map((e) => [e.name, e] as const))(
    '%s : le corps tient dans le cadre et touche le sol',
    (_name, exercise) => {
      const body = solvePose(exercise.pose);
      const points = [
        body.hip,
        body.shoulder,
        body.head,
        ...[body.nearArm, body.farArm, body.nearLeg, body.farLeg].flatMap((l) => [l.joint, l.end]),
      ];
      for (const p of points) {
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(320);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThanOrEqual(FLOOR_Y);
      }
    },
  );

  it('planche : coudes et pieds au sol en même temps', () => {
    const body = solvePose(EXERCISES.plank!.pose);
    expect(body.nearArm.joint.y).toBeCloseTo(body.nearLeg.end.y, 0);
  });

  it('planche latérale : coude et pieds au sol, bassin au-dessus du sol', () => {
    const body = solvePose(EXERCISES.sidePlank!.pose);
    expect(body.nearArm.joint.y).toBeCloseTo(body.nearLeg.end.y, 0);
    expect(body.hip.y).toBeLessThan(body.nearLeg.end.y - 10);
  });

  it('squat bulgare : pied avant au sol, pied arrière plus haut (sur le canapé)', () => {
    const body = solvePose(EXERCISES.bulgarianSplitSquat!.pose);
    expect(body.farLeg.end.y).toBeLessThan(body.nearLeg.end.y - 10);
  });
});
