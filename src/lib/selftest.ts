/* Engine self-test — validates the pure matchmaking logic at boot.    */
/* Runs silently; results land in the console for verification.        */

import { DEFAULT_PREFS, DEFAULT_WEIGHTS } from "./constants";
import { findMatch, passesLevel, scoreCandidate } from "./engine/matchmaking";
import type { Candidate, Profile } from "./types";

function mkProfile(over: Partial<Profile> = {}): Profile {
  return {
    id: "me", name: "Tester", dob: "2003-05-01", gender: "male", country: "NP",
    avatar: null, bio: "", interests: ["cs", "guitar"], personality: ["Curious"],
    languages: ["en"], practicing: [], active: true, showOnline: true, discoverable: true,
    createdAt: Date.now(), provider: "email", email: "t@t.io", status: "active", ...over,
  };
}

function mkCand(over: Partial<Candidate> = {}): Candidate {
  return {
    id: "c1", name: "Cand", dob: "2002-01-01", age: 22, gender: "female", country: "NP",
    avatar: null, bio: "", interests: ["cs"], personality: ["Curious"], languages: ["en"],
    practicing: [], reputation: 0.9, available: true, ...over,
  };
}

export function runSelftest(): { pass: number; total: number } {
  const cases: Array<[string, boolean]> = [];
  const check = (name: string, ok: boolean) => cases.push([name, ok]);

  const me = mkProfile();
  const prefs = { ...DEFAULT_PREFS, gender: "female" as const };

  // 1. self is never matched
  const poolWithSelf: Candidate[] = [
    { ...mkCand(), id: "me" },
    mkCand({ id: "ok1" }),
  ];
  const r1 = findMatch({ me, prefs, pool: poolWithSelf, exclude: new Set(), weights: DEFAULT_WEIGHTS });
  check("self excluded", r1?.candidate.id === "ok1");

  // 2. excluded (blocked/skipped) candidates are never matched
  const r2 = findMatch({ me, prefs, pool: [mkCand({ id: "blocked" })], exclude: new Set(["blocked"]), weights: DEFAULT_WEIGHTS });
  check("blocked excluded", r2 === null);

  // 3. hard gender filter holds at strict levels
  check("strict gender filter", !passesLevel(mkCand({ gender: "male" }), prefs, 0));

  // 4. strict age bounds enforced, relaxed at higher levels
  const old = mkCand({ age: 40, dob: "1985-01-01" });
  check("strict age filter", !passesLevel(old, prefs, 0));
  check("fallback accepts wider age", passesLevel(mkCand({ age: 29, dob: "1996-01-01" }), prefs, 3));

  // 5. fallback finds someone when strict pool is empty
  const r5 = findMatch({
    me, prefs: { ...prefs, countries: ["JP"] },
    pool: [mkCand({ id: "np", country: "NP" })],
    exclude: new Set(), weights: DEFAULT_WEIGHTS,
  });
  check("fallback relaxes country", r5 !== null && r5.level > 0);

  // 6. score bounds + shared-interest boost
  const sLow = scoreCandidate(me, prefs, mkCand({ interests: ["fitness"] }), DEFAULT_WEIGHTS);
  const sHigh = scoreCandidate(me, prefs, mkCand({ interests: ["cs", "guitar"] }), DEFAULT_WEIGHTS);
  check("scores within 0..100", sLow.total >= 0 && sLow.total <= 100 && sHigh.total <= 100);
  check("shared interests rank higher", sHigh.total > sLow.total);

  // 7. weights are configurable and change the outcome
  const noInterestWeight = { ...DEFAULT_WEIGHTS, interests: 0 };
  const sFlat = scoreCandidate(me, prefs, mkCand({ interests: ["cs", "guitar"] }), noInterestWeight);
  check("weight changes alter score", sFlat.total !== sHigh.total);

  // 8. unavailable candidates are skipped
  const r8 = findMatch({ me, prefs, pool: [mkCand({ id: "busy", available: false })], exclude: new Set(), weights: DEFAULT_WEIGHTS });
  check("unavailable skipped", r8 === null);

  const pass = cases.filter(([, ok]) => ok).length;
  if (pass === cases.length) {
    console.info(`[nepotalk] engine selftest: ${pass}/${cases.length} passed ✓`);
  } else {
    console.warn("[nepotalk] engine selftest failures:", cases.filter(([, ok]) => !ok).map(([n]) => n));
  }
  return { pass, total: cases.length };
}
