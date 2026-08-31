import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Armchair, Compass, Heart, MessageCircle, Trash2, Sparkles } from "lucide-react";
import { INTEREST_CATS, countryInfo, interestLabel } from "../lib/constants";
import { timeAgo } from "../lib/utils";
import { sim } from "../server/simulator";
import { track } from "../lib/analytics";
import { useAuth, useToast } from "../state/store";
import { Avatar, Badge, Button, EmptyState, OnlineDot, SectionTitle } from "../components/ui";

/* ------------------------------ discover --------------------------- */

export function DiscoverPage() {
  const nav = useNavigate();
  const [stats, setStats] = useState<ReturnType<typeof sim.loungeStats>>([]);

  useEffect(() => {
    const load = () => setStats(sim.loungeStats());
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  const onlineOf = (id: string) => stats.find((s) => s.interest === id)?.online ?? 0;

  const enter = (interest: string) => {
    track("match_start", { mode: "text", lounge: interest });
    nav("/call/text", { state: { lounge: interest } });
  };

  return (
    <div>
      <div className="mb-7">
        <h1 className="font-display text-[28px] font-extrabold tracking-tight">Discover</h1>
        <p className="mt-1 text-sm text-sub">
          Interest lounges — jump into a text queue narrowed to one topic. Counts update live.
        </p>
      </div>

      <div className="space-y-8">
        {INTEREST_CATS.map((cat) => (
          <section key={cat.id}>
            <SectionTitle>{cat.label}</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {cat.items.map((i) => {
                const n = onlineOf(i.id);
                return (
                  <button
                    key={i.id}
                    onClick={() => enter(i.id)}
                    className="group rounded-2xl border border-line bg-panel p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-lift active:scale-[0.98]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-[15.5px] font-bold">{i.label}</span>
                      <Armchair size={16} className="text-sub transition-colors group-hover:text-brand" />
                    </div>
                    <p className="mt-2.5 flex items-center gap-1.5 text-[12.5px] font-semibold text-sub">
                      <OnlineDot online={n > 0} /> {n} {n === 1 ? "person" : "people"} in this lounge
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

/* ----------------------------- connections ------------------------- */

export function ConnectionsPage() {
  const nav = useNavigate();
  const { user } = useAuth();
  const { push } = useToast();
  const [conns, setConns] = useState<ReturnType<typeof sim.getConnections>>([]);

  useEffect(() => {
    if (user) setConns(sim.getConnections(user.id));
  }, [user]);

  if (!user) return null;

  const sayHi = (otherId: string, name: string, online: boolean) => {
    if (!online) {
      push("info", `${name} is offline`, "They'll appear in your queue when they're back.");
      return;
    }
    track("match_start", { mode: "text", direct: true });
    nav("/call/text", { state: { targetId: otherId } });
  };

  const remove = (otherId: string, name: string) => {
    sim.removeConnection(user.id, otherId);
    setConns(sim.getConnections(user.id));
    push("info", `Removed ${name} from connections`);
  };

  return (
    <div>
      <div className="mb-7">
        <h1 className="font-display text-[28px] font-extrabold tracking-tight">Connections</h1>
        <p className="mt-1 text-sm text-sub">People you rated 4★ or higher. Pick up where you left off.</p>
      </div>

      {conns.length === 0 ? (
        <EmptyState
          icon={<Heart size={26} />}
          title="No connections yet"
          desc="Have a great conversation and rate it 4★ or higher — that person will show up here so you can talk again."
          action={
            <Button onClick={() => nav("/home")}>
              <Sparkles size={15} /> Start matching
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {conns.map((c) => {
            const ci = countryInfo(c.country);
            return (
              <div key={c.otherId} className="a-fadeup rounded-2xl border border-line bg-panel p-5 transition-all hover:border-brand/40">
                <div className="flex items-center gap-3.5">
                  <div className="relative">
                    <Avatar src={c.avatar} name={c.name} size={54} />
                    {c.online && <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-panel bg-ok" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-[16px] font-extrabold">{c.name}</p>
                    <p className="text-[12.5px] text-sub">
                      <span aria-hidden>{ci.flag}</span> {ci.label} · {c.score}% match
                    </p>
                  </div>
                  <button
                    onClick={() => remove(c.otherId, c.name)}
                    aria-label={`Remove ${c.name}`}
                    className="rounded-lg p-1.5 text-sub/60 transition-colors hover:bg-bad/10 hover:text-bad"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {c.interests.slice(0, 3).map((i) => <Badge key={i} tone="brand">{interestLabel(i)}</Badge>)}
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <p className="text-[12px] font-semibold text-sub">{c.online ? "Online now" : `Last met ${timeAgo(c.at)}`}</p>
                  <Button size="sm" variant={c.online ? "primary" : "outline"} onClick={() => sayHi(c.otherId, c.name, c.online)}>
                    <MessageCircle size={13} /> Say hi
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* -------------------------------- 404 ------------------------------ */

export function NotFoundPage() {
  const nav = useNavigate();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand/12 text-brand">
        <Compass size={30} />
      </span>
      <h1 className="mt-5 font-display text-3xl font-extrabold">Lost in the queue</h1>
      <p className="mt-2 max-w-xs text-sm text-sub">That page doesn't exist. Let's get you back to meeting people.</p>
      <Button className="mt-6" onClick={() => nav("/home")}>Go home</Button>
    </div>
  );
}
