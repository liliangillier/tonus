const RADIUS = 23;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** The day's ring: boxes done out of boxes due (x/4 to x/6). */
export function ProgressRing({ done, total }: { done: number; total: number }) {
  const ratio = total === 0 ? 0 : done / total;
  return (
    <svg
      width="56"
      height="56"
      viewBox="0 0 56 56"
      role="img"
      aria-label={`${done} cases cochées sur ${total}`}
    >
      <circle cx="28" cy="28" r={RADIUS} fill="none" stroke="#E9EEF5" strokeWidth="6" />
      {done > 0 && (
        <circle
          className="ring-progress"
          cx="28"
          cy="28"
          r={RADIUS}
          fill="none"
          stroke="var(--success)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={`${(CIRCUMFERENCE * ratio).toFixed(1)} ${CIRCUMFERENCE.toFixed(1)}`}
          transform="rotate(-90 28 28)"
        />
      )}
      <text
        x="28"
        y="33"
        textAnchor="middle"
        fontFamily="Manrope, sans-serif"
        fontSize="15"
        fontWeight="800"
        fill="var(--ink)"
      >
        {done}/{total}
      </text>
    </svg>
  );
}
