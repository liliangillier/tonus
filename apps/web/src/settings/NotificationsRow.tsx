import { useEffect, useState } from 'react';
import { enablePush, pushState, sendTestNotification, type PushState } from '../push/push';

const SUBS: Record<PushState, string> = {
  unsupported: 'Ce navigateur ne les gère pas',
  denied: 'Bloquées : autorise-les dans les réglages du site, dans Chrome',
  off: 'Pas encore activées sur ce téléphone',
  on: 'Activées sur ce téléphone',
};

/** Permission and subscription of this phone. The reminders below say what is sent, and when. */
export function NotificationsRow({
  onStatus,
}: {
  onStatus: (status: { error: boolean; text: string }) => void;
}) {
  const [state, setState] = useState<PushState>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void pushState()
      .catch((): PushState => 'off')
      .then(setState);
  }, []);

  if (!state) return null;

  const enable = async () => {
    setBusy(true);
    try {
      setState(await enablePush());
    } catch {
      onStatus({ error: true, text: 'Les notifications n’ont pas pu être activées.' });
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    try {
      const { sent } = await sendTestNotification();
      onStatus(
        sent > 0
          ? { error: false, text: 'Notification de test envoyée.' }
          : { error: true, text: 'Aucun appareil abonné : active à nouveau les notifications.' },
      );
      if (sent === 0) setState('off');
    } catch {
      onStatus({ error: true, text: 'Le serveur n’a pas pu envoyer la notification.' });
    }
  };

  return (
    <div className="row info-row">
      <span className="row-text">
        <span className="row-label">Notifications</span>
        <span className="row-sub">{SUBS[state]}</span>
      </span>
      {state === 'off' && (
        <button
          type="button"
          className="pill pill-primary"
          disabled={busy}
          onClick={() => void enable()}
        >
          Activer
        </button>
      )}
      {state === 'on' && (
        <button type="button" className="pill pill-outline" onClick={() => void test()}>
          Tester
        </button>
      )}
    </div>
  );
}
