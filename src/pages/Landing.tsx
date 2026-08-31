import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight, AudioLines, BadgeCheck, Ban, Flag, Globe2, HeartHandshake, MessageCircle,
  ShieldCheck, Sparkles, UserX, Video,
} from "lucide-react";
import { ALL_INTERESTS, AVATARS, COUNTRIES, LANGUAGES, DEFAULT_WEIGHTS } from "../lib/constants";
import { cx } from "../lib/utils";
import { sim } from "../server/simulator";
import { Logo, ThemeToggle } from "../components/AppShell";
import { Avatar, Badge, Button, OnlineDot, Seg } from "../components/ui";

const CYCLE_LINES = [
  { who: "them", text: "Okay the algorithm did its job 😄" },
  { who: "me", text: "Right?? we have 3 interests in common" },
  { who: "them", text: "guitar > everything, fight me" },
  { who: "me", text: "🔥🔥" },
];

function LiveCallMock() {
  const [line, setLine] = useState(0);
  const [reaction, setReaction] = useState<number | null>(null);
  useEffect(() => {
    const t = setInterval(() => setLine((l) => (l + 1) % (CYCLE_LINES.length + 1)), 2600);
    const r = setInterval(() => {
      setReaction(Date.now());
      setTimeout(() => setReaction(null), 1800);
    }, 7000);
    return () => { clearInterval(t); clearInterval(r); };
  }, []);
  const visible = CYCLE_LINES.slice(0, line + 1).slice(-3);

  return (
    <div className="relative mx-auto w-full max-w-[460px]">
      <div className="relative overflow-hidden rounded-3xl border border-line shadow-lift">
        <div className="relative aspect-[4/3.4]">
          <img src={AVATARS[2]} alt="A live video call on NepoTalk" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/25" />
          <div className="absolute left-4 top-4 flex items-center gap-2">
            <span className="flex items-center gap-1.5 rounded-full bg-black/50 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-bad" /> LIVE
            </span>
            <span className="rounded-full bg-black/50 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur">93% match</span>
          </div>
          <div className="absolute bottom-4 left-4 text-white">
            <p className="font-display text-lg font-bold drop-shadow">Camila, 22</p>
            <p className="text-[12px] text-white/80">🇧🇷 Brazil · Movies · Food</p>
          </div>
          {reaction !== null && (
            <span key={reaction} className="a-pop absolute bottom-24 left-1/2 text-4xl drop-shadow-lg">🔥</span>
          )}
          {/* self pip */}
          <div className="absolute bottom-4 right-4 w-[104px] overflow-hidden rounded-xl border-2 border-white/25 shadow-lift">
            <img src={AVATARS[7]} alt="You" className="aspect-[4/3] w-full object-cover" />
            <span className="absolute bottom-1 left-1 rounded bg-black/55 px-1.5 py-0.5 text-[9.5px] font-bold text-white">You</span>
          </div>
        </div>
        {/* chat strip */}
        <div className="border-t border-line bg-panel p-3.5">
          <div className="min-h-[76px] space-y-1.5">
            {visible.map((l, i) => (
              <div key={`${line}-${i}`} className={cx("a-fadeup flex", l.who === "me" ? "justify-end" : "justify-start")}>
                <span
                  className={cx(
                    "max-w-[80%] rounded-xl px-3 py-1.5 text-[12.5px] font-medium",
                    l.who === "me" ? "rounded-br-sm bg-brand text-white" : "rounded-bl-sm border border-line bg-card"
                  )}
                >
                  {l.text}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="a-float absolute -right-4 -top-4 hidden rounded-2xl border border-line bg-panel px-3.5 py-2.5 shadow-lift sm:block">
        <p className="text-[11px] font-bold text-sub">Matched on</p>
        <p className="font-display text-sm font-bold text-brand">Music · Food</p>
      </div>
    </div>
  );
}

const WEIGHT_ROWS: Array<[string, number]> = [
  ["Shared interests", DEFAULT_WEIGHTS.interests],
  ["Gender preference", DEFAULT_WEIGHTS.gender],
  ["Age range", DEFAULT_WEIGHTS.age],
  ["Country", DEFAULT_WEIGHTS.country],
  ["Common languages", DEFAULT_WEIGHTS.languages],
  ["Personality fit", DEFAULT_WEIGHTS.personality],
  ["Trust & safety record", DEFAULT_WEIGHTS.reputation],
];

export default function Landing() {
  const nav = useNavigate();
  const [online, setOnline] = useState(0);
  const [mode, setMode] = useState<"video" | "audio" | "text">("video");
  const [picks, setPicks] = useState<string[]>(["guitar", "cs", "anime"]);

  useEffect(() => {
    setOnline(sim.onlineCount());
    const t = setInterval(() => setOnline(sim.onlineCount()), 5000);
    return () => clearInterval(t);
  }, []);

  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

  return (
    <div className="min-h-screen">
      {/* nav */}
      <header className="sticky top-0 z-50 border-b border-line/70 bg-page/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav className="hidden items-center gap-7 text-[13.5px] font-semibold text-sub md:flex">
            <button onClick={() => scrollTo("how")} className="transition-colors hover:text-ink">How it works</button>
            <button onClick={() => scrollTo("modes")} className="transition-colors hover:text-ink">Modes</button>
            <button onClick={() => scrollTo("matching")} className="transition-colors hover:text-ink">Matching</button>
            <button onClick={() => scrollTo("safety")} className="transition-colors hover:text-ink">Safety</button>
          </nav>
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Link to="/auth" className="hidden rounded-xl px-3.5 py-2 text-[13.5px] font-bold text-sub transition-colors hover:text-ink sm:block">
              Sign in
            </Link>
            <Button size="sm" onClick={() => nav("/auth?mode=signup")}>Start talking</Button>
          </div>
        </div>
      </header>

      {/* opening — the live call is the product */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute -left-40 -top-40 h-[480px] w-[480px] rounded-full bg-brand/12 blur-[120px]" />
        <div aria-hidden className="pointer-events-none absolute -right-32 top-64 h-[380px] w-[380px] rounded-full bg-bloom/10 blur-[110px]" />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-card/70 px-3.5 py-1.5 text-[12.5px] font-bold text-sub">
              <OnlineDot /> {online} people online right now · strictly 18+
            </p>
            <h1 className="font-display text-[42px] font-extrabold leading-[1.04] tracking-tight sm:text-[58px]">
              Meet someone
              <br />
              actually <span className="text-brand">compatible.</span>
            </h1>
            <p className="mt-5 max-w-md text-[16px] leading-relaxed text-sub">
              NepoTalk skips the roulette. Talk to strangers over video, audio or text — matched by interests,
              languages and personality, with real moderation behind every call.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button size="lg" onClick={() => nav("/auth?mode=signup")}>
                Start talking <ArrowRight size={17} />
              </Button>
              <Button size="lg" variant="outline" onClick={() => scrollTo("how")}>
                How it works
              </Button>
            </div>
            <div className="mt-9 flex flex-wrap gap-x-8 gap-y-3 text-[13px] font-semibold text-sub">
              <span className="flex items-center gap-2"><BadgeCheck size={16} className="text-ok" /> Age-verified adults</span>
              <span className="flex items-center gap-2"><Sparkles size={16} className="text-brand" /> Scored matching</span>
              <span className="flex items-center gap-2"><ShieldCheck size={16} className="text-pulse" /> Moderated 24/7</span>
            </div>
          </div>
          <LiveCallMock />
        </div>
      </section>

      {/* interests marquee */}
      <section className="border-y border-line bg-panel/60 py-4">
        <div className="mask-x overflow-hidden">
          <div className="a-marquee flex w-max gap-2.5 px-4">
            {[...ALL_INTERESTS, ...ALL_INTERESTS].map((i, idx) => (
              <span key={`${i.id}-${idx}`} className="rounded-full border border-line bg-card px-4 py-1.5 text-[13px] font-semibold text-sub">
                {i.label}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* how it works */}
      <section id="how" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-20 sm:px-6">
        <div className="max-w-xl">
          <p className="text-[13px] font-extrabold uppercase tracking-[0.18em] text-brand">How NepoTalk works</p>
          <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            Three steps between you and a great conversation.
          </h2>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            { n: "01", title: "Tell us who you are", desc: "A 2-minute setup: interests, languages, personality. This is the fuel for your match score — not a personality quiz.", icon: Sparkles },
            { n: "02", title: "We score every candidate", desc: "The queue ranks people by real compatibility — shared interests, language overlap, age and vibe — instead of picking randomly.", icon: HeartHandshake },
            { n: "03", title: "Talk, then next", desc: "Video, audio or text. Didn't click? One tap and you're back in the queue — with that person quietly excluded.", icon: Video },
          ].map((s, i) => (
            <div key={s.n} className={cx("a-fadeup rounded-2xl border border-line bg-panel p-6", i === 1 && "md:-translate-y-3")}>
              <div className="flex items-center justify-between">
                <span className="font-display text-[13px] font-extrabold text-brand">{s.n}</span>
                <s.icon size={20} className="text-sub" />
              </div>
              <h3 className="mt-4 font-display text-[19px] font-bold">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-sub">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* modes */}
      <section id="modes" className="border-y border-line bg-panel/50 py-20">
        <div className="mx-auto max-w-6xl scroll-mt-24 px-4 sm:px-6">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-xl">
              <p className="text-[13px] font-extrabold uppercase tracking-[0.18em] text-bloom">Three ways to talk</p>
              <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
                Pick your comfort level. Switch anytime.
              </h2>
            </div>
            <Seg
              value={mode}
              onChange={setMode}
              options={[
                { value: "video", label: "Video" },
                { value: "audio", label: "Audio" },
                { value: "text", label: "Text" },
              ]}
            />
          </div>

          <div key={mode} className="a-fadeup mt-10 grid gap-8 rounded-3xl border border-line bg-card/60 p-6 sm:p-10 lg:grid-cols-2">
            <div>
              {mode === "video" && (
                <>
                  <h3 className="flex items-center gap-2.5 font-display text-2xl font-bold"><Video size={24} className="text-brand" /> Face to face</h3>
                  <p className="mt-3 text-[15px] leading-relaxed text-sub">
                    Real WebRTC video with reactions, in-call text chat, and a face-presence policy that keeps cameras honest — without blindly punishing bad lighting.
                  </p>
                </>
              )}
              {mode === "audio" && (
                <>
                  <h3 className="flex items-center gap-2.5 font-display text-2xl font-bold"><AudioLines size={24} className="text-brand" /> Voice only</h3>
                  <p className="mt-3 text-[15px] leading-relaxed text-sub">
                    All the personality, zero camera pressure. Live voice visualization, reactions and chat — great for late-night talks.
                  </p>
                </>
              )}
              {mode === "text" && (
                <>
                  <h3 className="flex items-center gap-2.5 font-display text-2xl font-bold"><MessageCircle size={24} className="text-brand" /> Just words</h3>
                  <p className="mt-3 text-[15px] leading-relaxed text-sub">
                    Real-time messaging with typing indicators, delivery states and emoji. Perfect first step if you're warming up.
                  </p>
                </>
              )}
              <ul className="mt-6 space-y-2.5 text-sm font-medium text-sub">
                {(mode === "video"
                  ? ["Chat while you video call — side panel, never covering the call", "Free reactions: ❤️ 😂 👋 🌹 and more", "Camera fails? One tap to continue with audio"]
                  : mode === "audio"
                    ? ["Live speaking visualizer", "Profile, age and interests on screen", "Drop to text if you need a breather"]
                    : ["Typing and delivery indicators", "Anti-spam rate limits built in", "Translation-ready message pipeline"]
                ).map((f) => (
                  <li key={f} className="flex items-start gap-2.5">
                    <BadgeCheck size={16} className="mt-0.5 shrink-0 text-ok" /> {f}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex items-center justify-center">
              {mode === "video" && (
                <div className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-line">
                  <img src={AVATARS[5]} alt="Video call preview" className="aspect-[4/3] w-full object-cover" />
                  <div className="absolute bottom-3 right-3 w-24 overflow-hidden rounded-lg border-2 border-white/25">
                    <img src={AVATARS[0]} alt="Self view" className="aspect-[4/3] w-full object-cover" />
                  </div>
                  <div className="absolute bottom-3 left-3 flex gap-1.5">
                    {["❤️", "😂", "👋"].map((e) => (
                      <span key={e} className="rounded-full bg-black/50 px-2 py-1 text-sm backdrop-blur">{e}</span>
                    ))}
                  </div>
                </div>
              )}
              {mode === "audio" && (
                <div className="w-full max-w-sm rounded-2xl border border-line bg-panel p-8 text-center">
                  <div className="a-ring mx-auto h-24 w-24 rounded-full">
                    <Avatar src={AVATARS[1]} name="Minho" size={96} />
                  </div>
                  <p className="mt-4 font-display text-lg font-bold">Minho, 23</p>
                  <div className="mt-4 flex h-10 items-end justify-center gap-1">
                    {Array.from({ length: 24 }).map((_, i) => (
                      <span key={i} className="a-wave w-1 rounded-full bg-brand" style={{ height: `${12 + ((i * 37) % 26)}px`, animationDelay: `${(i % 8) * 0.09}s` }} />
                    ))}
                  </div>
                </div>
              )}
              {mode === "text" && (
                <div className="w-full max-w-sm space-y-2 rounded-2xl border border-line bg-panel p-5">
                  {[
                    { me: false, t: "Okay random question — mountains or beach?" },
                    { me: true, t: "Mountains. Not even close 🏔️" },
                    { me: false, t: "Finally someone with taste" },
                  ].map((m, i) => (
                    <div key={i} className={cx("flex", m.me ? "justify-end" : "justify-start")}>
                      <span className={cx("rounded-xl px-3 py-1.5 text-[13px]", m.me ? "rounded-br-sm bg-brand text-white" : "rounded-bl-sm border border-line bg-card")}>{m.t}</span>
                    </div>
                  ))}
                  <div className="flex items-center gap-1 pl-1 pt-1">
                    <i className="typing-dot h-1.5 w-1.5 rounded-full bg-sub" />
                    <i className="typing-dot h-1.5 w-1.5 rounded-full bg-sub" />
                    <i className="typing-dot h-1.5 w-1.5 rounded-full bg-sub" />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* intelligent matching */}
      <section id="matching" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-20 sm:px-6">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="text-[13px] font-extrabold uppercase tracking-[0.18em] text-brand">Intelligent matching</p>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
              Not random. <span className="text-brand">Ranked.</span>
            </h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-sub">
              Every person in the queue gets a compatibility score. We pick the strongest candidate — and if the
              queue is thin, we relax one criterion at a time and always tell you when the search widens.
            </p>
            <div className="mt-7 space-y-3">
              {WEIGHT_ROWS.map(([label, w], i) => (
                <div key={label}>
                  <div className="mb-1 flex justify-between text-[12.5px] font-semibold">
                    <span>{label}</span>
                    <span className="tabular-nums text-sub">{w}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-card">
                    <div
                      className="a-fadeup h-full rounded-full bg-gradient-to-r from-brand to-pulse"
                      style={{ width: `${(w / 26) * 100}%`, animationDelay: `${i * 0.06}s` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-5 text-[12.5px] text-sub">
              Weights are backend-configurable — tuned from real feedback, never hardcoded.
            </p>
          </div>
          <div className="rounded-3xl border border-line bg-panel p-6 sm:p-8">
            <p className="text-[13px] font-bold uppercase tracking-[0.16em] text-sub">Progressive fallback</p>
            <div className="mt-5 space-y-3">
              {[
                "Exact preferences — gender, age, country, interests, language",
                "Keep gender + interests, relax location",
                "Widen the age range a little",
                "Open up interests",
                "Anyone compatible in the queue",
              ].map((l, i) => (
                <div key={l} className="flex items-center gap-3.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-brand/40 bg-brand/10 font-display text-[13px] font-extrabold text-brand">
                    {i + 1}
                  </span>
                  <p className="text-[14px] font-medium text-sub">{l}</p>
                </div>
              ))}
            </div>
            <p className="mt-6 rounded-xl border border-line bg-card/60 p-3.5 text-[13px] leading-relaxed text-sub">
              “Finding someone who matches your interests…” → “Expanding your search…” — hard safety limits are never relaxed.
            </p>
          </div>
        </div>
      </section>

      {/* interests playground */}
      <section className="border-y border-line bg-panel/50 py-20">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <p className="text-[13px] font-extrabold uppercase tracking-[0.18em] text-bloom">Interest graph</p>
          <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            Your interests are the matchmaking fuel.
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-[15px] text-sub">
            Tap a few — this is exactly how your profile teaches the engine who to find.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-2">
            {ALL_INTERESTS.map((i) => {
              const on = picks.includes(i.id);
              return (
                <button
                  key={i.id}
                  onClick={() => setPicks((p) => (on ? p.filter((x) => x !== i.id) : [...p, i.id]))}
                  className={cx(
                    "rounded-full border px-4 py-2 text-[13.5px] font-semibold transition-all duration-150 active:scale-95",
                    on ? "border-brand/60 bg-brand/15 text-brand" : "border-line bg-card text-sub hover:border-sub/40 hover:text-ink"
                  )}
                >
                  {i.label}
                </button>
              );
            })}
          </div>
          <p className="mt-6 text-[13.5px] font-semibold text-sub">
            {picks.length} selected — you'd match strongest with people sharing {picks.length > 0 ? "these" : "anything"}.
          </p>
        </div>
      </section>

      {/* safety */}
      <section id="safety" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-20 sm:px-6">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <p className="text-[13px] font-extrabold uppercase tracking-[0.18em] text-ok">Safety first, always</p>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
              Built like a product adults can trust.
            </h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-sub">
              Random chat has a reputation. We're engineering the opposite: verification, moderation and
              controls at every layer — not bolted on after launch.
            </p>
            <Button variant="outline" className="mt-7" onClick={() => nav("/auth?mode=signup")}>
              Join the beta <ArrowRight size={15} />
            </Button>
          </div>
          <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
            {[
              { icon: BadgeCheck, title: "Strictly 18+", desc: "Date of birth is validated server-side at signup and again at profile creation. Underage attempts are refused, not warned." },
              { icon: Flag, title: "Report on every call", desc: "Eleven report categories with optional context, reviewed by a moderation pipeline that weighs evidence before acting." },
              { icon: UserX, title: "Block that sticks", desc: "Blocks persist server-side across sessions and devices. Blocked users simply disappear from your queue forever." },
              { icon: Ban, title: "Fair enforcement", desc: "Warnings, temporary restrictions and bans follow confidence thresholds — no permanent bans from a single shaky signal." },
              { icon: Globe2, title: "Privacy by default", desc: "No phone numbers, emails or precise locations are ever shown to other users. Chats are ephemeral by design." },
            ].map((r) => (
              <div key={r.title} className="flex gap-4 p-5 transition-colors hover:bg-card/60">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ok/12 text-ok">
                  <r.icon size={19} />
                </span>
                <div>
                  <h3 className="font-display text-[15.5px] font-bold">{r.title}</h3>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-sub">{r.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* global */}
      <section className="border-t border-line bg-panel/50 py-16">
        <div className="mx-auto max-w-6xl px-4 text-center sm:px-6">
          <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">A queue that spans time zones.</h2>
          <div className="mt-7 flex flex-wrap justify-center gap-2">
            {COUNTRIES.map((c) => (
              <span key={c.code} className="rounded-full border border-line bg-card px-3.5 py-1.5 text-[13px] font-semibold text-sub">
                <span aria-hidden>{c.flag}</span> {c.label}
              </span>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {LANGUAGES.slice(0, 8).map((l) => (
              <span key={l.code} className="rounded-full border border-line bg-card px-3.5 py-1.5 text-[13px] font-medium text-sub/80">
                {l.label}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* final CTA */}
      <section className="px-4 py-20 sm:px-6">
        <div className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-brand px-6 py-16 text-center text-white sm:px-12">
          <div aria-hidden className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
          <div aria-hidden className="absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-bloom/40 blur-2xl" />
          <h2 className="relative font-display text-3xl font-extrabold tracking-tight sm:text-[44px] sm:leading-[1.08]">
            Someone interesting is
            <br className="hidden sm:block" /> online right now.
          </h2>
          <p className="relative mx-auto mt-4 max-w-md text-[15px] leading-relaxed text-white/80">
            Two minutes of setup. A lifetime of “wait, you like that too?”
          </p>
          <div className="relative mt-8 flex flex-wrap justify-center gap-3">
            <button
              onClick={() => nav("/auth?mode=signup")}
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 text-[15px] font-bold text-brand transition-transform hover:scale-[1.03] active:scale-95"
            >
              Start talking <ArrowRight size={17} />
            </button>
            <button
              onClick={() => scrollTo("how")}
              className="inline-flex h-12 items-center rounded-xl border border-white/40 px-6 text-[15px] font-bold text-white transition-colors hover:bg-white/10"
            >
              How it works
            </button>
          </div>
          <p className="relative mt-6 text-[12px] font-semibold text-white/60">Free during beta · 18+ only · be kind</p>
        </div>
      </section>

      {/* footer */}
      <footer className="border-t border-line bg-panel/60">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Logo size={26} />
            <p className="mt-3 max-w-xs text-[13.5px] leading-relaxed text-sub">
              Compatibility-first stranger chats for adults. Video, audio and text — moderated, scored, and refreshingly human.
            </p>
            <Badge tone="bad" className="mt-4">18+ only</Badge>
          </div>
          <div>
            <p className="mb-3 text-[12.5px] font-extrabold uppercase tracking-[0.14em] text-sub">Product</p>
            <ul className="space-y-2 text-[13.5px] font-medium">
              <li><button onClick={() => scrollTo("modes")} className="text-sub transition-colors hover:text-ink">Modes</button></li>
              <li><button onClick={() => scrollTo("matching")} className="text-sub transition-colors hover:text-ink">Matching</button></li>
              <li><Link to="/auth" className="text-sub transition-colors hover:text-ink">Sign in</Link></li>
            </ul>
          </div>
          <div>
            <p className="mb-3 text-[12.5px] font-extrabold uppercase tracking-[0.14em] text-sub">Safety</p>
            <ul className="space-y-2 text-[13.5px] font-medium">
              <li><button onClick={() => scrollTo("safety")} className="text-sub transition-colors hover:text-ink">Community guidelines</button></li>
              <li><button onClick={() => scrollTo("safety")} className="text-sub transition-colors hover:text-ink">Reporting</button></li>
              <li><button onClick={() => scrollTo("safety")} className="text-sub transition-colors hover:text-ink">Privacy</button></li>
            </ul>
          </div>
          <div>
            <p className="mb-3 text-[12.5px] font-extrabold uppercase tracking-[0.14em] text-sub">Status</p>
            <p className="flex items-center gap-2 text-[13.5px] font-semibold text-sub">
              <OnlineDot /> {online} online now
            </p>
            <p className="mt-2 text-[13.5px] text-sub">Beta · all systems nominal</p>
          </div>
        </div>
        <div className="border-t border-line py-4 text-center text-[12px] text-sub/70">
          © {new Date().getFullYear()} NepoTalk · Made for grown-ups who still like meeting people.
        </div>
      </footer>
    </div>
  );
}
