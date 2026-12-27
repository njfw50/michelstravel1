/* Voz do Terminal Senior — feminina, fluente e natural (2026-12-09).
 *
 * Ordem do Michel: voz de mulher, fluente e humana, nos três idiomas
 * (pt-BR, en, es) — nada de voz robótica. Pipeline: só Web Speech API
 * do navegador (speechSynthesis); não há TTS de servidor contratado e
 * nenhuma dependência paga nova. O teto honesto: a qualidade final é a
 * da melhor voz instalada no aparelho — em Chrome/Edge recentes há
 * vozes neurais femininas excelentes (Francisca/Maria no pt-BR,
 * Aria/Jenny no en-US, Elvira/Dalia no es); num aparelho só com voz
 * sintética antiga, ela ainda soa robótica, e a tela avisa isso.
 *
 * O que mudou vs. a seleção anterior (que soava robótica/masculina):
 *  - Antes: primeira voz com "natural/neural/google/microsoft" no nome,
 *    sem olhar gênero — em Windows pt-BR isso cai em Microsoft Antonio
 *    (masculina); rate 0.80–0.85 (arrastado) e pausa de 250ms em TODA
 *    vírgula + 500ms em toda frase = fala picotada, mecânica.
 *  - Agora: pontuação por voz — locale exato, nome feminino conhecido
 *    do idioma, marcadores neural/natural/online/premium; nomes
 *    masculinos conhecidos são penalizados. Rate fluente (~0.95–0.98),
 *    pitch natural, frases inteiras numa utterance só (a prosódia de
 *    vírgula é do motor), pausa curta só entre frases; trechos longos
 *    quebram em fronteira de oração. Texto é preparado p/ fala: sem
 *    "(EWR)", sem "✓", "US$" vira "dólares".
 *  - Seletor de voz na tela (persistido por idioma) + controle de
 *    velocidade mantidos; padrão = melhor feminina natural do idioma.
 */

export type VoiceLang = "pt-BR" | "en-US" | "es-ES";

const VOICE_PARAMS: Record<VoiceLang, { rate: number; pitch: number }> = {
  "pt-BR": { rate: 0.96, pitch: 1.02 },
  "es-ES": { rate: 0.95, pitch: 1.02 },
  "en-US": { rate: 0.97, pitch: 1.0 },
};

/* Nomes femininos conhecidos por idioma (Microsoft Edge/Windows,
   Google Chrome, Apple iOS/macOS, Android). Ordem = preferência. */
const FEMALE_NAMES: Record<string, string[]> = {
  pt: ["francisca", "maria", "luciana", "camila", "thalita", "fernanda", "vitória", "vitoria", "joana", "catarina", "ines", "inês", "google português", "google portugues"],
  en: ["aria", "jenny", "michelle", "ana", "emma", "ava", "samantha", "zira", "susan", "catherine", "libby", "sonia", "hazel", "serena", "allison", "joanna", "salli", "kendra", "google us english", "google uk english female"],
  es: ["elvira", "dalia", "paloma", "helena", "mónica", "monica", "paulina", "lucia", "lucía", "laura", "sabina", "camila", "google español", "google espanol"],
};

/* Nomes masculinos conhecidos — penalizados (a escolha do Michel é
   voz feminina; só entram se não houver nenhuma outra voz). */
const MALE_NAMES: Record<string, string[]> = {
  pt: ["antonio", "antônio", "daniel", "felipe", "ricardo", "jorge", "joão", "joao", "paulo", "duarte", "nicolau"],
  en: ["andrew", "christopher", "eric", "guy", "david", "daniel", "brian", "matthew", "justin", "joey", "alex", "fred", "google uk english male"],
  es: ["álvaro", "alvaro", "jorge", "raúl", "raul", "pablo", "diego", "carlos", "miguel"],
};

const NATURAL_MARKERS = ["natural", "neural", "online", "premium", "enhanced", "siri", "wavenet", "journey", "studio"];

export interface ScoredVoice {
  voice: SpeechSynthesisVoice;
  score: number;
  /** nome feminino conhecido do idioma */
  female: boolean;
  /** marcador de voz neural/natural (ou voz Google, neural no Chrome) */
  natural: boolean;
}

export function scoreVoice(voice: SpeechSynthesisVoice, lang: VoiceLang): ScoredVoice {
  const base = lang.slice(0, 2).toLowerCase();
  const name = voice.name.toLowerCase();
  const vlang = voice.lang.replace("_", "-").toLowerCase();
  let score = 0;
  if (vlang === lang.toLowerCase()) score += 40;
  else if (vlang.startsWith(base)) score += 18;
  else score -= 100;

  const femaleIdx = (FEMALE_NAMES[base] || []).findIndex((n) => name.includes(n));
  const female = femaleIdx >= 0 || /\bfemale\b|feminina|mujer/.test(name);
  if (femaleIdx >= 0) score += 60 - femaleIdx; // nomes mais preferidos primeiro
  else if (female) score += 45;

  const natural = NATURAL_MARKERS.some((m) => name.includes(m)) || name.includes("google");
  if (natural) score += 35;
  if (name.includes("microsoft")) score += 6;

  if ((MALE_NAMES[base] || []).some((n) => name.includes(n)) || /\bmale\b/.test(name)) score -= 80;
  if (voice.default) score += 2;
  return { voice, score, female, natural };
}

type Chunk = { text: string; pauseAfterMs: number };

/* Prepara o texto para ser FALADO: código de aeroporto entre parênteses
   e símbolos não se falam; "US$ 826" fala-se "826 dólares". */
export function prepareSpokenText(text: string, lang: VoiceLang): string {
  let s = text
    .replace(/[✓✔•·]/g, " ")
    .replace(/\(([A-Z]{3})\)/g, "")
    .replace(/US\$\s*([\d.,]+)/g, lang === "en-US" ? "$1 dollars" : "$1 dólares")
    .replace(/\$\s*([\d.,]+)/g, lang === "en-US" ? "$1 dollars" : "$1 dólares")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s+([.,!?;:])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return s;
}

/* Frases inteiras numa utterance (prosódia natural do motor); só
   quebra trechos muito longos em fronteira de oração, com pausa
   curta entre frases. Protege decimais ("2.130,40"). */
function chunkText(text: string): Chunk[] {
  const PROT = "\u0001";
  const shielded = text
    .replace(/(\d)\.(\d)/g, `$1${PROT}.$2`)
    .replace(/(\d),(\d)/g, `$1${PROT},$2`);
  const restore = (s: string) => s.split(PROT).join("");
  const sentences = shielded.match(/[^.!?;]+[.!?;]+|[^.!?;]+$/g) ?? [shielded];
  const chunks: Chunk[] = [];
  for (const sentence of sentences) {
    const clean = restore(sentence.trim());
    if (!clean) continue;
    if (clean.length <= 190) {
      chunks.push({ text: clean, pauseAfterMs: 320 });
      continue;
    }
    // Frase longa: quebra em vírgula/dois-pontos perto do meio, sem
    // picotar cada vírgula (era o que soava robótico).
    let rest = clean;
    while (rest.length > 190) {
      const window = rest.slice(0, 190);
      const cut = Math.max(window.lastIndexOf(", "), window.lastIndexOf(": "), window.lastIndexOf(" — "));
      if (cut < 60) break;
      chunks.push({ text: rest.slice(0, cut + 1).trim(), pauseAfterMs: 160 });
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) chunks.push({ text: rest, pauseAfterMs: 320 });
  }
  if (chunks.length) chunks[chunks.length - 1].pauseAfterMs = 0;
  return chunks;
}

let voicesReady: Promise<SpeechSynthesisVoice[]> | null = null;

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === "undefined" || !window.speechSynthesis) return Promise.resolve([]);
  const synth = window.speechSynthesis;
  const current = synth.getVoices();
  if (current.length > 0) return Promise.resolve(current);
  if (!voicesReady) {
    voicesReady = new Promise((resolve) => {
      const done = () => resolve(synth.getVoices());
      synth.addEventListener("voiceschanged", done, { once: true });
      window.setTimeout(done, 1500);
    });
  }
  return voicesReady;
}

if (typeof window !== "undefined" && window.speechSynthesis) {
  void loadVoices();
}

/** Vozes do idioma, melhores primeiro (feminina natural no topo). */
export async function listVoicesForLang(lang: VoiceLang): Promise<ScoredVoice[]> {
  const voices = await loadVoices();
  const base = lang.slice(0, 2).toLowerCase();
  return voices
    .filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith(base))
    .map((v) => scoreVoice(v, lang))
    .sort((a, b) => b.score - a.score);
}

export async function pickBestVoice(
  lang: VoiceLang,
  preferredName?: string | null,
): Promise<SpeechSynthesisVoice | null> {
  const ranked = await listVoicesForLang(lang);
  if (preferredName) {
    const chosen = ranked.find((r) => r.voice.name === preferredName);
    if (chosen) return chosen.voice;
  }
  return ranked[0]?.voice ?? null;
}

export type VoiceStatus = {
  supported: boolean;
  totalVoices: number;
  langVoices: number;
  bestVoiceName: string | null;
  /** há voz feminina natural/neural neste aparelho p/ o idioma */
  naturalFemale: boolean;
  /** nomes das vozes do idioma, melhores primeiro (p/ o seletor) */
  voiceNames: string[];
};

export async function checkVoiceAvailable(lang: VoiceLang): Promise<VoiceStatus> {
  if (typeof window === "undefined" || !window.speechSynthesis) {
    return { supported: false, totalVoices: 0, langVoices: 0, bestVoiceName: null, naturalFemale: false, voiceNames: [] };
  }
  const voices = await loadVoices();
  const ranked = await listVoicesForLang(lang);
  const best = ranked[0] ?? null;
  return {
    supported: true,
    totalVoices: voices.length,
    langVoices: ranked.length,
    bestVoiceName: best?.voice.name ?? null,
    naturalFemale: Boolean(best && best.female && best.natural),
    voiceNames: ranked.map((r) => r.voice.name),
  };
}

let speakToken = 0;
let pendingTimer: number | undefined;

export function stopNaturalSpeech(): void {
  speakToken++;
  if (typeof window !== "undefined") {
    if (pendingTimer !== undefined) {
      window.clearTimeout(pendingTimer);
      pendingTimer = undefined;
    }
    if (window.speechSynthesis) window.speechSynthesis.cancel();
  }
}

/* Fala fluente: melhor voz feminina natural do idioma (ou a escolhida
   no seletor), frases inteiras, pausa curta entre frases. Um speak
   novo cancela o anterior. */
export function speakNaturally(
  text: string,
  lang: VoiceLang,
  opts?: { onEnd?: () => void; rateScale?: number; voiceName?: string | null },
): void {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  const synth = window.speechSynthesis;
  const token = ++speakToken;
  synth.cancel();
  const chunks = chunkText(prepareSpokenText(text, lang));
  const params = VOICE_PARAMS[lang] ?? VOICE_PARAMS["pt-BR"];
  let index = 0;

  const speakChunk = (voice: SpeechSynthesisVoice | null) => {
    if (token !== speakToken) return;
    if (index >= chunks.length) {
      opts?.onEnd?.();
      return;
    }
    const chunk = chunks[index++];
    const utter = new SpeechSynthesisUtterance(chunk.text);
    utter.lang = voice?.lang || lang;
    if (voice) utter.voice = voice;
    utter.rate = params.rate * (opts?.rateScale ?? 1);
    utter.pitch = params.pitch;
    utter.volume = 1;
    const next = () => {
      if (token !== speakToken) return;
      pendingTimer = window.setTimeout(() => speakChunk(voice), chunk.pauseAfterMs);
    };
    utter.onend = next;
    utter.onerror = next;
    synth.speak(utter);
  };

  void pickBestVoice(lang, opts?.voiceName).then((voice) => {
    if (token !== speakToken) return;
    speakChunk(voice);
  });
}
