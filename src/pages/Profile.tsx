import { useState } from "react";
import { Check, Mail, Pencil, ShieldCheck, X } from "lucide-react";
import {
  ALL_INTERESTS, AVATARS, BIO_MAX, COUNTRIES, INTEREST_CATS, LANGUAGES, PERSONALITIES,
  countryInfo, interestLabel, langLabel,
} from "../lib/constants";
import type { Gender } from "../lib/types";
import { ageFromDob, cx, maskEmail } from "../lib/utils";
import { sim } from "../server/simulator";
import { useAuth, useToast } from "../state/store";
import { Avatar, Badge, Button, Chip, Field, Seg, TextArea, TextInput } from "../components/ui";

export default function Profile() {
  const { user, setUser } = useAuth();
  const { push } = useToast();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState(user?.name ?? "");
  const [gender, setGender] = useState<Gender>(user?.gender ?? "female");
  const [country, setCountry] = useState(user?.country ?? "NP");
  const [avatar, setAvatar] = useState<string | null>(user?.avatar ?? null);
  const [bio, setBio] = useState(user?.bio ?? "");
  const [interests, setInterests] = useState<string[]>(user?.interests ?? []);
  const [personality, setPersonality] = useState<string[]>(user?.personality ?? []);
  const [languages, setLanguages] = useState<string[]>(user?.languages ?? []);
  const [practicing, setPracticing] = useState<string[]>(user?.practicing ?? []);

  if (!user) return null;
  const c = countryInfo(user.country);
  const age = ageFromDob(user.dob);

  const startEdit = () => {
    setName(user.name);
    setGender(user.gender);
    setCountry(user.country);
    setAvatar(user.avatar);
    setBio(user.bio);
    setInterests([...user.interests]);
    setPersonality([...user.personality]);
    setLanguages([...user.languages]);
    setPracticing([...user.practicing]);
    setEditing(true);
  };

  const save = async () => {
    setBusy(true);
    try {
      const profile = await sim.updateProfile(user.id, {
        name, gender, country, avatar, bio, interests, personality, languages, practicing,
      });
      setUser(profile);
      setEditing(false);
      push("success", "Profile updated");
    } catch (e) {
      push("error", e instanceof Error ? e.message : "Couldn't save profile");
    } finally {
      setBusy(false);
    }
  };

  const toggleIn = (list: string[], id: string, set: (v: string[]) => void) =>
    set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-[28px] font-extrabold tracking-tight">Profile</h1>
        {!editing ? (
          <Button variant="outline" onClick={startEdit}><Pencil size={14} /> Edit profile</Button>
        ) : (
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setEditing(false)} disabled={busy}><X size={14} /> Cancel</Button>
            <Button onClick={save} loading={busy}><Check size={14} /> Save</Button>
          </div>
        )}
      </div>

      {!editing ? (
        <div className="a-fadeup space-y-4">
          <div className="rounded-2xl border border-line bg-panel p-6 sm:p-8">
            <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
              <Avatar src={user.avatar} name={user.name} size={96} ring />
              <div className="text-center sm:text-left">
                <h2 className="font-display text-[26px] font-extrabold">{user.name}, {age}</h2>
                <p className="mt-1 text-[14px] text-sub">
                  <span aria-hidden>{c.flag}</span> {c.label} · {user.gender === "female" ? "Female" : user.gender === "male" ? "Male" : "Non-binary"}
                </p>
                <p className={cx("mt-3 max-w-md text-[14.5px] leading-relaxed", user.bio ? "text-sub" : "text-sub/60 italic")}>
                  {user.bio || "No bio yet — add one so matches get a feel for you."}
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-line bg-panel p-5">
              <p className="text-[12.5px] font-extrabold uppercase tracking-[0.14em] text-sub">Interests</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {user.interests.length === 0 && <p className="text-[13.5px] text-sub/70">None selected yet.</p>}
                {user.interests.map((i) => <Badge key={i} tone="brand">{interestLabel(i)}</Badge>)}
              </div>
            </div>
            <div className="rounded-2xl border border-line bg-panel p-5">
              <p className="text-[12.5px] font-extrabold uppercase tracking-[0.14em] text-sub">Personality</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {user.personality.length === 0 && <p className="text-[13.5px] text-sub/70">None selected yet.</p>}
                {user.personality.map((p) => <Badge key={p} tone="bloom">{p}</Badge>)}
              </div>
            </div>
            <div className="rounded-2xl border border-line bg-panel p-5">
              <p className="text-[12.5px] font-extrabold uppercase tracking-[0.14em] text-sub">Languages</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {user.languages.length === 0 && <p className="text-[13.5px] text-sub/70">Add the languages you speak.</p>}
                {user.languages.map((l) => <Badge key={l}>{langLabel(l)}</Badge>)}
              </div>
            </div>
            <div className="rounded-2xl border border-line bg-panel p-5">
              <p className="text-[12.5px] font-extrabold uppercase tracking-[0.14em] text-sub">Practicing</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {user.practicing.length === 0 && <p className="text-[13.5px] text-sub/70">Learning something? Add it.</p>}
                {user.practicing.map((l) => <Badge key={l} tone="ok">{langLabel(l)}</Badge>)}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-line bg-panel p-5">
            <ShieldCheck size={18} className="mt-0.5 shrink-0 text-ok" />
            <div className="text-[13px] leading-relaxed text-sub">
              <p className="font-bold text-ink">Private by design</p>
              <p className="mt-1">
                Other users only see your name, age, country, photo and interests. Your email
                (<span className="font-mono text-[12px]">{maskEmail(user.email)}</span>), sign-in method and exact
                location are never shown.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="a-fadeup space-y-4 rounded-2xl border border-line bg-panel p-6 sm:p-8">
          <div>
            <p className="mb-2 text-[13px] font-semibold text-sub">Photo</p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => setAvatar(null)}
                className={cx(
                  "flex h-14 w-14 items-center justify-center rounded-full border-2 text-[11px] font-bold transition-all",
                  avatar === null ? "border-brand bg-brand/12 text-brand" : "border-line text-sub hover:border-sub/50"
                )}
              >
                None
              </button>
              {AVATARS.map((a) => (
                <button key={a} onClick={() => setAvatar(a)} className="relative rounded-full" aria-label="Choose this photo">
                  <Avatar src={a} name="photo" size={54} className={cx("transition-all", avatar === a ? "ring-2 ring-brand ring-offset-2 ring-offset-panel" : "opacity-75 hover:opacity-100")} />
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Display name">
              <TextInput value={name} onChange={(e) => setName(e.target.value)} maxLength={32} />
            </Field>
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
          </div>
          <Field label="Country">
            <select value={country} onChange={(e) => setCountry(e.target.value)} className="h-11 w-full rounded-xl border border-line bg-card/70 px-3 text-sm outline-none focus:border-brand/70" aria-label="Country">
              {COUNTRIES.map((x) => <option key={x.code} value={x.code}>{x.flag} {x.label}</option>)}
            </select>
          </Field>
          <Field label="Bio">
            <TextArea max={BIO_MAX} rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
          </Field>
          <div>
            <p className="mb-2 text-[13px] font-semibold text-sub">Interests</p>
            <div className="flex flex-wrap gap-1.5">
              {ALL_INTERESTS.map((i) => (
                <Chip key={i.id} selected={interests.includes(i.id)} onClick={() => toggleIn(interests, i.id, setInterests)}>{i.label}</Chip>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-[13px] font-semibold text-sub">Personality</p>
            <div className="flex flex-wrap gap-1.5">
              {PERSONALITIES.map((p) => (
                <Chip key={p} selected={personality.includes(p)} onClick={() => toggleIn(personality, p, setPersonality)}>{p}</Chip>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-[13px] font-semibold text-sub">Speaks</p>
              <div className="flex flex-wrap gap-1.5">
                {LANGUAGES.map((l) => (
                  <Chip key={l.code} selected={languages.includes(l.code)} onClick={() => toggleIn(languages, l.code, setLanguages)}>{l.label}</Chip>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-[13px] font-semibold text-sub">Practicing</p>
              <div className="flex flex-wrap gap-1.5">
                {LANGUAGES.map((l) => (
                  <Chip key={l.code} selected={practicing.includes(l.code)} onClick={() => toggleIn(practicing, l.code, setPracticing)}>{l.label}</Chip>
                ))}
              </div>
            </div>
          </div>
          <p className="flex items-center gap-2 text-[12.5px] text-sub">
            <Mail size={13} /> Signed in as {maskEmail(user.email)} — never visible to others.
          </p>
        </div>
      )}
    </div>
  );
}
