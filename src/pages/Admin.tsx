import { useEffect, useMemo, useState } from "react";
import {
  Activity, Database, FileWarning, Gauge, RefreshCw, Save, Search, ShieldHalf, Users as UsersIcon, Wrench, Ban as BanIcon,
} from "lucide-react";
import { DEFAULT_SETTINGS } from "../lib/constants";
import type { AdminStats, BanRec, MatchWeights, SystemSettings } from "../lib/types";
import { cx, timeAgo } from "../lib/utils";
import { sim } from "../server/simulator";
import { useAuth, useToast } from "../state/store";
import { Avatar, Badge, Button, Field, Modal, Seg, TextInput, Toggle, inputCls } from "../components/ui";

type Tab = "overview" | "users" | "reports" | "bans" | "system";

const TABS: Array<{ id: Tab; label: string; icon: typeof Gauge }> = [
  { id: "overview", label: "Overview", icon: Gauge },
  { id: "users", label: "Users", icon: UsersIcon },
  { id: "reports", label: "Reports", icon: FileWarning },
  { id: "bans", label: "Bans", icon: BanIcon },
  { id: "system", label: "System", icon: Wrench },
];

export default function Admin() {
  const { user } = useAuth();
  const { push } = useToast();
  const [tab, setTab] = useState<Tab>("overview");
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [log, setLog] = useState<ReturnType<typeof sim.adminLog>>([]);
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<ReturnType<typeof sim.adminUsers>>([]);
  const [reportFilter, setReportFilter] = useState<"open" | "resolved" | "rejected" | "all">("open");
  const [reports, setReports] = useState<ReturnType<typeof sim.adminReports>>([]);
  const [bans, setBans] = useState<ReturnType<typeof sim.adminBans>>([]);
  const [banTarget, setBanTarget] = useState<{ id: string; name: string } | null>(null);
  const [banType, setBanType] = useState<BanRec["type"]>("temp");
  const [banMinutes, setBanMinutes] = useState(30);
  const [banReason, setBanReason] = useState("");
  const [resolveTarget, setResolveTarget] = useState<{ id: string; status: "resolved" | "rejected" } | null>(null);
  const [resolution, setResolution] = useState("");
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SETTINGS);

  const refresh = () => {
    if (!user) return;
    try {
      setStats(sim.adminStats(user.id));
      setLog(sim.adminLog(user.id));
      setRows(sim.adminUsers(user.id, query));
      setReports(sim.adminReports(user.id, reportFilter));
      setBans(sim.adminBans(user.id));
    } catch {
      /* not admin — route guard handles it */
    }
  };

  useEffect(() => {
    setSettings(sim.getSettings());
    refresh();
    const t = setInterval(refresh, 3000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportFilter, tab]);

  const spark = useMemo(() => {
    const s = stats?.connectSamples ?? [];
    if (s.length < 2) return null;
    const max = Math.max(...s, 1);
    const pts = s.map((v, i) => `${(i / (s.length - 1)) * 100},${34 - (v / max) * 30}`).join(" ");
    return pts;
  }, [stats]);

  if (!user) return null;

  const saveSettings = () => {
    sim.adminSetSettings(user.id, settings);
    push("success", "System settings applied", "Live matchmaking now uses the new weights and policy.");
  };

  const applyBan = () => {
    if (!banTarget) return;
    try {
      sim.adminBan(user.id, banTarget.id, banType, banReason || "Policy violation", banMinutes);
      push("success", `Sanction applied to ${banTarget.name}`);
      setBanTarget(null);
      setBanReason("");
      refresh();
    } catch (e) {
      push("error", e instanceof Error ? e.message : "Couldn't apply sanction");
    }
  };

  const resolveReport = () => {
    if (!resolveTarget) return;
    sim.adminResolveReport(user.id, resolveTarget.id, resolveTarget.status, resolution);
    push("success", `Report ${resolveTarget.status}`);
    setResolveTarget(null);
    setResolution("");
    refresh();
  };

  const setW = (k: keyof MatchWeights, v: number) =>
    setSettings((s) => ({ ...s, weights: { ...s.weights, [k]: v } }));

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2.5 font-display text-[28px] font-extrabold tracking-tight">
            <ShieldHalf size={24} className="text-brand" /> Admin console
          </h1>
          <p className="mt-1 text-sm text-sub">Moderation, enforcement and live system health.</p>
        </div>
        <Button variant="outline" size="sm" onClick={refresh}><RefreshCw size={13} /> Refresh</Button>
      </div>

      <div className="no-scrollbar mb-6 flex gap-2 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cx(
              "flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-[13.5px] font-bold transition-all",
              tab === t.id ? "border-brand/60 bg-brand/12 text-brand" : "border-line bg-card/60 text-sub hover:text-ink"
            )}
          >
            <t.icon size={15} /> {t.label}
            {t.id === "reports" && stats && stats.openReports > 0 && (
              <span className="rounded-full bg-bad px-1.5 py-0.5 text-[10.5px] font-extrabold text-white">{stats.openReports}</span>
            )}
          </button>
        ))}
      </div>

      {tab === "overview" && stats && (
        <div className="a-fadeup space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: "Online", value: stats.online, tone: "text-ok" },
              { label: "In queue", value: stats.queue, tone: "text-brand" },
              { label: "Active calls", value: stats.sessionsActive, tone: "text-bloom" },
              { label: "Total sessions", value: stats.sessionsTotal, tone: "text-ink" },
              { label: "Avg connect", value: stats.avgConnectMs ? `${stats.avgConnectMs}ms` : "—", tone: "text-pulse" },
              { label: "Open reports", value: stats.openReports, tone: stats.openReports > 0 ? "text-bad" : "text-ink" },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border border-line bg-panel p-4">
                <p className={cx("font-display text-[24px] font-extrabold tabular-nums", s.tone)}>{s.value}</p>
                <p className="mt-0.5 text-[11px] font-bold uppercase tracking-[0.1em] text-sub">{s.label}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-line bg-panel p-5">
              <p className="flex items-center gap-2 text-[13px] font-extrabold uppercase tracking-[0.12em] text-sub">
                <Activity size={14} /> Connection time (recent {stats.connectSamples.length})
              </p>
              {spark ? (
                <svg viewBox="0 0 100 36" className="mt-3 h-24 w-full" preserveAspectRatio="none">
                  <polyline points={spark} fill="none" stroke="var(--color-brand)" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
                </svg>
              ) : (
                <p className="mt-6 text-center text-[13px] text-sub">Waiting for connection samples — start a call to populate.</p>
              )}
            </div>
            <div className="rounded-2xl border border-line bg-panel p-5">
              <p className="flex items-center gap-2 text-[13px] font-extrabold uppercase tracking-[0.12em] text-sub">
                <Database size={14} /> Live event log
              </p>
              <ul className="mt-3 max-h-40 space-y-1.5 overflow-y-auto">
                {log.slice(0, 14).map((l, i) => (
                  <li key={i} className="flex gap-2 text-[12.5px]">
                    <span className="shrink-0 font-mono text-sub/70">{new Date(l.at).toLocaleTimeString()}</span>
                    <Badge tone={l.kind === "moderation" ? "warn" : l.kind === "match" ? "brand" : "default"} className="h-fit">{l.kind}</Badge>
                    <span className="truncate font-medium text-sub">{l.msg}</span>
                  </li>
                ))}
                {log.length === 0 && <li className="text-[13px] text-sub">No events yet.</li>}
              </ul>
            </div>
          </div>
        </div>
      )}

      {tab === "users" && (
        <div className="a-fadeup space-y-4">
          <div className="relative max-w-sm">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sub" />
            <input value={query} onChange={(e) => { setQuery(e.target.value); setRows(sim.adminUsers(user.id, e.target.value)); }} placeholder="Search name, email or id…" className={cx(inputCls, "pl-10")} />
          </div>
          <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
            <table className="w-full min-w-[760px] text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-line text-[11.5px] uppercase tracking-[0.1em] text-sub">
                  <th className="px-4 py-3 font-extrabold">User</th>
                  <th className="px-4 py-3 font-extrabold">Country</th>
                  <th className="px-4 py-3 font-extrabold">Age</th>
                  <th className="px-4 py-3 font-extrabold">Sessions</th>
                  <th className="px-4 py-3 font-extrabold">Open reports</th>
                  <th className="px-4 py-3 font-extrabold">Status</th>
                  <th className="px-4 py-3 font-extrabold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.id} className="transition-colors hover:bg-card/50">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar src={r.avatar} name={r.name} size={32} />
                        <div>
                          <p className="font-bold">{r.name} {r.isBot && <Badge tone="bloom" className="ml-1">sim peer</Badge>}</p>
                          <p className="text-[12px] text-sub">{r.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-medium text-sub">{r.country}</td>
                    <td className="px-4 py-2.5 tabular-nums text-sub">{r.age}</td>
                    <td className="px-4 py-2.5 tabular-nums text-sub">{r.sessions}</td>
                    <td className="px-4 py-2.5">{r.reportsAgainst > 0 ? <Badge tone="bad">{r.reportsAgainst}</Badge> : <span className="text-sub/60">—</span>}</td>
                    <td className="px-4 py-2.5">
                      {r.banned ? <Badge tone="bad">Banned</Badge> : r.status === "suspended" ? <Badge tone="warn">Suspended</Badge> : <Badge tone="ok">Active</Badge>}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex gap-1.5">
                        {!r.isBot && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => { sim.adminSetStatus(user.id, r.id, r.status === "active" ? "suspended" : "active"); refresh(); }}>
                              {r.status === "active" ? "Suspend" : "Reactivate"}
                            </Button>
                            <Button size="sm" variant="dangerSoft" onClick={() => setBanTarget({ id: r.id, name: r.name })}>Sanction</Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "reports" && (
        <div className="a-fadeup space-y-4">
          <Seg
            value={reportFilter}
            onChange={setReportFilter}
            options={[
              { value: "open", label: "Open" },
              { value: "resolved", label: "Resolved" },
              { value: "rejected", label: "Rejected" },
              { value: "all", label: "All" },
            ]}
          />
          {reports.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-card/40 p-10 text-center text-sm font-semibold text-sub">
              No {reportFilter === "all" ? "" : reportFilter + " "}reports. A quiet queue is a good queue.
            </div>
          ) : (
            <ul className="space-y-3">
              {reports.map((r) => (
                <li key={r.id} className="rounded-2xl border border-line bg-panel p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={r.status === "open" ? "bad" : r.status === "resolved" ? "ok" : "default"} className="capitalize">{r.status}</Badge>
                    <Badge tone="warn">{r.category}</Badge>
                    <span className="text-[12.5px] text-sub">{timeAgo(r.at)}</span>
                    <span className="ml-auto flex gap-1.5">
                      {r.status === "open" && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => setResolveTarget({ id: r.id, status: "rejected" })}>Reject</Button>
                          <Button size="sm" onClick={() => setResolveTarget({ id: r.id, status: "resolved" })}>Resolve</Button>
                        </>
                      )}
                    </span>
                  </div>
                  <p className="mt-2.5 text-[13.5px]">
                    <span className="font-bold">{r.reporterName}</span> reported <span className="font-bold text-bad">{r.targetName}</span>
                  </p>
                  {r.note && <p className="mt-1.5 rounded-lg bg-card/70 p-2.5 text-[13px] italic text-sub">“{r.note}”</p>}
                  {r.resolution && <p className="mt-1.5 text-[12.5px] font-medium text-sub">Moderation note: {r.resolution}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === "bans" && (
        <div className="a-fadeup">
          {bans.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-card/40 p-10 text-center text-sm font-semibold text-sub">
              No sanctions on record.
            </div>
          ) : (
            <ul className="space-y-2.5">
              {bans.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-panel p-4">
                  <Badge tone={b.type === "perm" ? "bad" : b.type === "temp" ? "warn" : "default"} className="uppercase">{b.type}</Badge>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-bold">{b.name}</p>
                    <p className="text-[12.5px] text-sub">
                      {b.reason} · {timeAgo(b.at)}
                      {b.type === "temp" && b.until && b.active && ` · until ${new Date(b.until).toLocaleString()}`}
                    </p>
                  </div>
                  {b.active ? (
                    <Button size="sm" variant="outline" onClick={() => { sim.adminLiftBan(user.id, b.id); refresh(); push("info", "Sanction lifted"); }}>
                      Lift
                    </Button>
                  ) : (
                    <Badge>Expired / lifted</Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === "system" && (
        <div className="a-fadeup grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-line bg-panel p-5">
            <p className="flex items-center gap-2 text-[13px] font-extrabold uppercase tracking-[0.12em] text-sub">
              <Gauge size={14} /> Matchmaking weights
            </p>
            <p className="mt-1 text-[12.5px] text-sub">Applied instantly to live scoring. Total is auto-normalized.</p>
            <div className="mt-4 space-y-3">
              {(Object.keys(settings.weights) as Array<keyof MatchWeights>).map((k) => (
                <div key={k}>
                  <div className="mb-1 flex justify-between text-[12.5px] font-bold">
                    <span className="capitalize">{k}</span>
                    <span className="tabular-nums text-brand">{settings.weights[k]}</span>
                  </div>
                  <input type="range" min={0} max={40} value={settings.weights[k]} onChange={(e) => setW(k, Number(e.target.value))} className="w-full" aria-label={`${k} weight`} />
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-3 border-t border-line pt-4">
              <Field label="Connection timeout (seconds)">
                <TextInput type="number" min={4} max={30} value={settings.connectTimeoutSec} onChange={(e) => setSettings((s) => ({ ...s, connectTimeoutSec: Number(e.target.value) }))} />
              </Field>
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-panel p-5">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-2 text-[13px] font-extrabold uppercase tracking-[0.12em] text-sub">
                <ShieldHalf size={14} /> Face-presence policy
              </p>
              <Toggle checked={settings.facePolicy.enabled} onChange={(v) => setSettings((s) => ({ ...s, facePolicy: { ...s.facePolicy, enabled: v } }))} label="Enable face policy" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Field label="Check every (s)">
                <TextInput type="number" min={1} max={10} value={settings.facePolicy.checkEverySec} onChange={(e) => setSettings((s) => ({ ...s, facePolicy: { ...s.facePolicy, checkEverySec: Number(e.target.value) } }))} />
              </Field>
              <Field label="Warn after (s)">
                <TextInput type="number" min={5} max={300} value={settings.facePolicy.warnAfterSec} onChange={(e) => setSettings((s) => ({ ...s, facePolicy: { ...s.facePolicy, warnAfterSec: Number(e.target.value) } }))} />
              </Field>
              <Field label="Restrict after (s)">
                <TextInput type="number" min={10} max={600} value={settings.facePolicy.restrictAfterSec} onChange={(e) => setSettings((s) => ({ ...s, facePolicy: { ...s.facePolicy, restrictAfterSec: Number(e.target.value) } }))} />
              </Field>
              <Field label="Restriction length (s)">
                <TextInput type="number" min={5} max={300} value={settings.facePolicy.restrictForSec} onChange={(e) => setSettings((s) => ({ ...s, facePolicy: { ...s.facePolicy, restrictForSec: Number(e.target.value) } }))} />
              </Field>
            </div>
            <p className="mt-4 rounded-xl border border-line bg-card/60 p-3 text-[12.5px] leading-relaxed text-sub">
              Policy intent: persistent absence of a visible face (~1 min) → short pause (~30s). Detection itself runs
              on-device; only violation counts reach moderation.
            </p>
            <Button className="mt-5" onClick={saveSettings}><Save size={15} /> Apply to production config</Button>
          </div>
        </div>
      )}

      {/* sanction modal */}
      <Modal
        open={banTarget !== null}
        onClose={() => setBanTarget(null)}
        title={`Sanction ${banTarget?.name ?? ""}`}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setBanTarget(null)}>Cancel</Button>
            <Button variant="danger" onClick={applyBan}>Apply sanction</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Field label="Type">
            <Seg
              value={banType}
              onChange={(t) => setBanType(t as BanRec["type"])}
              options={[
                { value: "warning", label: "Warning" },
                { value: "temp", label: "Temp ban" },
                { value: "perm", label: "Permanent" },
              ]}
              className="w-full"
            />
          </Field>
          {banType === "temp" && (
            <Field label="Duration (minutes)">
              <TextInput type="number" min={5} max={10080} value={banMinutes} onChange={(e) => setBanMinutes(Number(e.target.value))} />
            </Field>
          )}
          <Field label="Reason (visible to moderators)">
            <TextInput value={banReason} onChange={(e) => setBanReason(e.target.value)} placeholder="e.g. repeated harassment reports (3 open)" />
          </Field>
          {banType === "perm" && (
            <p className="rounded-xl bg-bad/10 p-3 text-[12.5px] font-semibold leading-relaxed text-bad">
              Permanent bans require strong evidence. One unverified signal is never enough — review the user's open reports first.
            </p>
          )}
        </div>
      </Modal>

      {/* resolve modal */}
      <Modal
        open={resolveTarget !== null}
        onClose={() => setResolveTarget(null)}
        title={resolveTarget?.status === "resolved" ? "Resolve report" : "Reject report"}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResolveTarget(null)}>Cancel</Button>
            <Button onClick={resolveReport}>Confirm</Button>
          </div>
        }
      >
        <Field label="Moderation note">
          <TextInput value={resolution} onChange={(e) => setResolution(e.target.value)} placeholder="What did you find?" />
        </Field>
      </Modal>
    </div>
  );
}
