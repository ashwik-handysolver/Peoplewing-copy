/** Browser-only voice replies (Web Speech API): no network, no tokens. */

export const speechSupported = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Turn markdown answers into plain, speakable text. */
export function toSpeakableText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " link ")
    .replace(/^\s*\|?[\s:|-]+\|[\s:|-]*$/gm, " ")
    .replace(/\|/g, ", ")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/(\*\*|__|\*|_|~~)/g, "")
    .replace(/\s*\n+\s*/g, ". ")
    .replace(/(\.\s*){2,}/g, ". ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function pickVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  const en = voices.filter((v) => v.lang?.toLowerCase().startsWith("en"));
  const pool = en.length ? en : voices;
  const preferred = [/siri/i, /natural/i, /neural/i, /google.*(us|uk)/i, /samantha/i, /enhanced|premium/i];
  for (const re of preferred) {
    const hit = pool.find((v) => re.test(v.name));
    if (hit) return hit;
  }
  return pool.find((v) => v.default) ?? pool[0];
}

export function stopSpeaking() {
  if (speechSupported()) window.speechSynthesis.cancel();
}

/** Speak text; resolves callbacks for start/end so UI can show a stop button. */
export function speak(markdown: string, onEnd?: () => void): boolean {
  if (!speechSupported()) return false;
  const text = toSpeakableText(markdown);
  if (!text) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  // Chunk by sentence to avoid Chrome cutting off long utterances.
  const chunks = text.match(/[^.!?]+[.!?]*/g)?.map((c) => c.trim()).filter(Boolean) ?? [text];
  const voice = pickVoice();
  chunks.forEach((chunk, i) => {
    const u = new SpeechSynthesisUtterance(chunk);
    if (voice) u.voice = voice;
    u.rate = 1.05;
    if (i === chunks.length - 1) {
      u.onend = () => onEnd?.();
      u.onerror = () => onEnd?.();
    }
    synth.speak(u);
  });
  return true;
}
