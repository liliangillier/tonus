import { useEffect, useState } from 'react';
import { LoginScreen } from './auth/LoginScreen';
import { checkSession, registerPasskey, type SessionState } from './auth/session';
import { useNow } from './data/useNow';
import { TodayScreen } from './today/TodayScreen';
import { TabBar, type Tab } from './ui/TabBar';

type OtherTab = Exclude<Tab, 'today'>;

const PLACEHOLDERS: Record<OtherTab, { heading: string; title: string; sub: string }> = {
  menus: {
    heading: 'Menus',
    title: 'Les menus arrivent le 15 janvier',
    sub: 'La semaine de repas depuis Mealie.',
  },
  training: {
    heading: 'Entraînement',
    title: 'Les séances arrivent bientôt',
    sub: 'Séances A, B et C guidées.',
  },
  progress: {
    heading: 'Progrès',
    title: 'Les progrès arrivent bientôt',
    sub: 'Poids, tour de taille et séries.',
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
  const now = useNow();

  const refresh = () => {
    void checkSession().then(setSession);
  };
  useEffect(refresh, []);

  if (!session) return null;
  if (!session.signedIn) return <LoginScreen onSignedIn={refresh} />;

  return (
    <>
      {tab === 'today' ? (
        <TodayScreen now={now} onStartTraining={() => setTab('training')}>
          {session.passkeys === 0 && <PasskeyPrompt onDone={refresh} />}
        </TodayScreen>
      ) : (
        <Placeholder tab={tab} />
      )}
      <TabBar current={tab} onChange={setTab} />
    </>
  );
}
