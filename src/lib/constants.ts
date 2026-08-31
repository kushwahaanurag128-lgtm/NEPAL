import type { FacePolicyCfg, MatchWeights, Prefs, SystemSettings } from "./types";

export const APP_NAME = "NepoTalk";
export const BIO_MAX = 160;
export const MSG_MAX = 400;
export const MIN_ADULT_AGE = 18;
export const MAX_AGE = 99;

/** Preset avatar pool (simulated peer portraits + selectable presets). */
export const AVATARS = [
  "https://image.qwenlm.ai/generated-images/2bcf5917-f18c-404e-ac7e-cb15360793d9/_result.png",
  "https://image.qwenlm.ai/generated-images/f0aac8b0-3ab5-4f5d-b508-893ab6684947/_result.png",
  "https://image.qwenlm.ai/generated-images/bec32b0c-c8f8-4307-973a-93b17f0b41f7/_result.png",
  "https://image.qwenlm.ai/generated-images/fb3c205d-4ea6-4e24-982c-6bbd28025a7a/_result.png",
  "https://image.qwenlm.ai/generated-images/898d7e69-00b5-4957-9ee5-478725ec3e86/_result.png",
  "https://image.qwenlm.ai/generated-images/1925edb1-c2c0-4ed4-9502-957432a8f6f2/_result.png",
  "https://image.qwenlm.ai/generated-images/d2feef7b-69bf-4e94-b2e6-da4f4ebf16f0/_result.png",
  "https://image.qwenlm.ai/generated-images/e2feacba8-fe14-4a0e-8823-74d68d8bed45/_result.png",
];

export interface InterestCat {
  id: string;
  label: string;
  items: { id: string; label: string }[];
}

export const INTEREST_CATS: InterestCat[] = [
  {
    id: "study",
    label: "Study",
    items: [
      { id: "math", label: "Mathematics" },
      { id: "science", label: "Science" },
      { id: "cs", label: "Computer Science" },
      { id: "languages", label: "Languages" },
    ],
  },
  {
    id: "music",
    label: "Music",
    items: [
      { id: "singing", label: "Singing" },
      { id: "guitar", label: "Guitar" },
      { id: "piano", label: "Piano" },
      { id: "drums", label: "Drums" },
      { id: "production", label: "Music Production" },
    ],
  },
  {
    id: "entertainment",
    label: "Entertainment",
    items: [
      { id: "movies", label: "Movies" },
      { id: "anime", label: "Anime" },
      { id: "gaming", label: "Gaming" },
      { id: "memes", label: "Memes" },
    ],
  },
  {
    id: "lifestyle",
    label: "Lifestyle",
    items: [
      { id: "travel", label: "Travel" },
      { id: "fitness", label: "Fitness" },
      { id: "food", label: "Food" },
      { id: "fashion", label: "Fashion" },
    ],
  },
];

export const PERSONALITIES = [
  "Yapper",
  "Introvert",
  "Extrovert",
  "Funny",
  "Calm",
  "Curious",
  "Nonchalant",
];

export const ALL_INTERESTS: { id: string; label: string }[] = INTEREST_CATS.flatMap(
  (c) => c.items
);

export const interestLabel = (id: string) =>
  ALL_INTERESTS.find((i) => i.id === id)?.label ?? id;

export const LANGUAGES: { code: string; label: string }[] = [
  { code: "en", label: "English" },
  { code: "ne", label: "Nepali" },
  { code: "hi", label: "Hindi" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "ja", label: "Japanese" },
  { code: "ko", label: "Korean" },
  { code: "zh", label: "Mandarin" },
  { code: "ar", label: "Arabic" },
  { code: "pt", label: "Portuguese" },
  { code: "it", label: "Italian" },
  { code: "ru", label: "Russian" },
  { code: "tr", label: "Turkish" },
];

export const langLabel = (code: string) =>
  LANGUAGES.find((l) => l.code === code)?.label ?? code.toUpperCase();

export const COUNTRIES: { code: string; label: string; flag: string }[] = [
  { code: "NP", label: "Nepal", flag: "🇳🇵" },
  { code: "IN", label: "India", flag: "🇮🇳" },
  { code: "US", label: "United States", flag: "🇺🇸" },
  { code: "GB", label: "United Kingdom", flag: "🇬🇧" },
  { code: "JP", label: "Japan", flag: "🇯🇵" },
  { code: "KR", label: "South Korea", flag: "🇰🇷" },
  { code: "DE", label: "Germany", flag: "🇩🇪" },
  { code: "FR", label: "France", flag: "🇫🇷" },
  { code: "ES", label: "Spain", flag: "🇪🇸" },
  { code: "BR", label: "Brazil", flag: "🇧🇷" },
  { code: "NG", label: "Nigeria", flag: "🇳🇬" },
  { code: "AU", label: "Australia", flag: "🇦🇺" },
  { code: "CA", label: "Canada", flag: "🇨🇦" },
  { code: "IT", label: "Italy", flag: "🇮🇹" },
  { code: "TR", label: "Turkey", flag: "🇹🇷" },
  { code: "AE", label: "UAE", flag: "🇦🇪" },
];

export const countryInfo = (code: string) =>
  COUNTRIES.find((c) => c.code === code) ?? { code, label: code, flag: "🌐" };

export const REPORT_CATEGORIES = [
  "Nudity / sexual content",
  "Harassment",
  "Hate speech",
  "Threats",
  "Scam",
  "Spam",
  "Underage user",
  "Fake identity",
  "Inappropriate behavior",
  "Violence",
  "Other",
];

export const REACTIONS: { id: string; emoji: string; label: string }[] = [
  { id: "heart", emoji: "❤️", label: "Love" },
  { id: "laugh", emoji: "😂", label: "Funny" },
  { id: "wave", emoji: "👋", label: "Wave" },
  { id: "rose", emoji: "🌹", label: "Rose" },
  { id: "thumbs", emoji: "👍", label: "Nice" },
  { id: "clap", emoji: "👏", label: "Clap" },
  { id: "wow", emoji: "😮", label: "Wow" },
  { id: "fire", emoji: "🔥", label: "Fire" },
];

export const reactionEmoji = (id: string) =>
  REACTIONS.find((r) => r.id === id)?.emoji ?? id;

/** Progressive fallback ladder — surfaced to the user as search status. */
export const LEVEL_LABELS = [
  "Matching your exact preferences",
  "Relaxing location, keeping interests",
  "Widening the age range slightly",
  "Broadening interests",
  "Finding anyone compatible nearby in the queue",
];

export const DEFAULT_WEIGHTS: MatchWeights = {
  gender: 18,
  age: 14,
  country: 12,
  interests: 26,
  languages: 12,
  personality: 10,
  reputation: 8,
};

export const DEFAULT_FACE_POLICY: FacePolicyCfg = {
  enabled: true,
  checkEverySec: 2,
  warnAfterSec: 20,
  restrictAfterSec: 60,
  restrictForSec: 30,
};

export const DEFAULT_SETTINGS: SystemSettings = {
  weights: DEFAULT_WEIGHTS,
  facePolicy: DEFAULT_FACE_POLICY,
  connectTimeoutSec: 9,
};

export const DEFAULT_PREFS: Prefs = {
  gender: "any",
  ageMin: 18,
  ageMax: 27,
  countries: [],
  interests: [],
  personality: [],
  languages: [],
};

export const FEEDBACK_TAGS = [
  "Great conversation",
  "Shared interests",
  "Friendly",
  "Funny",
  "Awkward silence",
  "Rude",
  "Spammy",
  "Inappropriate",
];

export const GENDER_LABEL: Record<string, string> = {
  any: "Anyone",
  female: "Women",
  male: "Men",
  nonbinary: "Non-binary",
};
