import type { LocalDate, Weighing } from '@tonus/core';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { saveWeighing } from '../data/store';
import { formatDecimal, parseDecimal } from '../ui/numbers';

const LIMITS = {
  weightKg: { min: 30, max: 250, label: 'Le poids' },
  waistCm: { min: 40, max: 200, label: 'Le tour de taille' },
  fatPct: { min: 3, max: 70, label: 'La masse grasse' },
} as const;

/**
 * Bottom sheet to enter the weekly weigh-in: weight and waist (the fat percentage of the
 * scale is optional). Within thumb reach, numeric keyboard, comma accepted.
 */
export function WeighingSheet({
  date,
  dateLabel,
  existing,
  onClose,
}: {
  date: LocalDate;
  dateLabel: string;
  existing?: Weighing | undefined;
  onClose: () => void;
}) {
  const titleId = useId();
  const firstField = useRef<HTMLInputElement>(null);
  const [weight, setWeight] = useState(existing?.weightKg ? formatDecimal(existing.weightKg) : '');
  const [waist, setWaist] = useState(existing?.waistCm ? formatDecimal(existing.waistCm) : '');
  const [fat, setFat] = useState(existing?.fatPct ? formatDecimal(existing.fatPct) : '');
  const [error, setError] = useState<string>();

  useEffect(() => {
    firstField.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const check = (key: keyof typeof LIMITS, text: string, required: boolean) => {
    const { min, max, label } = LIMITS[key];
    if (text.trim() === '') return required ? `${label} est à saisir.` : undefined;
    const value = parseDecimal(text);
    if (value === null || value < min || value > max)
      return `${label} semble faux : entre ${min} et ${max}.`;
    return undefined;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problem =
      check('weightKg', weight, true) ??
      check('waistCm', waist, true) ??
      check('fatPct', fat, false);
    if (problem) return setError(problem);
    const fatPct = parseDecimal(fat);
    const saved = await saveWeighing(date, {
      weightKg: parseDecimal(weight) ?? 0,
      waistCm: parseDecimal(waist) ?? 0,
      ...(fatPct !== null && { fatPct }),
    });
    if (!saved) return setError('Ce jour est clos : la pesée ne peut plus être saisie.');
    onClose();
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => void submit(event)}
        noValidate
      >
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-head">
          <h2 id={titleId}>Pesée et tour de taille</h2>
          <span className="row-sub">{dateLabel} · le matin à jeun, mètre au niveau du nombril</span>
        </div>
        <div className="sheet-fields">
          <label className="field">
            Poids
            <span className="field-unit">
              <input
                ref={firstField}
                inputMode="decimal"
                autoComplete="off"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                placeholder="78,4"
              />
              <span>kg</span>
            </span>
          </label>
          <label className="field">
            Tour de taille
            <span className="field-unit">
              <input
                inputMode="decimal"
                autoComplete="off"
                value={waist}
                onChange={(e) => setWaist(e.target.value)}
                placeholder="88"
              />
              <span>cm</span>
            </span>
          </label>
          <label className="field">
            Masse grasse (facultatif)
            <span className="field-unit">
              <input
                inputMode="decimal"
                autoComplete="off"
                value={fat}
                onChange={(e) => setFat(e.target.value)}
                placeholder="22,5"
              />
              <span>%</span>
            </span>
          </label>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="sheet-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="button button-primary">
            Enregistrer
          </button>
        </div>
      </form>
    </div>
  );
}
