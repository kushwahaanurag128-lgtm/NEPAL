import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Camera, Eye, KeyRound, LogOut, Mic, Monitor, Moon, Palette, ShieldCheck, SlidersHorizontal,
  Sun, Trash2, UserX, Video, Volume2, ChevronDown,
} from "lucide-react";
import { APP_NAME, COUNTRIES, countryInfo } from "../lib/constants";
import type { DeviceMap, Prefs } from "../lib/types";
import { cx, maskEmail, timeAgo } from "../lib/utils";
import { sim } from "../server/simulator";
import { listDevices, getLocalMedia, stopStream } from "../lib/rtc";
import { useAuth, useTheme, useToast } from "../state/store";
import { Avatar, Badge, Button, Modal, OnlineDot, Toggle, inputCls } from "../components/ui";
import PrefsEditor from "../components/PrefsEditor";

type Section = "account" | "privacy" | "prefs" | "devices" | "appearance" | "safety";

const SECTIONS: Array<{ id: Section; label: string; icon: typeof Moon }> = [
  { id: "account", label: "Account", icon: KeyRound },
  { id: "privacy", label: "Privacy", icon: Eye },
  { id: "prefs", label: "Match preferences", icon: SlidersHorizontal },
  { id: "devices", label: "Camera & audio", icon: Mic },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "safety", label: "Safety", icon: ShieldCheck },
];

export default function Settings() {
  const { user, signOut, setUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const { push } = useToast();
  const nav = useNavigate();
  const [section, setSection] = useState<Section>("account");
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [blocked, setBlocked] = useState<ReturnType<typeof sim.listBlocked>>([]);
  const [devices, setDevices] = useState<DeviceMap>({ cameras: [], mics: [], speakers: [] });
  const [camId, setCamId] = useState(localStorage.getItem("nt:device:cam") ?? "");
  const [micId, setMicId] = useState(localStorage.getItem("nt:device:mic") ?? "");
  const [spkId, setSpkId] = useState(localStorage.getItem("nt:device:spk") ?? "");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [busy, setBusy] = useState(false);
  const previewRef = useRef<HTMLVideoElement>(null);
  const previewStream = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!user) return;
    setPrefs(sim.getPrefs(user.id));
    setBlocked(sim.listBlocked(user.id));
    void listDevices().then(setDevices);
  }, [user, section]);

  useEffect(() => {
    if (previewOpen) {
      getLocalMedia("video", { cameraId: camId || undefined, micId: micId || undefined })
        .then((s) => {
          previewStream.current = s;
          if (previewRef.current) {
            previewRef.current.srcObject = s;
            previewRef.current.play().catch(() => {});
          }
        })
        .catch(() => push("error", "Couldn't open a preview", "Check permissions and devices."));
    }
    return () => {
      stopStream(previewStream.current);
      previewStream.current = null;
    };
  }, [previewOpen, camId, micId, push]);

  const [granting, setGranting] = useState(false);
  const devicesEmpty =
    devices.cameras.length === 0 && devices.mics.length === 0 && devices.speakers.length === 0;

  const grantAccess = async () => {
    setGranting(true);
    try {
      // Trigger the browser permission prompt; labels + full device list
      // only become available to the page after permission is granted.
      const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      s.getTracks().forEach((t) => t.stop());
      const next = await listDevices();
      setDevices(next);
      push(
        "success",
        "Devices found",
        `${next.cameras.length} camera(s), ${next.mics.length} mic(s) available.`
      );
    } catch (e) {
      push(
        "error",
        "Permission not granted",
        e instanceof DOMException && e.name === "NotAllowedError"
          ? "The browser blocked camera/mic access. Allow it in the site settings, then retry."
          : "No camera or microphone is available on this device."
      );
    } finally {
      setGranting(false);
    }
  };

  if (!user || !prefs) return null;
  const settings = sim.getSettings();

  const savePrefs = async () => {
    setSavingPrefs(true);
    try {
      await sim.updatePrefs(user.id, prefs);
      push("success", "Preferences saved");
    } catch (e) {
      push("error", e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setSavingPrefs(false);
    }
  };

  const savePrivacy = async (patch: { showOnline?: boolean; discoverable?: boolean }) => {
    try {
      const p = await sim.updateProfile(user.id, patch);
      setUser(p);
      push("success", "Privacy updated");
    } catch (e) {
      push("error", e instanceof Error ? e.message : "Couldn't update");
    }
  };

  const unblock = async (id: string) => {
    await sim.unblockUser(user.id, id);
    setBlocked(sim.listBlocked(user.id));
    push("info", "User unblocked", "They can appear in your matches again.");
  };

  const pickDevice = (kind: "cam" | "mic" | "spk", id: string) => {
    localStorage.setItem(`nt:device:${kind}`, id);
    if (kind === "cam") setCamId(id);
    if (kind === "mic") setMicId(id);
    if (kind === "spk") setSpkId(id);
    push("success", "Device saved", "It will be used on your next call.");
  };

  const doDelete = async () => {
    setBusy(true);
    try {
      await new Promise((r) => setTimeout(r, 400));
      sim.deleteAccount(user.id);
      signOut();
      nav("/");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h1 className="mb-6 font-display text-[28px] font-extrabold tracking-tight">Settings</h1>

      {/* section picker */}
      <div className="no-scrollbar mb-6 flex gap-2 overflow-x-auto lg:hidden">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            onClick={() => setSection(s.id)}
            className={cx(
              "flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-[13px] font-bold transition-all",
              section === s.id ? "border-brand/60 bg-brand/12 text-brand" : "border-line bg-card/60 text-sub"
            )}
          >
            <s.icon size={14} /> {s.label}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <nav className="hidden space-y-1 lg:block">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              onClick={() => setSection(s.id)}
              className={cx(
                "flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[14px] font-semibold transition-all",
                section === s.id ? "bg-brand/12 text-brand" : "text-sub hover:bg-card hover:text-ink"
              )}
            >
              <s.icon size={17} /> {s.label}
            </button>
          ))}
        </nav>

        <div key={section} className="a-fadeup min-w-0">
          {section === "account" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-line bg-panel p-5">
                <div className="flex items-center gap-4">
                  <Avatar src={user.avatar} name={user.name} size={56} />
                  <div>
                    <p className="font-display text-[17px] font-extrabold">{user.name}</p>
                    <p className="text-[13px] text-sub">{maskEmail(user.email)}</p>
                  </div>
                  <Badge tone="brand" className="ml-auto capitalize">{user.provider} login</Badge>
                </div>
                <div className="mt-4 grid gap-3 border-t border-line pt-4 text-[13.5px] sm:grid-cols-3">
                  <div><p className="font-bold text-sub">Member since</p><p className="mt-0.5 font-semibold">{new Date(user.createdAt).toLocaleDateString()}</p></div>
                  <div><p className="font-bold text-sub">Country</p><p className="mt-0.5 font-semibold">{countryInfo(user.country).flag} {countryInfo(user.country).label}</p></div>
                  <div><p className="font-bold text-sub">Status</p><p className="mt-0.5 font-semibold capitalize text-ok">Active</p></div>
                </div>
              </div>

              <div className="rounded-2xl border border-line bg-panel p-5">
                <Button variant="outline" onClick={() => { signOut(); nav("/"); }}>
                  <LogOut size={15} /> Sign out
                </Button>
              </div>

              <div className="rounded-2xl border border-bad/30 bg-bad/5 p-5">
                <h3 className="font-display text-[15px] font-bold text-bad">Danger zone</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-sub">
                  Deleting your account wipes your profile, connections and preferences immediately. Reports you filed are anonymized but kept for moderation.
                </p>
                <Button variant="dangerSoft" className="mt-4" onClick={() => setDeleteOpen(true)}>
                  <Trash2 size={15} /> Delete account
                </Button>
              </div>
            </div>
          )}

          {section === "privacy" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-line bg-panel p-5">
                <div className="flex items-center justify-between gap-4 py-2">
                  <div>
                    <p className="text-[14.5px] font-bold">Show online status</p>
                    <p className="mt-0.5 text-[13px] text-sub">Lets connections see when you're around.</p>
                  </div>
                  <Toggle checked={user.showOnline} onChange={(v) => savePrivacy({ showOnline: v })} label="Show online status" />
                </div>
                <div className="flex items-center justify-between gap-4 border-t border-line py-2">
                  <div>
                    <p className="text-[14.5px] font-bold">Profile discoverable</p>
                    <p className="mt-0.5 text-[13px] text-sub">Turn off to pause appearing in matchmaking entirely.</p>
                  </div>
                  <Toggle checked={user.discoverable} onChange={(v) => savePrivacy({ discoverable: v })} label="Profile discoverable" />
                </div>
              </div>

              <div className="rounded-2xl border border-line bg-panel p-5">
                <h3 className="flex items-center gap-2 font-display text-[15px] font-bold"><UserX size={16} className="text-bad" /> Blocked users</h3>
                {blocked.length === 0 ? (
                  <p className="mt-3 text-[13.5px] text-sub">You haven't blocked anyone. Blocked users can never match with you again.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-line">
                    {blocked.map((b) => (
                      <li key={b.id} className="flex items-center gap-3 py-2.5">
                        <Avatar src={b.avatar} name={b.name} size={38} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-bold">{b.name}</p>
                          <p className="text-[12px] text-sub">Blocked {timeAgo(b.at)}</p>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => void unblock(b.id)}>Unblock</Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {section === "prefs" && (
            <div className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
              <PrefsEditor value={prefs} onChange={setPrefs} />
              <div className="mt-6 flex justify-end">
                <Button onClick={savePrefs} loading={savingPrefs}>Save preferences</Button>
              </div>
            </div>
          )}

          {section === "devices" && (
            <div className="space-y-4">
              {devicesEmpty ? (
                <div className="a-fadeup rounded-2xl border border-dashed border-warn/50 bg-warn/8 p-6">
                  <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-warn/15 text-warn">
                      <Mic size={22} />
                    </span>
                    <div className="flex-1">
                      <h3 className="font-display text-[15.5px] font-bold">No devices listed yet</h3>
                      <p className="mt-1 text-[13px] leading-relaxed text-sub">
                        Browsers hide device names until you allow camera &amp; microphone access for this site.
                        Grant permission once and every picker below fills with your real devices.
                      </p>
                    </div>
                    <Button onClick={grantAccess} loading={granting} className="shrink-0">
                      {granting ? "Waiting for browser…" : "Enable device access"}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-2xl border border-ok/30 bg-ok/8 px-4 py-3">
                  <OnlineDot />
                  <p className="text-[13px] font-semibold">
                    {devices.cameras.length} camera{devices.cameras.length === 1 ? "" : "s"} · {devices.mics.length} microphone{devices.mics.length === 1 ? "" : "s"} · {devices.speakers.length} speaker{devices.speakers.length === 1 ? "" : "s"} detected
                  </p>
                  <button onClick={grantAccess} className="ml-auto text-[12.5px] font-bold text-brand underline-offset-2 hover:underline">
                    Rescan
                  </button>
                </div>
              )}

              <div className="rounded-2xl border border-line bg-panel p-5">
                <h3 className="flex items-center gap-2 font-display text-[15px] font-bold"><Video size={16} className="text-brand" /> Camera</h3>
                <select value={camId} onChange={(e) => pickDevice("cam", e.target.value)} className={cx(inputCls, "mt-3")} aria-label="Camera">
                  <option value="">{devices.cameras.length ? "System default" : "Default (permission needed to list)"}</option>
                  {devices.cameras.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${d.deviceId.slice(0, 6)}`}</option>)}
                </select>
              </div>
              <div className="rounded-2xl border border-line bg-panel p-5">
                <h3 className="flex items-center gap-2 font-display text-[15px] font-bold"><Mic size={16} className="text-brand" /> Microphone</h3>
                <select value={micId} onChange={(e) => pickDevice("mic", e.target.value)} className={cx(inputCls, "mt-3")} aria-label="Microphone">
                  <option value="">{devices.mics.length ? "System default" : "Default (permission needed to list)"}</option>
                  {devices.mics.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Microphone ${d.deviceId.slice(0, 6)}`}</option>)}
                </select>
              </div>
              <div className="rounded-2xl border border-line bg-panel p-5">
                <h3 className="flex items-center gap-2 font-display text-[15px] font-bold"><Volume2 size={16} className="text-brand" /> Speaker</h3>
                <select value={spkId} onChange={(e) => pickDevice("spk", e.target.value)} className={cx(inputCls, "mt-3")} aria-label="Speaker">
                  <option value="">{devices.speakers.length ? "System default" : "Default (permission needed to list)"}</option>
                  {devices.speakers.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Speaker ${d.deviceId.slice(0, 6)}`}</option>)}
                </select>
                {devices.speakers.length === 0 && <p className="mt-2 text-[12.5px] text-sub">Speaker routing is available once media permission has been granted in this browser.</p>}
              </div>
              <Button variant="outline" onClick={() => setPreviewOpen(true)}><Camera size={15} /> Test camera & mic</Button>
            </div>
          )}

          {section === "appearance" && (
            <div className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
              <h3 className="font-display text-[15px] font-bold">Theme</h3>
              <p className="mt-1 text-[13px] text-sub">Dark is easiest on the eyes during long calls.</p>
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                {([
                  { id: "dark", label: "Dark", icon: Moon, desc: "Charcoal surfaces, low glare" },
                  { id: "light", label: "Light", icon: Sun, desc: "Bright and crisp" },
                  { id: "system", label: "System", icon: Monitor, desc: "Follows your device" },
                ] as const).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => { setTheme(t.id); push("success", `Theme: ${t.label}`); }}
                    className={cx(
                      "rounded-2xl border p-4 text-left transition-all active:scale-[0.98]",
                      theme === t.id ? "border-brand/60 bg-brand/10 shadow-glow" : "border-line bg-card/50 hover:border-sub/40"
                    )}
                    aria-pressed={theme === t.id}
                  >
                    <t.icon size={20} className={theme === t.id ? "text-brand" : "text-sub"} />
                    <p className="mt-2.5 font-display text-[15px] font-bold">{t.label}</p>
                    <p className="mt-0.5 text-[12px] text-sub">{t.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {section === "safety" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
                <h3 className="flex items-center gap-2 font-display text-[15px] font-bold"><ShieldCheck size={16} className="text-ok" /> Community guidelines</h3>
                <ul className="mt-3 space-y-2.5 text-[13.5px] leading-relaxed text-sub">
                  {[
                    "Be a person, not a performance — kindness beats cleverness.",
                    "No nudity, sexual content or harassment. Instant review, no warnings for severe cases.",
                    "No scams, spam links or asking for money — ever.",
                    "18+ only. Suspected underage users are removed and reported.",
                    "Hate speech and threats end accounts, not conversations.",
                  ].map((g) => (
                    <li key={g} className="flex gap-2.5"><span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-ok" /> {g}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
                <h3 className="flex items-center gap-2 font-display text-[15px] font-bold"><Camera size={16} className="text-brand" /> Face-presence policy (video)</h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-sub">
                  Video chat works best with faces in frame. If your camera looks empty for{" "}
                  <span className="font-bold text-ink">{settings.facePolicy.warnAfterSec}s</span> we'll warn you; after{" "}
                  <span className="font-bold text-ink">{settings.facePolicy.restrictAfterSec}s</span> video pauses for{" "}
                  <span className="font-bold text-ink">{settings.facePolicy.restrictForSec}s</span>. Bad lighting won't
                  get you banned — this only catches covered lenses and empty chairs. Thresholds are configurable by moderators.
                </p>
              </div>
              <div className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
                <h3 className="font-display text-[15px] font-bold">Your data</h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-sub">
                  {APP_NAME} never shows your email, phone, auth provider or precise location to other users. Chat history is
                  ephemeral and cleared when a conversation ends. You can export or delete everything from the Account tab.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* preview modal */}
      <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} title="Device preview" wide>
        <video ref={previewRef} autoPlay playsInline muted className="aspect-video w-full rounded-xl bg-black object-cover" />
        <p className="mt-3 flex items-center gap-2 text-[12.5px] text-sub">
          <OnlineDot /> Live preview from your selected camera. Audio routes to your selected speaker on real calls.
        </p>
      </Modal>

      {/* delete confirm */}
      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete your account?"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>Keep my account</Button>
            <Button variant="danger" disabled={deleteText !== "DELETE"} loading={busy} onClick={() => void doDelete()}>
              <Trash2 size={15} /> Permanently delete
            </Button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-sub">
          This can't be undone. Your profile, connections and preferences are erased. Type{" "}
          <span className="rounded bg-card px-1.5 py-0.5 font-mono text-[12.5px] font-bold text-bad">DELETE</span> to confirm.
        </p>
        <input
          value={deleteText}
          onChange={(e) => setDeleteText(e.target.value)}
          placeholder="DELETE"
          className={cx(inputCls, "mt-4")}
          aria-label="Type DELETE to confirm"
        />
        <details className="mt-3 text-[12.5px] text-sub">
          <summary className="flex cursor-pointer items-center gap-1 font-semibold hover:text-ink"><ChevronDown size={13} /> What exactly gets removed?</summary>
          <ul className="mt-2 list-inside list-disc space-y-1">
            <li>Profile, bio, photos, interests, languages</li>
            <li>Match preferences and connections</li>
            <li>Block list entries</li>
            <li>Reports you filed (anonymized, kept for moderation integrity)</li>
          </ul>
        </details>
      </Modal>
    </div>
  );
}
