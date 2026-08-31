import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Baby, Check } from "lucide-react";
import {
  ALL_INTERESTS, AVATARS, BIO_MAX, COUNTRIES, INTEREST_CATS, LANGUAGES, MIN_ADULT_AGE,
  PERSONALITIES, countryInfo,
} from "../lib/constants";
import type { Gender, Prefs } from "../lib/types";
import { ageFromDob, cx } from "../lib/utils";
import { sim } from "../server/simulator";
import { track } from "../lib/analytics";
import { useAuth, useToast } from "../state/store";
import { Avatar, Button, Chip, Field, Seg, TextArea, TextInput } from "../components/ui";
import PrefsEditor from "../components/PrefsEditor";
import { Logo } from "../components/AppShell";
import { DEFAULT_PREFS } from "../lib/constants";

const STEPS = ["Basics", "About you", "Interests", "Preferences"];

export default function Onboarding() {
  const nav = useNavigate();
  const { user, setUser, refresh } = useAuth();
  const { push } = useToast();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // profile state
  const [name, setName] = useState(user?.name ?? "");
  const [gender, setGender] = useState<Gender>(user?.gender ?? "female");
  const [country, setCountry] = useState(user?.country ?? "NP");
  const [avatar, setAvatar] = useState<string | null>(user?.avatar ?? null);
  const [bio, setBio] = useState(user?.bio ?? "");
  const [languages, setLanguages] = useState<string[]>(user?.languages ?? []);
  const [practicing, setPracticing] = useState<string[]>(user?.practicing ?? []);
  const [interests, setInterests] = useState<string[]>(user?.interests ?? []);
  const [personality, setPersonality] = useState<string[]>(user?.personality ?? []);
  const [prefs, setPrefs] = useState<Prefs>({ ...DEFAULT_PREFS, ageMin: 18, ageMax: 27 });

  if (!user) return null;

  // Server-side age gate (re-validated here even though signup checked it)
  const age = ageFromDob(user.dob);
  if (age < MIN_ADULT_AGE) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-bad/12 text-bad"><Baby size={30} /></span>
        <h1 className="mt-5 font-display text-2xl font-extrabold">NepoTalk is for adults only</h1>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-sub">
          Our records show you're under {MIN_ADULT_AGE}. We can't create an account for you — this is enforced
          server-side and can't be bypassed. Come back when you're {MIN_ADULT_AGE}!
        </p>
        <Button className="mt-6" variant="outline" onClick={() => nav("/auth")}>Back to sign in</Button>
      </div>
    );
  }

  const toggleIn = (list: string[], id: string, setter: (v: string[]) => void) =>
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const validate = (): string | null => {
    if (step === 0) {
      if (name.trim().length < 2) return "Please enter a display name (2+ characters).";
    }
    if (step === 1) {
      if (bio.length > BIO_MAX) return `Bio must be under ${BIO_MAX} characters.`;
    }
    return null;
  };

  const next = () => {
    const e = validate();
    setErr(e);
    if (!e) setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const finish = async () => {
    setBusy(true);
    try {
      const profile = await sim.updateProfile(user.id, {
        name, gender, country, avatar, bio, interests, personality, languages, practicing, active: true,
      });
      await sim.updatePrefs(user.id, prefs);
      setUser(profile);
      refresh();
      track("onboarding_complete", { interests: interests.length });
      push("success", "You're all set!", "Your profile is live. Time to meet someone.");
      nav("/home", { replace: true });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong saving your profile.");
    } finally {
      setBusy(false);
    }
  };

  const c = countryInfo(country);

  return (
    <div className="mx-auto min-h-screen w-full max-w-2xl px-4 py-8 sm:py-12">
      <div className="mb-8 flex items-center justify-between">
        <Logo size={26} />
        <p className="text-[13px] font-bold text-sub">
          Step {step + 1} of {STEPS.length} · <span className="text-brand">{STEPS[step]}</span>
        </p>
      </div>

      <div className="mb-8 h-1.5 overflow-hidden rounded-full bg-card">
        <div
          className="h-full rounded-full bg-gradient-to-r from-brand to-bloom transition-all duration-500"
          style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
        />
      </div>

      <div key={step} className="a-fadeup">
        {step === 0 && (
          <section className="rounded-2xl border border-line bg-panel p-6 sm:p-8">
            <h1 className="font-display text-[26px] font-extrabold tracking-tight">The basics</h1>
            <p className="mt-1.5 text-sm text-sub">This is how you'll appear to new people.</p>
            {err && <p className="mt-3 rounded-lg bg-bad/10 px-3 py-2 text-[13px] font-semibold text-bad" role="alert">{err}</p>}

            <div className="mt-6 space-y-5">
              <Field label="Display name">
                <TextInput value={name} onChange={(e) => setName(e.target.value)} maxLength={32} placeholder="e.g. Alex" />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Gender">
                  <Seg
                    value={gender}
                    onChange={(g) => setGender(g as Gender)}
                    options={[
                      { value: "female", label: "Female" },
                      { value: "male", label: "Male" },
                      { value: "nonbinary", label: "Other" },
                    ]}
                    className="w-full"
                  />
                </Field>
                <Field label="Country">
                  <div className="flex h-11 items-center gap-2.5 rounded-xl border border-line bg-card/70 px-3.5 text-sm">
                    <span aria-hidden>{c.flag}</span>
                    <select value={country} onChange={(e) => setCountry(e.target.value)} className="w-full bg-transparent outline-none" aria-label="Country">
                      {COUNTRIES.map((x) => <option key={x.code} value={x.code}>{x.label}</option>)}
                    </select>
                  </div>
                </Field>
              </div>
              <div>
                <p className="mb-2 text-[13px] font-semibold text-sub">Profile photo (optional)</p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={() => setAvatar(null)}
                    className={cx(
                      "flex h-14 w-14 items-center justify-center rounded-full border-2 text-[11px] font-bold transition-all",
                      avatar === null ? "border-brand bg-brand/12 text-brand" : "border-line text-sub hover:border-sub/50"
                    )}
                    aria-pressed={avatar === null}
                  >
                    None
                  </button>
                  {AVATARS.map((a) => (
                    <button
                      key={a}
                      onClick={() => setAvatar(a)}
                      className={cx(
                        "relative overflow-hidden rounded-full border-2 transition-all active:scale-95",
                        avatar === a ? "border-brand shadow-glow" : "border-transparent opacity-80 hover:opacity-100"
                      )}
                      aria-pressed={avatar === a}
                      aria-label="Choose this photo"
                    >
                      <Avatar src={a} name="photo" size={54} />
                      {avatar === a && (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white">
                          <Check size={18} />
                        </span>
                      )}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[12px] text-sub/80">Preset photos for the beta — uploads arrive with the media service.</p>
              </div>
            </div>
          </section>
        )}

        {step === 1 && (
          <section className="rounded-2xl border border-line bg-panel p-6 sm:p-8">
            <h1 className="font-display text-[26px] font-extrabold tracking-tight">About you</h1>
            <p className="mt-1.5 text-sm text-sub">A short bio and the languages you speak. Both feed matchmaking.</p>
            {err && <p className="mt-3 rounded-lg bg-bad/10 px-3 py-2 text-[13px] font-semibold text-bad" role="alert">{err}</p>}
            <div className="mt-6 space-y-6">
              <Field label="Bio" hint="Shown on your profile. Keep it you — no links or contact info.">
                <TextArea max={BIO_MAX} rows={3} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Computer science student. Love music, coding and meeting random people." />
              </Field>
              <div>
                <p className="mb-2 text-[13px] font-semibold text-sub">Languages you speak</p>
                <div className="flex flex-wrap gap-1.5">
                  {LANGUAGES.map((l) => (
                    <Chip key={l.code} selected={languages.includes(l.code)} onClick={() => toggleIn(languages, l.code, setLanguages)}>
                      {l.label}
                    </Chip>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-2 text-[13px] font-semibold text-sub">Want to practice</p>
                <div className="flex flex-wrap gap-1.5">
                  {LANGUAGES.map((l) => (
                    <Chip key={l.code} selected={practicing.includes(l.code)} onClick={() => toggleIn(practicing, l.code, setPracticing)}>
                      {l.label}
                    </Chip>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="rounded-2xl border border-line bg-panel p-6 sm:p-8">
            <h1 className="font-display text-[26px] font-extrabold tracking-tight">Interests & personality</h1>
            <p className="mt-1.5 text-sm text-sub">The engine weighs shared interests heaviest — pick what's real, not what sounds good.</p>
            <div className="mt-6 space-y-6">
              {INTEREST_CATS.map((cat) => (
                <div key={cat.id}>
                  <p className="mb-2 text-[13px] font-semibold text-sub">{cat.label}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {cat.items.map((i) => (
                      <Chip key={i.id} selected={interests.includes(i.id)} onClick={() => toggleIn(interests, i.id, setInterests)}>
                        {i.label}
                      </Chip>
                    ))}
                  </div>
                </div>
              ))}
              <div>
                <p className="mb-2 text-[13px] font-semibold text-sub">Personality tags</p>
                <div className="flex flex-wrap gap-1.5">
                  {PERSONALITIES.map((p) => (
                    <Chip key={p} selected={personality.includes(p)} onClick={() => toggleIn(personality, p, setPersonality)}>
                      {p}
                    </Chip>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="rounded-2xl border border-line bg-panel p-6 sm:p-8">
            <h1 className="font-display text-[26px] font-extrabold tracking-tight">Who do you want to meet?</h1>
            <p className="mt-1.5 text-sm text-sub">
              Preferences guide the score — they never create dead ends. If the queue is thin, we relax one rule at a time and tell you.
            </p>
            <div className="mt-6">
              <PrefsEditor value={prefs} onChange={setPrefs} />
            </div>
          </section>
        )}
      </div>

      <div className="mt-6 flex items-center justify-between">
        <Button variant="ghost" onClick={() => (step === 0 ? nav("/auth") : setStep((s) => s - 1))} disabled={busy}>
          <ArrowLeft size={15} /> {step === 0 ? "Back" : "Previous"}
        </Button>
        {step < STEPS.length - 1 ? (
          <Button onClick={next}>
            Continue <ArrowRight size={15} />
          </Button>
        ) : (
          <Button onClick={finish} loading={busy} variant="bloom">
            Finish & enter NepoTalk
          </Button>
        )}
      </div>

      <p className="mt-4 text-center text-[12px] text-sub/70">
        Age {age} · verified at signup · <button onClick={() => setInterests([...ALL_INTERESTS.map((i) => i.id)])} className="font-semibold text-sub underline-offset-2 hover:underline">select every interest</button>
      </p>
    </div>
  );
}
