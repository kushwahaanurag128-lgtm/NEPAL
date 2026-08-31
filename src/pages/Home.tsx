import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AudioLines, ArrowRight, MessageCircle, Pencil, ShieldAlert, SlidersHorizontal, Video, Sparkles, Heart,
} from "lucide-react";
import { countryInfo, interestLabel } from "../lib/constants";
import type { Mode, Prefs } from "../lib/types";
import { ageFromDob, timeAgo } from "../lib/utils";
import { sim } from "../server/simulator";
import { track } from "../lib/analytics";
import { useAuth, useToast } from "../state/store";
import { Avatar, Badge, Button, Modal, OnlineDot, SectionTitle } from "../components/ui";
import PrefsEditor from "../components/PrefsEditor";

const MODES: Array<{
  mode: Mode;
  icon: typeof Video;
  title: string;
  desc: string;
  tone: string;
}> = [
  { mode: "video", icon: Video, title: "Video chat", desc: "Meet someone face-to-face with in-call chat and reactions.", tone: "bg-brand/12 text-brand" },
  { mode: "audio", icon: AudioLines, title: "Audio chat", desc: "Talk without video — voice, vibes and a live visualizer.", tone: "bg-pulse/12 text-pulse" },
  { mode: "text", icon: MessageCircle, title: "Text chat", desc: "Start a conversation the low-pressure way, in real time.", tone: "bg-bloom/12 text-bloom" },
];

export default function Home() {
  const nav = useNavigate();
  const { user } = useAuth();
  const { push } = useToast();
  const [online, setOnline] = useState(sim.onlineCount());
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>(sim.getPrefs(user?.id ?? ""));
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [stats, setStats] = useState({ sessions: 0, connections: 0, avgScore: 0 });
  const [conns, setConns] = useState<ReturnType<typeof sim.getConnections>>([]);

  useEffect(() => {
    const t = setInterval(() => setOnline(sim.onlineCount()), 4000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!user) return;
    setPrefs(sim.getPrefs(user.id));
    setStats(sim.userStats(user.id));
    setConns(sim.getConnections(user.id).slice(0, 3));
  }, [user]);

  if (!user) return null;
  const c = countryInfo(user.country);
  const age = ageFromDob(user.dob);

  const start = (mode: Mode) => {
    track("match_start", { mode });
    nav(`/call/${mode}`);
  };

  const savePrefs = async () => {
    if (!user) return;
    setSavingPrefs(true);
    try {
      await sim.updatePrefs(user.id, prefs);
      push("success", "Preferences saved", "Matchmaking will use them on your next search.");
      setPrefsOpen(false);
    } catch (e) {
      push("error", e instanceof Error ? e.message : "Couldn't save preferences");
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <div>
      {/* greeting */}
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-[13px] font-bold text-sub">
            <OnlineDot /> {online} people online now
          </p>
          <h1 className="mt-1.5 font-display text-[30px] font-extrabold leading-tight tracking-tight sm:text-[36px]">
            Who do you want to meet today, {user.name.split(" ")[0]}?
          </h1>
        </div>
        <Button variant="outline" onClick={() => setPrefsOpen(true)}>
          <SlidersHorizontal size={15} /> Match preferences
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        {/* modes */}
        <div className="space-y-4">
          <div className="stagger space-y-3.5">
            {MODES.map((m) => (
              <button
                key={m.mode}
                onClick={() => start(m.mode)}
                className="group flex w-full items-center gap-4 rounded-2xl border border-line bg-panel p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-lift active:scale-[0.995]"
              >
                <span className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl p-3.5 ${m.tone}`}>
                  <m.icon size={24} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-[17px] font-bold">{m.title}</span>
                  <span className="mt-0.5 block text-[13.5px] leading-snug text-sub">{m.desc}</span>
                </span>
                <ArrowRight size={18} className="shrink-0 text-sub transition-all group-hover:translate-x-1 group-hover:text-brand" />
              </button>
            ))}
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-warn/25 bg-warn/8 p-4">
            <ShieldAlert size={18} className="mt-0.5 shrink-0 text-warn" />
            <p className="text-[13px] leading-relaxed text-sub">
              <span className="font-bold text-ink">Keep it safe:</span> never share your phone number, address or
              socials early on. Use Report or Block anytime — it takes one tap and it sticks.
            </p>
          </div>

          {/* connections preview */}
          <section className="pt-2">
            <SectionTitle right={conns.length > 0 ? (
              <button onClick={() => nav("/connections")} className="text-[13px] font-bold text-brand transition-colors hover:text-brandhi">
                See all
              </button>
            ) : undefined}>
              Recent connections
            </SectionTitle>
            {conns.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line bg-card/40 p-5 text-center">
                <p className="text-sm font-semibold">No connections yet</p>
                <p className="mx-auto mt-1 max-w-xs text-[13px] leading-relaxed text-sub">
                  Rate a conversation 4★ or higher and that person lands here — so you can pick up where you left off.
                </p>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                {conns.map((cn) => (
                  <div key={cn.otherId} className="rounded-2xl border border-line bg-panel p-4 text-center transition-all hover:border-brand/40">
                    <div className="relative mx-auto w-fit">
                      <Avatar src={cn.avatar} name={cn.name} size={56} />
                      {cn.online && <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-panel bg-ok" />}
                    </div>
                    <p className="mt-2.5 truncate text-[14px] font-bold">{cn.name}</p>
                    <p className="text-[11.5px] text-sub">{cn.online ? "Online now" : timeAgo(cn.at)}</p>
                    <Button size="sm" variant="soft" full className="mt-3" onClick={() => startTextWith(cn.otherId)}>
                      <MessageCircle size={13} /> Say hi
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* profile summary */}
        <aside className="space-y-4">
          <div className="rounded-2xl border border-line bg-panel p-5">
            <div className="flex items-center gap-4">
              <Avatar src={user.avatar} name={user.name} size={64} ring />
              <div className="min-w-0">
                <p className="truncate font-display text-[19px] font-extrabold">{user.name}, {age}</p>
                <p className="text-[13px] text-sub"><span aria-hidden>{c.flag}</span> {c.label}</p>
              </div>
            </div>
            {user.bio && <p className="mt-4 text-[13.5px] leading-relaxed text-sub">{user.bio}</p>}
            <div className="mt-4 flex flex-wrap gap-1.5">
              {user.interests.slice(0, 5).map((i) => (
                <Badge key={i} tone="brand">{interestLabel(i)}</Badge>
              ))}
              {user.personality.slice(0, 2).map((p) => (
                <Badge key={p} tone="bloom">{p}</Badge>
              ))}
            </div>
            <Button variant="outline" full className="mt-5" onClick={() => nav("/profile")}>
              <Pencil size={14} /> Edit profile
            </Button>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Chats", value: stats.sessions, icon: MessageCircle },
              { label: "Avg match", value: stats.avgScore ? `${stats.avgScore}%` : "—", icon: Sparkles },
              { label: "Connections", value: stats.connections, icon: Heart },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border border-line bg-panel p-4 text-center">
                <s.icon size={16} className="mx-auto text-brand" />
                <p className="mt-2 font-display text-[20px] font-extrabold tabular-nums">{s.value}</p>
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-sub">{s.label}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-line bg-panel p-5">
            <p className="text-[12.5px] font-extrabold uppercase tracking-[0.14em] text-sub">Your matching recipe</p>
            <div className="mt-3 space-y-1.5 text-[13.5px] font-medium text-sub">
              <p>Looking for: <span className="font-bold text-ink">{prefs.gender === "any" ? "Anyone" : prefs.gender === "female" ? "Women" : prefs.gender === "male" ? "Men" : "Non-binary"}</span></p>
              <p>Age: <span className="font-bold text-ink">{prefs.ageMin}–{prefs.ageMax}</span></p>
              <p>Places: <span className="font-bold text-ink">{prefs.countries.length === 0 ? "Anywhere" : prefs.countries.map((x) => countryInfo(x).label).join(", ")}</span></p>
              <p>Interests: <span className="font-bold text-ink">{prefs.interests.length === 0 ? "Open to all" : prefs.interests.slice(0, 3).map(interestLabel).join(", ")}{prefs.interests.length > 3 ? "…" : ""}</span></p>
            </div>
            <Button size="sm" variant="soft" className="mt-4" onClick={() => setPrefsOpen(true)}>
              <SlidersHorizontal size={13} /> Adjust
            </Button>
          </div>
        </aside>
      </div>

      <Modal
        open={prefsOpen}
        onClose={() => setPrefsOpen(false)}
        title="Match preferences"
        wide
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPrefsOpen(false)}>Cancel</Button>
            <Button onClick={savePrefs} loading={savingPrefs}>Save preferences</Button>
          </div>
        }
      >
        <PrefsEditor value={prefs} onChange={setPrefs} />
      </Modal>
    </div>
  );

  function startTextWith(otherId: string) {
    track("match_start", { mode: "text", direct: true });
    nav(`/call/text`, { state: { targetId: otherId } });
  }
}
