import { todayInParis } from '@tonus/core';
import { useEffect, useState } from 'react';
import { LoginScreen } from './auth/LoginScreen';
import { checkSession, registerPasskey, type SessionState } from './auth/session';
import { useAutoBackup } from './backup/auto';
import { applyLaunchReset } from './data/launch';
import { useNow } from './data/useNow';
import { ProgressScreen } from './progress/ProgressScreen';
import { useReminderSync } from './push/push';
import { SettingsScreen } from './settings/SettingsScreen';
import { TodayScreen } from './today/TodayScreen';
import { TrainingFlow, type TrainingRoute } from './training/TrainingFlow';
import { TabBar, type Tab } from './ui/TabBar';

type OtherTab = Exclude<Tab, 'today' | 'training' | 'progress'>;

const PLACEHOLDERS: Record<OtherTab, { heading: string; title: string; sub: string }> = {
  menus: {
    heading: 'Menus',
    title: 'Les menus arrivent le 15 janvier',
    sub: 'La semaine de repas depuis Mealie.',
  },
};

function Placeholder({ tab }: { tab: OtherTab }) {
  const { heading, title, sub } = PLACEHOLDERS[tab];
  return (
    <main className="screen">
      <header className="screen-header">
        <h1>{heading}</h1>
      </header>
      <div className="card card-body">
        <span className="title">{title}</span>
        <span className="sub">{sub}</span>
      </div>
    </main>
  );
}

function PasskeyPrompt({ onDone }: { onDone: () => void }) {
  const [error, setError] = useState<string>();
  return (
    <section className="group">
      <h2 className="group-title">Sécurité</h2>
      <div className="card card-body" style={{ gap: 12 }}>
        <span className="title">Ajoute une passkey</span>
        <span className="sub">
          La prochaine connexion se fera avec l’empreinte ou le verrouillage du téléphone.
        </span>
        <button
          type="button"
          className="button button-secondary"
          onClick={() =>
            registerPasskey().then(onDone, () => setError('La passkey n’a pas été enregistrée.'))
          }
        >
          Créer une passkey
        </button>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}

export function App() {
  const [session, setSession] = useState<SessionState>();
  const [tab, setTab] = useState<Tab>('today');
  const [training, setTraining] = useState<TrainingRoute>({ view: 'home' });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const now = useNow();
  // Once signed in: back up the data and keep the reminders in step (failures, e.g.
  // offline, are retried later).
  const signedIn = session?.signedIn === true;
  useAutoBackup(signedIn);
  useReminderSync(signedIn);
  // The first launch of 2027 erases the rodage's test check-ins (checked again each day).
  const today = todayInParis(now);
  useEffect(() => {
    void applyLaunchReset();
  }, [today]);

  const refresh = () => {
    void checkSession().then(setSession);
  };
  useEffect(refresh, []);

  if (!session) return null;
  if (!session.signedIn) return <LoginScreen onSignedIn={refresh} />;

  if (settingsOpen) return <SettingsScreen now={now} onBack={() => setSettingsOpen(false)} />;

  const openTab = (next: Tab) => {
    // Leaving a finished session behind: the Training tab opens on its list again.
    if (next === 'training' && training.view === 'done') setTraining({ view: 'home' });
    setTab(next);
  };
  // A running session takes the whole screen.
  const immersive = tab === 'training' && training.view === 'run';

  return (
    <>
      {tab === 'today' && (
        <TodayScreen
          now={now}
          onStartTraining={(sessionType) => {
            setTraining({ view: 'setup', session: sessionType });
            setTab('training');
          }}
          onOpenSettings={() => setSettingsOpen(true)}
        >
          {session.passkeys === 0 && <PasskeyPrompt onDone={refresh} />}
        </TodayScreen>
      )}
      {tab === 'training' && (
        <TrainingFlow
          route={training}
          onNavigate={setTraining}
          onDone={() => {
            setTraining({ view: 'home' });
            setTab('today');
          }}
        />
      )}
      {tab === 'progress' && <ProgressScreen now={now} />}
      {tab === 'menus' && <Placeholder tab={tab} />}
      {!immersive && <TabBar current={tab} onChange={openTab} />}
    </>
  );
}
