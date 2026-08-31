/* ------------------------------------------------------------------ */
/* Matchmaking engine — pure functions, no I/O.                        */
/* Scoring = weighted compatibility across dimensions.                 */
/* Filtering = hard constraints applied per fallback level.            */
/* Weights are backend-configurable (SystemSettings.weights).          */
/* ------------------------------------------------------------------ */

import { LEVEL_LABELS } from "../constants";
import { ageFromDob, clamp } from "../utils";
import type { Candidate, MatchWeights, Prefs, Profile, ScoreResult } from "../types";

export const FALLBACK_LEVELS = LEVEL_LABELS.length; // 5 levels (0..4)

const overlap = (a: string[], b: string[]) => a.filter((x) => b.includes(x)).length;

function jaccard(a: string[], b: string[]): number {
  if (a.length === 0 && b.length === 0) return 0.5; // neutral when both unspecified
  const union = new Set([...a, ...b]).size;
  if (union === 0) return 0.5;
  return overlap(a, b) / union;
}

interface Scorable {
  gender: Candidate["gender"];
  dob: string;
  country: string;
  interests: string[];
  personality: string[];
  languages: string[];
  practicing: string[];
  reputation?: number;
}

export function scoreCandidate(
  me: Scorable,
  prefs: Prefs,
  cand: Candidate,
  weights: MatchWeights
): ScoreResult {
  const parts = { gender: 0, age: 0, country: 0, interests: 0, languages: 0, personality: 0, reputation: 0 };

  // Gender: full marks when it matches preference (or preference is "any").
  parts.gender = prefs.gender === "any" || prefs.gender === cand.gender ? 1 : 0;

  // Age: gaussian-ish falloff outside the preferred range.
  const age = cand.age || ageFromDob(cand.dob);
  if (age >= prefs.ageMin && age <= prefs.ageMax) parts.age = 1;
  else {
    const dist = age < prefs.ageMin ? prefs.ageMin - age : age - prefs.ageMax;
    parts.age = clamp(1 - dist / 8, 0, 0.6);
  }

  // Country: explicit list, or soft home-country bonus.
  if (prefs.countries.length > 0) {
    parts.country = prefs.countries.includes(cand.country) ? 1 : 0.15;
  } else {
    parts.country = cand.country === me.country ? 1 : 0.6;
  }

  // Interests: overlap quality (jaccard) + raw shared count bonus.
  const sharedInterests = overlap(me.interests, cand.interests);
  parts.interests = clamp(jaccard(me.interests, cand.interests) + sharedInterests * 0.12, 0, 1);

  // Languages: can they actually talk? spoken ∪ practicing on both sides.
  const myLangs = [...me.languages, ...me.practicing];
  const theirLangs = [...cand.languages, ...cand.practicing];
  if (prefs.languages.length > 0) {
    parts.languages = overlap(prefs.languages, theirLangs) > 0 ? 1 : 0.1;
  } else {
    parts.languages = overlap(myLangs, theirLangs) > 0 ? 1 : 0.25;
  }

  // Personality chemistry: some similarity, not total clone.
  const pOver = overlap(me.personality, cand.personality);
  parts.personality = clamp(0.4 + pOver * 0.2, 0, 1);

  parts.reputation = clamp(cand.reputation, 0, 1);

  const wSum =
    weights.gender + weights.age + weights.country + weights.interests +
    weights.languages + weights.personality + weights.reputation || 1;

  const total = Math.round(
    ((parts.gender * weights.gender +
      parts.age * weights.age +
      parts.country * weights.country +
      parts.interests * weights.interests +
      parts.languages * weights.languages +
      parts.personality * weights.personality +
      parts.reputation * weights.reputation) /
      wSum) *
      100
  );

  const shared = [
    ...me.interests.filter((i) => cand.interests.includes(i)),
    ...me.personality.filter((p) => cand.personality.includes(p)),
  ];

  return { total: clamp(total, 0, 100), parts, shared };
}

/**
 * Hard-constraint filter per fallback level.
 * level 0 = strictest … level 4 = anyone not excluded.
 */
export function passesLevel(cand: Candidate, prefs: Prefs, level: number): boolean {
  const age = cand.age;
  switch (level) {
    case 0: {
      if (prefs.gender !== "any" && cand.gender !== prefs.gender) return false;
      if (age < prefs.ageMin || age > prefs.ageMax) return false;
      if (prefs.countries.length > 0 && !prefs.countries.includes(cand.country)) return false;
      if (prefs.interests.length > 0 && overlap(prefs.interests, cand.interests) === 0) return false;
      if (prefs.languages.length > 0 && overlap(prefs.languages, [...cand.languages, ...cand.practicing]) === 0) return false;
      return true;
    }
    case 1: {
      if (prefs.gender !== "any" && cand.gender !== prefs.gender) return false;
      if (age < prefs.ageMin || age > prefs.ageMax) return false;
      if (prefs.interests.length > 0 && overlap(prefs.interests, cand.interests) === 0) return false;
      return true;
    }
    case 2: {
      if (prefs.gender !== "any" && cand.gender !== prefs.gender) return false;
      if (age < prefs.ageMin - 4 || age > prefs.ageMax + 4) return false;
      return true;
    }
    case 3: {
      if (prefs.gender !== "any" && cand.gender !== prefs.gender) return false;
      if (age < prefs.ageMin - 8 || age > prefs.ageMax + 8) return false;
      return true;
    }
    default:
      return true;
  }
}

export interface FindMatchArgs {
  me: Profile;
  prefs: Prefs;
  pool: Candidate[];
  exclude: Set<string>; // self, blocked, recently skipped, in-session
  weights: MatchWeights;
}

export interface MatchResult {
  candidate: Candidate;
  score: ScoreResult;
  level: number;
}

/**
 * Progressive fallback: try level 0, relax one dimension at a time.
 * Never returns an excluded candidate; never returns self.
 */
export function findMatch(args: FindMatchArgs): MatchResult | null {
  const { me, prefs, pool, exclude, weights } = args;
  const eligible = pool.filter(
    (c) => c.id !== me.id && !exclude.has(c.id) && c.available
  );
  if (eligible.length === 0) return null;

  for (let level = 0; level < FALLBACK_LEVELS; level++) {
    const atLevel = eligible.filter((c) => passesLevel(c, prefs, level));
    if (atLevel.length === 0) continue;
    const scored = atLevel
      .map((c) => ({ candidate: c, score: scoreCandidate(me, prefs, c, weights) }))
      .sort((a, b) => b.score.total - a.score.total);
    // Level 4 requires a minimum compatibility floor.
    const best = scored[0];
    if (level === FALLBACK_LEVELS - 1 && best.score.total < 30) return null;
    return { candidate: best.candidate, score: best.score, level };
  }
  return null;
}
