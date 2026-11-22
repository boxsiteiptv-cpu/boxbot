export const CHAT_SOUND_STORAGE_PREFIX = "boxbot:chat-sound:";

export function chatSoundStorageKey(companyId: string) {
  return `${CHAT_SOUND_STORAGE_PREFIX}${companyId}`;
}

export function shouldPlayMessageSound(input: {
  enabled: boolean;
  direction: "entrada" | "saida";
  alreadyPlayed: boolean;
}) {
  return input.enabled && input.direction === "entrada" && !input.alreadyPlayed;
}

type AudioContextConstructor = typeof AudioContext;

function getAudioContextConstructor(): AudioContextConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  return window.AudioContext
    ?? (window as typeof window & { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext;
}

export async function unlockMessageSound(context: AudioContext | null) {
  const audioContext = context ?? createMessageAudioContext();
  if (!audioContext) return null;
  if (audioContext.state === "suspended") await audioContext.resume();
  return audioContext;
}

export function createMessageAudioContext() {
  const AudioContextClass = getAudioContextConstructor();
  return AudioContextClass ? new AudioContextClass() : null;
}

/** Um toque curto e suave, gerado no navegador sem baixar arquivos de áudio. */
export function playMessageSound(context: AudioContext | null) {
  if (!context || context.state !== "running") return false;

  const start = context.currentTime + 0.015;
  const notes = [
    { frequency: 659.25, offset: 0, duration: 0.2 },
    { frequency: 880, offset: 0.105, duration: 0.24 },
  ];

  for (const note of notes) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const noteStart = start + note.offset;
    const noteEnd = noteStart + note.duration;

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(note.frequency, noteStart);
    gain.gain.setValueAtTime(0.0001, noteStart);
    gain.gain.exponentialRampToValueAtTime(0.11, noteStart + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(noteStart);
    oscillator.stop(noteEnd + 0.01);
  }

  return true;
}
