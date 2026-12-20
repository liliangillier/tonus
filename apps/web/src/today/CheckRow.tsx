import type { ReactNode } from 'react';

const CheckMark = () => (
  <svg
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="#FFFFFF"
    strokeWidth="3.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

/** A row of a card: a round check box with a label, and an optional action on the right. */
export function CheckRow({
  label,
  sub,
  checked,
  onToggle,
  disabled = false,
  trailing,
}: {
  label: string;
  sub: string;
  checked: boolean;
  onToggle: () => void;
  disabled?: boolean;
  trailing?: ReactNode;
}) {
  return (
    <div className="row">
      <button
        type="button"
        className="row-toggle"
        aria-pressed={checked}
        disabled={disabled}
        onClick={onToggle}
      >
        <span className="check" data-checked={checked}>
          <CheckMark />
        </span>
        <span className="row-text">
          <span className="row-label">{label}</span> <span className="row-sub">{sub}</span>
        </span>
      </button>
      {trailing}
    </div>
  );
}
