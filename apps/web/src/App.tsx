import { APP_TIME_ZONE } from '@libero/core';
import { useEffect, useState } from 'react';
import { LoginScreen } from './auth/LoginScreen';
import { checkSession, registerPasskey, type SessionState } from './auth/session';
import { TabBar, type Tab } from './ui/TabBar';

const TITLES: Record<Tab, string> = {
  today: 'Aujourd’hui',
  menus: 'Menus',
  training: 'Entraînement',
  progress: 'Progrès',
};

const PLACEHOLDERS: Record<Tab, { title: string; sub: string }> = {
  today: {
    title: 'Le pointage arrive bientôt',
    sub: 'Les cases du jour, les séries et les jokers.',
  },
  menus: { title: 'Les menus arrivent le 15 janvier', sub: 'La semaine de repas depuis Mealie.' },
  training: { title: 'Les séances arrivent bientôt', sub: 'Séances A, B et C guidées.' },
  progress: { title: 'Les progrès arrivent bientôt', sub: 'Poids, tour de taille et séries.' },
};

function todayLabel(date = new Date()) {
  const label = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: APP_TIME_ZONE,
  }).format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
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

  const refresh = () => {
    void checkSession().then(setSession);
  };
  useEffect(refresh, []);

  if (!session) return null;
  if (!session.signedIn) return <LoginScreen onSignedIn={refresh} />;

  const placeholder = PLACEHOLDERS[tab];
  return (
    <>
      <main className="screen">
        <header className="screen-header">
          {tab === 'today' && <span className="overline">{todayLabel()}</span>}
          <h1>{TITLES[tab]}</h1>
        </header>
        <div className="card card-body">
          <span className="title">{placeholder.title}</span>
          <span className="sub">{placeholder.sub}</span>
        </div>
        {tab === 'today' && session.passkeys === 0 && <PasskeyPrompt onDone={refresh} />}
      </main>
      <TabBar current={tab} onChange={setTab} />
    </>
  );
}
