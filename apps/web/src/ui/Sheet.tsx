import { useEffect, useId, type FormEvent, type ReactNode } from 'react';

/**
 * A bottom sheet with a title, a few fields and Annuler / a confirm button: every setting
 * is edited within thumb reach. Escape and a tap outside close it.
 */
export function Sheet({
  title,
  sub,
  confirmLabel = 'Enregistrer',
  confirmDisabled = false,
  error,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  sub?: ReactNode;
  confirmLabel?: string;
  confirmDisabled?: boolean;
  error?: string | undefined;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void onConfirm();
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
        onSubmit={submit}
        noValidate
      >
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-head">
          <h2 id={titleId}>{title}</h2>
          {sub && <span className="row-sub">{sub}</span>}
        </div>
        {children}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="sheet-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="button button-primary" disabled={confirmDisabled}>
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

/** − value + with 44 px buttons. */
export function Stepper({
  label,
  value,
  min,
  max,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="setting-stepper">
      <span className="row-label">{label}</span>
      <span className="stepper">
        <button
          type="button"
          aria-label={`Moins : ${label}`}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
        >
          −
        </button>
        <span aria-live="polite">{format(value)}</span>
        <button
          type="button"
          aria-label={`Plus : ${label}`}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
        >
          +
        </button>
      </span>
    </div>
  );
}
