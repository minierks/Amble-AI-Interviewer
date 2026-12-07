// Text-to-speech for the AI interviewer's questions (browser SpeechSynthesis, free, no API key).

export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

const pickVoice = () => {
  const voices = window.speechSynthesis.getVoices();
  const prefs = [/en-IN/i, /en-GB/i, /en-US/i, /^en/i];
  for (const re of prefs) {
    const v = voices.find((voice) => re.test(voice.lang) && /natural|google|microsoft/i.test(voice.name))
      || voices.find((voice) => re.test(voice.lang));
    if (v) return v;
  }
  return null;
};

/** Speak text; resolves when finished (or immediately if speech is unavailable). */
export const speak = (text, { onStart, onEnd } = {}) =>
  new Promise((resolve) => {
    if (!canSpeak() || !text) {
      resolve();
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickVoice();
    if (voice) utterance.voice = voice;
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.onstart = () => onStart?.();
    const done = () => {
      onEnd?.();
      resolve();
    };
    utterance.onend = done;
    utterance.onerror = done;
    window.speechSynthesis.speak(utterance);
  });

export const stopSpeaking = () => {
  if (canSpeak()) window.speechSynthesis.cancel();
};
