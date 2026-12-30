export const LANG_STORAGE_KEY = "little_island_lang";
export const SUPPORTED_LANGS = ["ko", "en", "ja"];

export const QUICK_PHRASES = [
  {
    id: "hi",
    labels: {
      ko: "안녕!",
      en: "Hi!",
      ja: "やあ！"
    }
  },
  {
    id: "tea",
    labels: {
      ko: "차 한 잔 할래?",
      en: "Want some tea?",
      ja: "お茶でもどう？"
    }
  },
  {
    id: "fish",
    labels: {
      ko: "여기 물고기 잘 잡혀",
      en: "Great fishing here!",
      ja: "ここよく釣れるよ"
    }
  },
  {
    id: "island",
    labels: {
      ko: "섬 진짜 예쁘다",
      en: "Such a cozy island!",
      ja: "すてきな島だね"
    }
  },
  {
    id: "chill",
    labels: {
      ko: "잠깐 멍때리는 중",
      en: "Just zoning out...",
      ja: "ちょっとぼーっと中"
    }
  },
  {
    id: "bye",
    labels: {
      ko: "또 놀러 올게!",
      en: "See you next time!",
      ja: "また遊びに来るね！"
    }
  }
];

const PHRASES_BY_ID = Object.fromEntries(QUICK_PHRASES.map((p) => [p.id, p]));

export function isValidQuickPhrase(phraseId) {
  return Boolean(typeof phraseId === "string" && PHRASES_BY_ID[phraseId]);
}

export function getQuickPhraseText(phraseId, lang = "en") {
  const entry = PHRASES_BY_ID[phraseId];
  if (!entry) return "";
  return entry.labels[lang] || entry.labels.en || entry.labels.ko;
}

export function detectPreferredLang() {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (SUPPORTED_LANGS.includes(saved)) return saved;
  } catch {
    // Ignore storage access errors
  }
  const nav = (typeof navigator !== "undefined" && navigator.language) || "en";
  const lower = nav.toLowerCase();
  if (lower.startsWith("ko")) return "ko";
  if (lower.startsWith("ja")) return "ja";
  return "en";
}

export function savePreferredLang(lang) {
  if (!SUPPORTED_LANGS.includes(lang)) return;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage access errors
  }
}
