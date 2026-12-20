/**
 * Beeps (Web Audio) and vibration, so the session can be followed with the phone on the
 * floor. Vibration also works when the phone is on silent. Everything is a no-op where
 * the browser lacks the API (tests, desktop).
 */
let audio: AudioContext | null = null;

/** Must be called from a tap (browsers only allow sound after a user gesture). */
export function unlockAudio() {
  if (typeof AudioContext === 'undefined') return;
  audio ??= new AudioContext();
  void audio.resume();
}

function beep(frequency: number, durationMs: number, volume = 0.25, delayMs = 0) {
  if (!audio) return;
  const start = audio.currentTime + delayMs / 1000;
  const end = start + durationMs / 1000;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, end);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(start);
  oscillator.stop(end);
}

function vibrate(pattern: number | number[]) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern);
}

export const cues = {
  /** Effort starts: one long high beep. */
  workStart() {
    beep(880, 450);
    vibrate(400);
  },
  /** Rest or side switch: two short beeps. */
  rest() {
    beep(660, 150);
    beep(660, 150, 0.25, 220);
    vibrate([120, 80, 120]);
  },
  /** Last 3 seconds of a step. */
  countdown() {
    beep(990, 90, 0.15);
  },
  /** Tempo of a repetition: high when going out, low when coming back. */
  repOut() {
    beep(720, 70, 0.1);
  },
  repBack() {
    beep(480, 70, 0.1);
  },
  /** "Réussi" or "Trop dur" is awaited. */
  feedbackDue() {
    vibrate([60, 60, 60]);
  },
  finished() {
    beep(660, 160);
    beep(880, 160, 0.25, 180);
    beep(1100, 300, 0.25, 360);
    vibrate([150, 80, 150, 80, 300]);
  },
};
