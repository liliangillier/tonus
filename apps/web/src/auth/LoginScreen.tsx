import { browserSupportsWebAuthn } from '@simplewebauthn/browser';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../api';
import { KeyIcon } from '../ui/icons';
import { signInWithPasskey, signInWithPassword } from './session';

function message(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 429) return 'Trop d’essais. Réessaie dans une minute.';
    return error.message;
  }
  if (error instanceof DOMException && error.name === 'NotAllowedError') {
    return 'Connexion annulée.';
  }
  return navigator.onLine
    ? 'Connexion impossible. Réessaie.'
    : 'Pas de réseau : connecte-toi une première fois en ligne.';
}

export function LoginScreen({ onSignedIn }: { onSignedIn: () => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      onSignedIn();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(() => signInWithPassword(password));
  }

  return (
    <main className="screen login">
      <header className="screen-header">
        <span className="overline">Résolutions 2027</span>
        <h1>Libéro</h1>
      </header>

      {browserSupportsWebAuthn() && (
        <button
          type="button"
          className="button button-primary"
          disabled={busy}
          onClick={() => void run(signInWithPasskey)}
        >
          <KeyIcon />
          Se connecter avec une passkey
        </button>
      )}

      <form className="group" onSubmit={submit}>
        <h2 className="group-title">Ou avec le mot de passe</h2>
        <div className="card card-body" style={{ gap: 12 }}>
          <label className="field">
            Mot de passe
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          <button type="submit" className="button button-secondary" disabled={busy || !password}>
            Se connecter
          </button>
        </div>
      </form>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </main>
  );
}
