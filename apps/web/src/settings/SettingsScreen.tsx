import {
  APP_TIME_ZONE,
  addDays,
  pauseDaysLeft,
  pauseDaysUsed,
  THRESHOLD_LIMITS,
  thresholdChangeStart,
  thresholdsOn,
  todayInParis,
  updateThresholds,
  upcomingThresholds,
  yearOf,
  type IsoWeekday,
  type LocalDate,
  type PauseError,
  type Settings,
  type Thresholds,
} from '@tonus/core';
import { useRef, useState, type ReactNode } from 'react';
import {
  BackupError,
  downloadBackup,
  exportBackup,
  parseBackup,
  restoreBackup,
} from '../data/backup';
import type { Reminders } from '../data/db';
import {
  endPause,
  saveReminders,
  startPause,
  updateSettings,
  useCoreInput,
  useReminders,
} from '../data/store';
import { BackIcon, ChevronIcon } from '../ui/icons';
import { Sheet, Stepper } from '../ui/Sheet';
import { BackupRows } from './BackupRows';
import { NotificationsRow } from './NotificationsRow';

const WEEKDAYS: { day: IsoWeekday; name: string; short: string }[] = [
  { day: 1, name: 'lundi', short: 'L' },
  { day: 2, name: 'mardi', short: 'M' },
  { day: 3, name: 'mercredi', short: 'M' },
  { day: 4, name: 'jeudi', short: 'J' },
  { day: 5, name: 'vendredi', short: 'V' },
  { day: 6, name: 'samedi', short: 'S' },
  { day: 7, name: 'dimanche', short: 'D' },
];
const dayName = (day: IsoWeekday) => WEEKDAYS[day - 1]?.name ?? '';

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** "21:00" → "21 h", "07:30" → "7 h 30". */
export function formatTime(time: string) {
  const [h = '0', m = '00'] = time.split(':');
  return `${Number(h)} h${m === '00' ? '' : ` ${m}`}`;
}

function longDate(date: LocalDate) {
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: APP_TIME_ZONE,
  }).format(new Date(`${date}T12:00:00Z`));
}

const shortDate = (date: LocalDate) =>
  new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    timeZone: APP_TIME_ZONE,
  }).format(new Date(`${date}T12:00:00Z`));

const vegText = (meals: 1 | 2) => (meals === 2 ? 'Déjeuner et dîner' : 'Un repas sur deux');
const sugarText = (n: number) => `${n} par semaine`;
const coreText = (n: number) => `${plural(n, 'séance')} par semaine`;

const PAUSE_ERRORS: Record<PauseError, string> = {
  invalidRange: 'Ces dates ne vont pas.',
  startInPast: 'Une pause ne peut pas commencer dans le passé.',
  overlaps: 'Une pause couvre déjà une partie de ces jours.',
  exceedsAllowance: 'Il ne reste pas assez de jours de pause cette année.',
};

type Editing =
  'veg' | 'sugar' | 'core' | 'weighInDay' | 'evening' | 'weighInTime' | 'pause' | 'allowance';

function SettingRow({
  label,
  value,
  sub,
  onClick,
}: {
  label: string;
  value: string;
  sub?: string | undefined;
  onClick: () => void;
}) {
  return (
    <button type="button" className="row setting-row" onClick={onClick}>
      <span className="row-text">
        <span className="row-label">{label}</span>
        {sub && <span className="row-sub">{sub}</span>}
      </span>{' '}
      <span className="setting-value">{value}</span>
      <ChevronIcon />
    </button>
  );
}

function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="switch"
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

function DayChips({
  label,
  selected,
  onToggle,
}: {
  label: string;
  selected: readonly IsoWeekday[];
  onToggle: (day: IsoWeekday) => void;
}) {
  return (
    <div className="day-chips" role="group" aria-label={label}>
      {WEEKDAYS.map(({ day, name, short }) => (
        <button
          key={day}
          type="button"
          aria-label={name}
          aria-pressed={selected.includes(day)}
          onClick={() => onToggle(day)}
        >
          {short}
        </button>
      ))}
    </div>
  );
}

/** When a new threshold starts, said where it is edited. */
function ChangeNotice({ start }: { start: LocalDate | null }) {
  if (start === null) return null;
  return (
    <p className="hint">
      S’applique à partir du lundi {shortDate(start)} : les semaines déjà commencées gardent
      l’ancien seuil, pour ne pas changer des séries acquises.
    </p>
  );
}

function ThresholdSheet({
  kind,
  settings,
  now,
  onClose,
}: {
  kind: 'veg' | 'sugar' | 'core';
  settings: Settings;
  now: Date;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Thresholds>(upcomingThresholds(settings));
  const [coreDays, setCoreDays] = useState<readonly IsoWeekday[]>(settings.coreDays);
  const set = <K extends keyof Thresholds>(key: K, value: Thresholds[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const save = async () => {
    await updateSettings((s) => ({
      ...updateThresholds(s, draft, now),
      ...(kind === 'core' && { coreDays: [...coreDays].sort((a, b) => a - b) }),
    }));
    onClose();
  };

  const titles = { veg: 'Légumes', sugar: 'Jokers sucrés', core: 'Gainage' };
  const subs = {
    veg: 'Les repas avec une demi-assiette de légumes qu’il faut pour valider la journée.',
    sugar:
      'Remis à zéro chaque lundi, non cumulables. Un joker valide la journée « pas de sucre ».',
    core: 'Séances de 15 à 20 minutes. Le volley ne compte pas.',
  };

  return (
    <Sheet title={titles[kind]} sub={subs[kind]} onConfirm={save} onClose={onClose}>
      {kind === 'veg' && (
        <div className="segmented" role="group" aria-label="Repas avec légumes">
          {([2, 1] as const).map((meals) => (
            <button
              key={meals}
              type="button"
              aria-pressed={draft.vegMealsPerDay === meals}
              onClick={() => set('vegMealsPerDay', meals)}
            >
              {vegText(meals)}
            </button>
          ))}
        </div>
      )}
      {kind === 'sugar' && (
        <Stepper
          label="Jokers par semaine"
          value={draft.sugarJokersPerWeek}
          {...THRESHOLD_LIMITS.sugarJokersPerWeek}
          format={(n) => String(n)}
          onChange={(n) => set('sugarJokersPerWeek', n)}
        />
      )}
      {kind === 'core' && (
        <>
          <Stepper
            label="Séances par semaine"
            value={draft.coreSessionsPerWeek}
            {...THRESHOLD_LIMITS.coreSessionsPerWeek}
            format={(n) => String(n)}
            onChange={(n) => set('coreSessionsPerWeek', n)}
          />
          <div className="field">
            Jours prévus (comptés dans l’anneau du jour)
            <DayChips
              label="Jours de gainage prévus"
              selected={coreDays}
              onToggle={(day) =>
                setCoreDays((days) =>
                  days.includes(day) ? days.filter((d) => d !== day) : [...days, day],
                )
              }
            />
          </div>
        </>
      )}
      <ChangeNotice start={thresholdChangeStart(settings, now)} />
    </Sheet>
  );
}

function WeighInDaySheet({ settings, onClose }: { settings: Settings; onClose: () => void }) {
  const [day, setDay] = useState(settings.weighInDay);
  return (
    <Sheet
      title="Jour de pesée"
      sub="Le matin à jeun. La pesée reste valable n’importe quel jour de la semaine."
      onConfirm={async () => {
        await updateSettings((s) => ({ ...s, weighInDay: day }));
        onClose();
      }}
      onClose={onClose}
    >
      <DayChips label="Jour de pesée" selected={[day]} onToggle={setDay} />
    </Sheet>
  );
}

function TimeSheet({
  title,
  reminders,
  which,
  onClose,
}: {
  title: string;
  reminders: Reminders;
  which: keyof Reminders;
  onClose: () => void;
}) {
  const [time, setTime] = useState(reminders[which].time);
  const valid = /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  return (
    <Sheet
      title={title}
      confirmDisabled={!valid}
      onConfirm={async () => {
        await saveReminders({ ...reminders, [which]: { enabled: true, time } });
        onClose();
      }}
      onClose={onClose}
    >
      <label className="field">
        Heure
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      </label>
    </Sheet>
  );
}

function PauseSheet({
  left,
  today,
  now,
  onClose,
}: {
  left: number;
  today: LocalDate;
  now: Date;
  onClose: () => void;
}) {
  const [days, setDays] = useState(Math.min(7, left));
  const [error, setError] = useState<string>();
  return (
    <Sheet
      title="Mettre l’app en pause"
      sub={`Du ${longDate(today)} au ${longDate(addDays(today, days - 1))} inclus.`}
      confirmLabel="Activer"
      error={error}
      onConfirm={async () => {
        const problem = await startPause(days, now);
        if (problem) return setError(PAUSE_ERRORS[problem]);
        onClose();
      }}
      onClose={onClose}
    >
      <Stepper
        label="Durée"
        value={days}
        min={1}
        max={left}
        format={(n) => plural(n, 'jour')}
        onChange={setDays}
      />
      <p className="hint">
        Les séries sont gelées et aucun joker n’est consommé. Tu peux reprendre plus tôt : les jours
        non utilisés te sont rendus.
      </p>
    </Sheet>
  );
}

function AllowanceSheet({
  settings,
  minimum,
  onClose,
}: {
  settings: Settings;
  minimum: number;
  onClose: () => void;
}) {
  const [days, setDays] = useState(settings.pauseDaysPerYear);
  return (
    <Sheet
      title="Jours de pause par an"
      sub="Remis à zéro le 1er janvier."
      onConfirm={async () => {
        await updateSettings((s) => ({ ...s, pauseDaysPerYear: days }));
        onClose();
      }}
      onClose={onClose}
    >
      <Stepper
        label="Jours par an"
        value={days}
        min={minimum}
        max={60}
        format={(n) => plural(n, 'jour')}
        onChange={setDays}
      />
      {minimum > 0 && (
        <p className="hint">
          Pas moins de {plural(minimum, 'jour')} : ceux déjà pris en pause cette année.
        </p>
      )}
    </Sheet>
  );
}

function Group({ title, children, hint }: { title: string; children: ReactNode; hint?: string }) {
  return (
    <section className="group">
      <h2 className="group-title">{title}</h2>
      <div className="card">{children}</div>
      {hint && <p className="hint group-hint">{hint}</p>}
    </section>
  );
}

export function SettingsScreen({ now, onBack }: { now: Date; onBack: () => void }) {
  const input = useCoreInput();
  const reminders = useReminders();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [status, setStatus] = useState<{ error: boolean; text: string }>();
  const fileInput = useRef<HTMLInputElement>(null);
  if (!input || !reminders) return null;

  const { settings, pauses } = input;
  const today = todayInParis(now);
  const year = yearOf(today);
  const upcoming = upcomingThresholds(settings);
  const inForce = thresholdsOn(settings, today);
  const pendingFrom = [...(settings.thresholdChanges ?? [])]
    .filter((change) => change.from > today)
    .sort((a, b) => a.from.localeCompare(b.from))[0]?.from;
  const pendingSub = (key: keyof Thresholds) =>
    pendingFrom && upcoming[key] !== inForce[key]
      ? `À partir du ${shortDate(pendingFrom)}`
      : undefined;

  const activePause = pauses.find((p) => p.start <= today && today <= p.end);
  const left = pauseDaysLeft(pauses, year, settings.pauseDaysPerYear);
  const usedFromNow = Math.max(pauseDaysUsed(pauses, year), pauseDaysUsed(pauses, year + 1));
  const close = () => setEditing(null);

  const setReminder = (which: keyof Reminders, enabled: boolean) =>
    void saveReminders({ ...reminders, [which]: { ...reminders[which], enabled } });

  const onExport = async () => {
    try {
      downloadBackup(await exportBackup(now), today);
      setStatus({ error: false, text: `Fichier tonus-${today}.json enregistré.` });
    } catch {
      setStatus({ error: true, text: 'L’export a échoué.' });
    }
  };

  const onImport = async (file: File) => {
    try {
      const backup = parseBackup(await file.text());
      const from = longDate(todayInParis(backup.exportedAt));
      if (
        !window.confirm(
          `Remplacer toutes les données du téléphone par la sauvegarde du ${from} ? Les données actuelles seront effacées.`,
        )
      )
        return;
      await restoreBackup(backup);
      setStatus({ error: false, text: `Sauvegarde du ${from} restaurée.` });
    } catch (error) {
      setStatus({
        error: true,
        text: error instanceof BackupError ? error.message : 'La restauration a échoué.',
      });
    }
  };

  return (
    <main className="screen">
      <header className="screen-header screen-header-row">
        <button type="button" className="icon-button" aria-label="Retour" onClick={onBack}>
          <BackIcon />
        </button>
        <h1>Réglages</h1>
      </header>

      <Group title="Habitudes">
        <SettingRow
          label="Légumes"
          value={upcoming.vegMealsPerDay === 2 ? '2 repas par jour' : '1 repas par jour'}
          sub={pendingSub('vegMealsPerDay')}
          onClick={() => setEditing('veg')}
        />
        <SettingRow
          label="Jokers sucrés"
          value={sugarText(upcoming.sugarJokersPerWeek)}
          sub={pendingSub('sugarJokersPerWeek')}
          onClick={() => setEditing('sugar')}
        />
        <SettingRow
          label="Gainage"
          value={coreText(upcoming.coreSessionsPerWeek)}
          sub={
            pendingSub('coreSessionsPerWeek') ??
            (settings.coreDays.length > 0
              ? `Prévu le ${settings.coreDays.map((d) => dayName(d)).join(', ')}`
              : 'Aucun jour prévu')
          }
          onClick={() => setEditing('core')}
        />
        <SettingRow
          label="Pesée"
          value={`Le ${dayName(settings.weighInDay)}`}
          onClick={() => setEditing('weighInDay')}
        />
      </Group>

      <Group title="Rappels">
        <NotificationsRow onStatus={setStatus} />
        <div className="row switch-row">
          <button type="button" className="row-text" onClick={() => setEditing('evening')}>
            <span className="row-label">Rappel du soir</span>
            <span className="row-sub">Tous les jours à {formatTime(reminders.evening.time)}</span>
          </button>
          <Switch
            label="Rappel du soir"
            checked={reminders.evening.enabled}
            onChange={(on) => setReminder('evening', on)}
          />
        </div>
        <div className="row switch-row">
          <button type="button" className="row-text" onClick={() => setEditing('weighInTime')}>
            <span className="row-label">Pesée et tour de taille</span>
            <span className="row-sub">
              Le {dayName(settings.weighInDay)} à {formatTime(reminders.weighIn.time)}
            </span>
          </button>
          <Switch
            label="Rappel de pesée"
            checked={reminders.weighIn.enabled}
            onChange={(on) => setReminder('weighIn', on)}
          />
        </div>
      </Group>

      <Group title="Pause">
        <div className="row pause-row">
          <span className="row-text">
            <span className="row-label">
              {activePause ? 'Pause en cours' : 'Mettre l’app en pause'}
            </span>
            <span className="row-sub">
              {activePause
                ? `Séries gelées jusqu’au ${shortDate(activePause.end)} · ${plural(left, 'jour')} restant${left > 1 ? 's' : ''} en ${year}`
                : `Maladie, blessure, vacances · ${plural(left, 'jour')} restant${left > 1 ? 's' : ''}`}
            </span>
          </span>
          {activePause ? (
            <button type="button" className="pill pill-primary" onClick={() => void endPause(now)}>
              Reprendre
            </button>
          ) : (
            <button
              type="button"
              className="pill pill-outline"
              disabled={left === 0}
              onClick={() => setEditing('pause')}
            >
              Activer
            </button>
          )}
        </div>
        <SettingRow
          label="Jours de pause par an"
          value={String(settings.pauseDaysPerYear)}
          onClick={() => setEditing('allowance')}
        />
      </Group>

      <Group title="Connexions et données">
        <div className="row info-row">
          <span className="row-label">Mealie</span>
          <span className="setting-value">Arrive le 15 janvier</span>
        </div>
        <div className="row info-row">
          <span className="row-label">Balance (Health Connect)</span>
          <span className="setting-value">Arrive en V2</span>
        </div>
        <BackupRows now={now} onStatus={setStatus} />
        <div className="row info-row">
          <span className="row-text">
            <span className="row-label">Fichier JSON</span>
            <span className="row-sub">Une copie lisible, à garder hors du téléphone</span>
          </span>
          <span className="data-actions">
            <button type="button" className="pill pill-outline" onClick={() => void onExport()}>
              Exporter
            </button>
            <button
              type="button"
              className="pill pill-outline"
              onClick={() => fileInput.current?.click()}
            >
              Importer
            </button>
          </span>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            data-testid="import-file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void onImport(file);
            }}
          />
        </div>
      </Group>

      {status && (
        <p className={status.error ? 'error' : 'hint'} role={status.error ? 'alert' : 'status'}>
          {status.text}
        </p>
      )}

      {(editing === 'veg' || editing === 'sugar' || editing === 'core') && (
        <ThresholdSheet kind={editing} settings={settings} now={now} onClose={close} />
      )}
      {editing === 'weighInDay' && <WeighInDaySheet settings={settings} onClose={close} />}
      {editing === 'evening' && (
        <TimeSheet title="Rappel du soir" reminders={reminders} which="evening" onClose={close} />
      )}
      {editing === 'weighInTime' && (
        <TimeSheet title="Rappel de pesée" reminders={reminders} which="weighIn" onClose={close} />
      )}
      {editing === 'pause' && <PauseSheet left={left} today={today} now={now} onClose={close} />}
      {editing === 'allowance' && (
        <AllowanceSheet settings={settings} minimum={usedFromNow} onClose={close} />
      )}
    </main>
  );
}
