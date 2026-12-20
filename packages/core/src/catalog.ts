/**
 * The 8 exercises and the 3 sessions, as data (see the cahier des charges, « Module
 * d'entraînement »). The UI reads everything from here.
 */
import type { ExerciseFormat, SessionType } from './types';

/** Absolute angle in degrees, SVG convention: 0 = right, 90 = down, 180 = left, -90 = up. */
export type Angle = number;

export interface LimbPose {
  /** Shoulder → elbow, or hip → knee. */
  upper: Angle;
  /** Elbow → hand, or knee → foot. */
  lower: Angle;
}

export type BodySegment = 'torso' | 'nearArm' | 'farArm' | 'nearLeg' | 'farLeg';

/**
 * A key pose of the 2D mannequin, drawn facing left or right with the near limbs in front.
 * Only angles: the renderer computes the joints, puts the lowest point on the floor and
 * mirrors the pose for the right side.
 */
export interface Pose {
  /** Hip → shoulder. */
  torso: Angle;
  /** Shoulder → head; defaults to the torso angle. */
  neck?: Angle;
  nearArm: LimbPose;
  farArm: LimbPose;
  nearLeg: LimbPose;
  farLeg: LimbPose;
  /** Segments drawn in the accent colour (the limbs that move). */
  moving?: readonly BodySegment[];
  /** Parts to contract, highlighted in green: a segment, from `from` to `to` (0 to 1). */
  focus: readonly { segment: 'torso' | 'nearThigh' | 'farThigh'; from: number; to: number }[];
  /** Equipment: a bench under a foot, or a band from the hands to an anchor. */
  prop?: 'benchUnderNearFoot' | 'benchUnderFarFoot' | 'band';
}

export interface Exercise {
  id: string;
  name: string;
  format: ExerciseFormat;
  /** Done on each side (or each leg) in turn. */
  perSide: boolean;
  /** Starting value: seconds of hold, or repetitions per side. */
  defaultTarget: number;
  /** Key posture points shown under the animation. */
  cues: readonly string[];
  /** Accessible description of the pose. */
  description: string;
  pose: Pose;
}

const BOTH_STRAIGHT = (angle: Angle): LimbPose => ({ upper: angle, lower: angle });

export const EXERCISES: Readonly<Record<string, Exercise>> = {
  plank: {
    id: 'plank',
    name: 'Planche',
    format: 'hold',
    perSide: false,
    defaultTarget: 30,
    cues: [
      'Tête, bassin et talons alignés',
      'Ventre serré, fesses contractées',
      'Respire calmement',
    ],
    description: 'Mannequin en appui sur les avant-bras et les pointes de pied, corps aligné.',
    pose: {
      torso: 185,
      nearArm: { upper: 90, lower: 180 },
      farArm: { upper: 90, lower: 180 },
      nearLeg: BOTH_STRAIGHT(17.6),
      farLeg: BOTH_STRAIGHT(17.6),
      focus: [{ segment: 'torso', from: 0.05, to: 0.75 }],
    },
  },
  deadBug: {
    id: 'deadBug',
    name: 'Dead bug',
    format: 'reps',
    perSide: true,
    defaultTarget: 8,
    cues: ['Bas du dos plaqué au sol', 'Bras et jambe opposés ensemble', 'Souffle en allongeant'],
    description:
      'Mannequin allongé sur le dos, jambes en table, qui allonge un bras au-dessus de la tête et la jambe opposée.',
    pose: {
      torso: 180,
      neck: 186,
      nearArm: BOTH_STRAIGHT(196),
      farArm: BOTH_STRAIGHT(-90),
      nearLeg: { upper: -90, lower: 0 },
      farLeg: BOTH_STRAIGHT(-12),
      moving: ['nearArm', 'farLeg'],
      focus: [{ segment: 'torso', from: 0.05, to: 0.75 }],
    },
  },
  hollowHold: {
    id: 'hollowHold',
    name: 'Hollow hold',
    format: 'hold',
    perSide: false,
    defaultTarget: 25,
    cues: [
      'Bas du dos collé au sol',
      'Épaules et jambes décollées',
      'Bras tendus derrière la tête',
    ],
    description: 'Mannequin sur le dos en légère banane, épaules, bras et jambes décollés du sol.',
    pose: {
      torso: 198,
      neck: 200,
      nearArm: BOTH_STRAIGHT(198),
      farArm: BOTH_STRAIGHT(198),
      nearLeg: BOTH_STRAIGHT(-14),
      farLeg: BOTH_STRAIGHT(-14),
      focus: [{ segment: 'torso', from: 0, to: 0.7 }],
    },
  },
  sidePlank: {
    id: 'sidePlank',
    name: 'Planche latérale',
    format: 'hold',
    perSide: true,
    defaultTarget: 25,
    cues: ['Bassin haut, corps aligné', 'Épaule au-dessus du coude', 'Pieds l’un sur l’autre'],
    description:
      'Mannequin en appui sur un avant-bras, corps de côté en diagonale, bras du dessus levé.',
    pose: {
      torso: 192.3,
      nearArm: { upper: 90, lower: 180 },
      farArm: BOTH_STRAIGHT(-90),
      nearLeg: BOTH_STRAIGHT(12.3),
      farLeg: BOTH_STRAIGHT(12.3),
      focus: [{ segment: 'torso', from: 0, to: 0.55 }],
    },
  },
  pallofPress: {
    id: 'pallofPress',
    name: 'Pallof press',
    format: 'reps',
    perSide: true,
    defaultTarget: 8,
    cues: [
      'Élastique fixé sur le côté',
      'Le buste ne tourne pas',
      'Pousse, tiens une seconde, reviens',
    ],
    description: 'Mannequin debout qui pousse l’élastique bras tendus devant la poitrine.',
    pose: {
      torso: -90,
      nearArm: { upper: 8, lower: 0 },
      farArm: { upper: 8, lower: 0 },
      nearLeg: { upper: 96, lower: 86 },
      farLeg: { upper: 84, lower: 94 },
      moving: ['nearArm', 'farArm'],
      focus: [{ segment: 'torso', from: 0.05, to: 0.65 }],
      prop: 'band',
    },
  },
  copenhagenPlank: {
    id: 'copenhagenPlank',
    name: 'Planche Copenhague',
    format: 'hold',
    perSide: true,
    defaultTarget: 20,
    cues: [
      'Jambe du dessus sur le canapé',
      'Bassin aligné, pas cassé',
      'Serre l’intérieur de la cuisse',
    ],
    description:
      'Mannequin en planche latérale sur l’avant-bras, la jambe du dessus posée sur un banc.',
    pose: {
      torso: 176,
      nearArm: { upper: 90, lower: 180 },
      farArm: BOTH_STRAIGHT(-90),
      nearLeg: BOTH_STRAIGHT(-4),
      farLeg: BOTH_STRAIGHT(6),
      focus: [
        { segment: 'nearThigh', from: 0, to: 0.9 },
        { segment: 'torso', from: 0, to: 0.5 },
      ],
      prop: 'benchUnderNearFoot',
    },
  },
  bulgarianSplitSquat: {
    id: 'bulgarianSplitSquat',
    name: 'Squat bulgare',
    format: 'reps',
    perSide: true,
    defaultTarget: 8,
    cues: [
      'Pied arrière sur le canapé',
      'Genou avant aligné avec le pied',
      'Descente lente et contrôlée',
    ],
    description:
      'Mannequin en fente, pied arrière posé sur un banc, genou avant plié au-dessus du pied.',
    pose: {
      torso: -80,
      nearArm: { upper: 95, lower: 90 },
      farArm: { upper: 95, lower: 90 },
      nearLeg: { upper: 15, lower: 90 },
      farLeg: { upper: 105, lower: 208 },
      moving: ['nearLeg', 'farLeg'],
      focus: [{ segment: 'nearThigh', from: 0, to: 0.9 }],
      prop: 'benchUnderFarFoot',
    },
  },
  lateralLunge: {
    id: 'lateralLunge',
    name: 'Fente latérale',
    format: 'reps',
    perSide: true,
    defaultTarget: 8,
    cues: [
      'Pousse sur le côté, fesses en arrière',
      'Jambe opposée tendue',
      'Reviens au centre en poussant',
    ],
    description: 'Mannequin de face, une jambe pliée sur le côté, l’autre tendue.',
    pose: {
      torso: -95,
      nearArm: { upper: 120, lower: -30 },
      farArm: { upper: 60, lower: 210 },
      nearLeg: { upper: 135, lower: 95 },
      farLeg: BOTH_STRAIGHT(58),
      moving: ['nearLeg'],
      focus: [{ segment: 'nearThigh', from: 0, to: 0.9 }],
    },
  },
};

export interface SessionDefinition {
  type: SessionType;
  name: string;
  exercises: readonly string[];
  /** Rest between exercises, when it differs from the default (the circuit is shorter). */
  restSec?: number;
}

export const SESSIONS: Readonly<Record<SessionType, SessionDefinition>> = {
  A: {
    type: 'A',
    name: 'Séance A',
    exercises: ['plank', 'deadBug', 'sidePlank', 'bulgarianSplitSquat'],
  },
  B: {
    type: 'B',
    name: 'Séance B',
    exercises: ['hollowHold', 'pallofPress', 'copenhagenPlank', 'lateralLunge'],
  },
  C: {
    type: 'C',
    name: 'Séance C · circuit libéro',
    exercises: ['plank', 'pallofPress', 'lateralLunge', 'sidePlank', 'deadBug'],
    restSec: 10,
  },
};

export function getExercise(id: string): Exercise {
  const exercise = EXERCISES[id];
  if (!exercise) throw new Error(`Unknown exercise: ${id}`);
  return exercise;
}

/** Starting values of a session: the stored ones, else the catalogue defaults. */
export function startTargetsFor(
  session: SessionType,
  stored: Readonly<Record<string, number>> = {},
): Record<string, number> {
  return Object.fromEntries(
    SESSIONS[session].exercises.map((id) => [id, stored[id] ?? getExercise(id).defaultTarget]),
  );
}
