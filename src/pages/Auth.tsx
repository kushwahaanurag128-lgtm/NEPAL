import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle, Chrome, Eye, EyeOff, Facebook, Loader2, ShieldCheck, Smartphone, Sparkles, BadgeCheck, Globe2,
} from "lucide-react";
import { COUNTRIES, MIN_ADULT_AGE } from "../lib/constants";
import type { Gender, Provider } from "../lib/types";
import { ageFromDob, cx } from "../lib/utils";
import { ApiError, sim } from "../server/simulator";
import { track } from "../lib/analytics";
import { useAuth, useToast } from "../state/store";
import { Logo, ThemeToggle } from "../components/AppShell";
import { Button, Field, Modal, Seg, TextInput, inputCls } from "../components/ui";

type AuthMode = "signin" | "signup";

const PROVIDERS: Array<{ id: Exclude<Provider, "email">; label: string; icon: typeof Chrome }> = [
  { id: "google", label: "Google", icon: Chrome },
  { id: "facebook", label: "Facebook", icon: Facebook },
  { id: "phone", label: "Phone", icon: Smartphone },
];

export default function Auth() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const { user, refresh } = useAuth();
  const { push } = useToast();

  const [mode, setMode] = useState<AuthMode>(params.get("mode") === "signup" ? "signup" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [name, setName] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState<Gender | "">("");
  const [country, setCountry] = useState("NP");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providerModal, setProviderModal] = useState<Exclude<Provider, "email"> | null>(null);

  useEffect(() => {
    if (user?.active) nav("/home", { replace: true });
    else if (user) nav("/onboarding", { replace: true });
  }, [user, nav]);

  const afterAuth = (active: boolean) => {
    refresh();
    nav(active ? "/home" : "/onboarding", { replace: true });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "signin") {
        const res = await sim.login(email, password);
        track("login", { provider: "email" });
        afterAuth(res.profile.active);
      } else {
        if (!gender) throw new ApiError("INVALID", "Please select your gender.");
        if (!dob) throw new ApiError("INVALID", "Please enter your date of birth.");
        if (ageFromDob(dob) < MIN_ADULT_AGE)
          throw new ApiError("UNDERAGE", `NepoTalk is for adults only — you must be ${MIN_ADULT_AGE} or older.`);
        const res = await sim.signup({ email, password, name, dob, gender, country });
        track("signup", { provider: "email" });
        push("success", "Welcome to NepoTalk", "Let's set up your profile.");
        afterAuth(res.profile.active);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const providerLogin = async (p: Exclude<Provider, "email">) => {
    setBusy(true);
    setError(null);
    try {
      const res = await sim.loginProvider(p);
      track("login", { provider: p });
      setProviderModal(null);
      afterAuth(res.profile.active);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const demoLogin = async (kind: "demo" | "admin") => {
    setBusy(true);
    setError(null);
    try {
      const res = await sim.login(
        kind === "demo" ? "demo@nepotalk.app" : "admin@nepotalk.app",
        kind === "demo" ? "demo1234" : "admin1234"
      );
      track("login", { provider: kind });
      afterAuth(res.profile.active);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      {/* brand side */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-panel p-10 lg:flex">
        <div aria-hidden className="absolute -left-28 -top-28 h-96 w-96 rounded-full bg-brand/12 blur-[110px]" />
        <div aria-hidden className="absolute -bottom-32 -right-20 h-96 w-96 rounded-full bg-bloom/10 blur-[110px]" />
        <Logo />
        <div className="relative">
          <h1 className="font-display text-[38px] font-extrabold leading-[1.08] tracking-tight">
            Talk to strangers.
            <br />
            Discover different
            <br />
            personalities.
          </h1>
          <ul className="mt-8 space-y-3.5 text-[14.5px] font-medium text-sub">
            <li className="flex items-center gap-3"><BadgeCheck size={18} className="text-ok" /> Age-verified 18+ community</li>
            <li className="flex items-center gap-3"><Sparkles size={18} className="text-brand" /> Matched by interests, languages & vibe</li>
            <li className="flex items-center gap-3"><Globe2 size={18} className="text-pulse" /> Video, audio and text — one queue</li>
            <li className="flex items-center gap-3"><ShieldCheck size={18} className="text-warn" /> Report, block and moderation built in</li>
          </ul>
        </div>
        <p className="relative text-[12.5px] text-sub/70">
          “Met my two best friends on a random Tuesday. The match score called it.” — beta tester
        </p>
      </aside>

      {/* form side */}
      <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
        <div className="mb-6 flex w-full max-w-md items-center justify-between lg:justify-end">
          <span className="lg:hidden"><Logo size={26} /></span>
          <ThemeToggle />
        </div>

        <div className="a-fadeup w-full max-w-md rounded-2xl border border-line bg-panel p-6 shadow-soft sm:p-8">
          <div className="mb-6 grid grid-cols-2 rounded-xl border border-line bg-card/60 p-1">
            {(["signin", "signup"] as AuthMode[]).map((m) => (
              <button
                key={m}
                onClick={() => { setMode(m); setError(null); }}
                className={cx(
                  "rounded-lg py-2 text-[13.5px] font-bold transition-all",
                  mode === m ? "bg-brand text-white shadow-sm" : "text-sub hover:text-ink"
                )}
              >
                {m === "signin" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>

          <h2 className="font-display text-2xl font-extrabold tracking-tight">
            {mode === "signin" ? "Welcome back" : "Join NepoTalk"}
          </h2>
          <p className="mt-1 text-[13.5px] text-sub">
            {mode === "signin" ? "Pick up your queue where you left off." : "Free during beta. Adults only — we verify."}
          </p>

          {error && (
            <div className="a-fadeup mt-4 flex items-start gap-2.5 rounded-xl border border-bad/30 bg-bad/10 p-3 text-[13px] font-medium text-bad" role="alert">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {error}
            </div>
          )}

          <form onSubmit={submit} className="mt-5 space-y-4">
            {mode === "signup" && (
              <>
                <Field label="Display name">
                  <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="How strangers will see you" maxLength={32} autoComplete="name" />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Date of birth">
                    <TextInput type="date" value={dob} onChange={(e) => setDob(e.target.value)} max={new Date(Date.now() - MIN_ADULT_AGE * 365.25 * 86400000).toISOString().slice(0, 10)} />
                  </Field>
                  <Field label="Country">
                    <select value={country} onChange={(e) => setCountry(e.target.value)} className={inputCls} aria-label="Country">
                      {COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>{c.flag} {c.label}</option>
                      ))}
                    </select>
                  </Field>
                </div>
                <Field label="Gender" hint="Used only for matching — never shown publicly as identity.">
                  <Seg
                    value={gender || "none"}
                    onChange={(g) => setGender(g as Gender)}
                    options={[
                      { value: "female", label: "Female" },
                      { value: "male", label: "Male" },
                      { value: "nonbinary", label: "Other" },
                    ]}
                    className="w-full"
                  />
                </Field>
              </>
            )}

            <Field label="Email">
              <TextInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required />
            </Field>
            <Field label="Password" hint={mode === "signup" ? "At least 8 characters." : undefined}>
              <div className="relative">
                <TextInput
                  type={showPw ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  className="pr-11"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  aria-label={showPw ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-sub transition-colors hover:text-ink"
                >
                  {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </Field>

            <Button type="submit" full size="lg" loading={busy}>
              {mode === "signin" ? "Sign in" : "Create account"}
            </Button>
          </form>

          <div className="my-5 flex items-center gap-3 text-[11.5px] font-bold uppercase tracking-[0.14em] text-sub/60">
            <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {PROVIDERS.map((p) => (
              <button
                key={p.id}
                onClick={() => setProviderModal(p.id)}
                className="flex h-11 items-center justify-center gap-2 rounded-xl border border-line bg-card/70 text-[13px] font-bold transition-all hover:border-sub/40 active:scale-95"
              >
                <p.icon size={16} className="text-sub" /> {p.label}
              </button>
            ))}
          </div>

          <div className="mt-6 rounded-xl border border-dashed border-line bg-card/40 p-3.5">
            <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-sub">Instant demo access</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <Button size="sm" variant="soft" onClick={() => demoLogin("demo")} disabled={busy}>Try demo account</Button>
              <Button size="sm" variant="outline" onClick={() => demoLogin("admin")} disabled={busy}>Admin console</Button>
            </div>
          </div>

          <p className="mt-5 text-center text-[12px] leading-relaxed text-sub/80">
            By continuing you confirm you're 18+ and agree to the community guidelines.
          </p>
        </div>
      </main>

      {/* provider demo-consent modal */}
      <Modal
        open={providerModal !== null}
        onClose={() => setProviderModal(null)}
        title={`Continue with ${providerModal ? PROVIDERS.find((p) => p.id === providerModal)?.label : ""}`}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setProviderModal(null)}>Cancel</Button>
            <Button onClick={() => providerModal && providerLogin(providerModal)} loading={busy}>
              Continue
            </Button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-sub">
          This beta build simulates the OAuth consent step in-browser — no data leaves your device. In production this
          button hands off to the real provider and returns a verified identity token.
        </p>
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-line bg-card/60 p-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand/12 text-brand">
            {busy ? <Loader2 size={18} className="a-spin" /> : <ShieldCheck size={18} />}
          </span>
          <div>
            <p className="text-[13.5px] font-bold">nepotalk.demo@gmail-ish.com</p>
            <p className="text-[12px] text-sub">Provider-verified email · no password needed</p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
