import type { BodySegment, LimbPose, Pose } from '@tonus/core';

// Segment lengths, in viewBox units.
const TORSO = 60;
const NECK = 18;
const HEAD_R = 12;
const UPPER_ARM = 30;
const FOREARM = 28;
const THIGH = 42;
const SHIN = 40;

const WIDTH = 320;
const FLOOR_Y = 184;

const INK = '#14213D';
const FAR = '#8D9AAE';
const MOVING = '#2F5FD0';
const MOVING_FAR = '#8FA9E6';
const FOCUS = '#2F9E6B';
const PROP = '#DCE3EC';

interface Point {
  x: number;
  y: number;
}

const toward = (from: Point, angle: number, length: number): Point => ({
  x: from.x + length * Math.cos((angle * Math.PI) / 180),
  y: from.y + length * Math.sin((angle * Math.PI) / 180),
});

const lerp = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

function limb(root: Point, pose: LimbPose, upper: number, lower: number) {
  const joint = toward(root, pose.upper, upper);
  return { root, joint, end: toward(joint, pose.lower, lower) };
}

/** Joints of a pose, with the lowest point on the floor and the figure centred. */
export function solvePose(pose: Pose) {
  const hip = { x: 0, y: 0 };
  const shoulder = toward(hip, pose.torso, TORSO);
  const head = toward(shoulder, pose.neck ?? pose.torso, NECK);
  const raw = {
    hip,
    shoulder,
    head,
    nearArm: limb(shoulder, pose.nearArm, UPPER_ARM, FOREARM),
    farArm: limb(shoulder, pose.farArm, UPPER_ARM, FOREARM),
    nearLeg: limb(hip, pose.nearLeg, THIGH, SHIN),
    farLeg: limb(hip, pose.farLeg, THIGH, SHIN),
  };
  // Each point with the half-thickness of what is drawn there.
  const extents: [Point, number][] = [
    [hip, 7],
    [shoulder, 7],
    [head, HEAD_R],
    ...(['nearArm', 'farArm', 'nearLeg', 'farLeg'] as const).flatMap((k): [Point, number][] => [
      [raw[k].joint, 5.5],
      [raw[k].end, 5],
    ]),
  ];
  const maxY = Math.max(...extents.map(([p, r]) => p.y + r));
  const minY = Math.min(...extents.map(([p, r]) => p.y - r));
  const minX = Math.min(...extents.map(([p, r]) => p.x - r));
  const maxX = Math.max(...extents.map(([p, r]) => p.x + r));
  const dx = WIDTH / 2 - (minX + maxX) / 2;
  const dy = FLOOR_Y - maxY;
  const move = (p: Point): Point => ({ x: p.x + dx, y: p.y + dy });
  const moveLimb = (l: ReturnType<typeof limb>) => ({
    root: move(l.root),
    joint: move(l.joint),
    end: move(l.end),
  });
  return {
    hip: move(raw.hip),
    shoulder: move(raw.shoulder),
    head: move(raw.head),
    nearArm: moveLimb(raw.nearArm),
    farArm: moveLimb(raw.farArm),
    nearLeg: moveLimb(raw.nearLeg),
    farLeg: moveLimb(raw.farLeg),
    minX: minX + dx,
    /** Top of the figure: the drawing is cropped to it, so lying poses are not tiny. */
    top: minY + dy,
  };
}

const path = (...points: Point[]) =>
  points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

/**
 * The 2D mannequin in a fixed key pose (lot 3). The right side is the mirror of the left.
 * Green: the zone to contract. Blue: the limbs that move.
 */
export function Mannequin({
  pose,
  mirrored = false,
  label,
}: {
  pose: Pose;
  mirrored?: boolean;
  label: string;
}) {
  const body = solvePose(pose);
  const moving = new Set<BodySegment>(pose.moving ?? []);
  const color = (segment: BodySegment, far: boolean) =>
    moving.has(segment) ? (far ? MOVING_FAR : MOVING) : far ? FAR : INK;

  const segmentEnds = {
    torso: [body.hip, body.shoulder],
    nearThigh: [body.hip, body.nearLeg.joint],
    farThigh: [body.hip, body.farLeg.joint],
  } as const;

  const drawLimb = (
    segment: BodySegment,
    l: (typeof body)['nearArm'],
    far: boolean,
    legs: boolean,
  ) => (
    <path
      key={segment}
      d={path(l.root, l.joint, l.end)}
      stroke={color(segment, far)}
      strokeWidth={legs ? 12 : 10}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  );

  const benchFoot =
    pose.prop === 'benchUnderNearFoot'
      ? body.nearLeg.end
      : pose.prop === 'benchUnderFarFoot'
        ? body.farLeg.end
        : null;
  const hands = body.nearArm.end;
  // Crop above the figure (and the band post), with a margin.
  const viewTop = Math.min(body.top, pose.prop === 'band' ? hands.y - 8 : body.top) - 16;

  return (
    <svg
      viewBox={`0 ${viewTop.toFixed(1)} ${WIDTH} ${(FLOOR_Y + 10 - viewTop).toFixed(1)}`}
      width="100%"
      role="img"
      aria-label={label}
    >
      <rect x="16" y={FLOOR_Y} width={WIDTH - 32} height="6" rx="3" fill={PROP} />
      <g transform={mirrored ? `translate(${WIDTH} 0) scale(-1 1)` : undefined}>
        {benchFoot && (
          <rect
            x={benchFoot.x - 26}
            y={benchFoot.y + 6}
            width="52"
            height={Math.max(0, FLOOR_Y - benchFoot.y - 6)}
            rx="5"
            fill={PROP}
          />
        )}
        {pose.prop === 'band' && (
          <>
            <rect
              x={body.minX - 34}
              y={hands.y - 8}
              width="7"
              height={FLOOR_Y - hands.y + 8}
              rx="3"
              fill={PROP}
            />
            <path
              d={path({ x: body.minX - 30, y: hands.y }, hands)}
              stroke="var(--sugar)"
              strokeWidth="3"
            />
          </>
        )}
        {pose.focus.map(({ segment, from, to }) => {
          const [a, b] = segmentEnds[segment];
          return (
            <path
              key={`${segment}-${from}`}
              className="mannequin-focus"
              d={path(lerp(a, b, from), lerp(a, b, to))}
              stroke={FOCUS}
              strokeWidth="26"
              strokeLinecap="round"
              opacity="0.35"
            />
          );
        })}
        {drawLimb('farLeg', body.farLeg, true, true)}
        {drawLimb('farArm', body.farArm, true, false)}
        <path
          d={path(body.hip, body.shoulder)}
          stroke={color('torso', false)}
          strokeWidth="15"
          strokeLinecap="round"
        />
        <circle cx={body.head.x} cy={body.head.y} r={HEAD_R} fill={INK} />
        {drawLimb('nearLeg', body.nearLeg, false, true)}
        {drawLimb('nearArm', body.nearArm, false, false)}
      </g>
    </svg>
  );
}
