import type { Exercise } from '@tonus/core';

/** "30 s", "25 s par côté", "8 répétitions par jambe". */
export function targetText(exercise: Exercise, target: number): string {
  const side = exercise.perSide
    ? exercise.id === 'bulgarianSplitSquat'
      ? ' par jambe'
      : ' par côté'
    : '';
  if (exercise.format === 'hold') return `${target} s${side}`;
  return `${target} répétition${target > 1 ? 's' : ''}${side}`;
}

/** Short form for lists: "30 s", "8 rép./côté". */
export function targetShort(exercise: Exercise, target: number): string {
  const side = exercise.perSide ? (exercise.id === 'bulgarianSplitSquat' ? '/jambe' : '/côté') : '';
  return exercise.format === 'hold' ? `${target} s${side}` : `${target} rép.${side}`;
}
