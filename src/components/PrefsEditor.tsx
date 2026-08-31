import { ALL_INTERESTS, COUNTRIES, LANGUAGES, PERSONALITIES, GENDER_LABEL } from "../lib/constants";
import type { Gender, Prefs } from "../lib/types";
import { cx } from "../lib/utils";
import { Chip, Seg } from "./ui";

/**
 * Match preference editor — used on onboarding and in Settings.
 * Empty selections always mean "anywhere / anything" (never a hard wall),
 * matching the progressive-fallback matchmaking design.
 */
export default function PrefsEditor({
  value,
  onChange,
}: {
  value: Prefs;
  onChange: (p: Prefs) => void;
}) {
  const set = (patch: Partial<Prefs>) => onChange({ ...value, ...patch });
  const toggleIn = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-[13px] font-semibold text-sub">Who to match with</p>
        <Seg
          value={value.gender}
          onChange={(g) => set({ gender: g as Prefs["gender"] })}
          options={(["any", "female", "male", "nonbinary"] as const).map((g) => ({
            value: g,
            label: GENDER_LABEL[g as Gender | "any"],
          }))}
          className="w-full"
        />
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <p className="text-[13px] font-semibold text-sub">Age range</p>
          <p className="font-display text-sm font-bold text-brand">
            {value.ageMin} – {value.ageMax}
          </p>
        </div>
        <div className="space-y-2.5 rounded-xl border border-line bg-card/50 p-3.5">
          <div>
            <div className="mb-1 flex justify-between text-[11.5px] font-semibold text-sub/80">
              <span>From</span>
              <span className="tabular-nums">{value.ageMin}</span>
            </div>
            <input
              type="range"
              min={18}
              max={98}
              value={value.ageMin}
              onChange={(e) => set({ ageMin: Math.min(Number(e.target.value), value.ageMax) })}
              className="w-full"
              aria-label="Minimum age"
            />
          </div>
          <div>
            <div className="mb-1 flex justify-between text-[11.5px] font-semibold text-sub/80">
              <span>To</span>
              <span className="tabular-nums">{value.ageMax}</span>
            </div>
            <input
              type="range"
              min={19}
              max={99}
              value={value.ageMax}
              onChange={(e) => set({ ageMax: Math.max(Number(e.target.value), value.ageMin) })}
              className="w-full"
              aria-label="Maximum age"
            />
          </div>
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[13px] font-semibold text-sub">Countries</p>
          <button
            type="button"
            onClick={() => set({ countries: [] })}
            className={cx(
              "text-[12px] font-semibold transition-colors",
              value.countries.length === 0 ? "text-brand" : "text-sub hover:text-ink"
            )}
          >
            {value.countries.length === 0 ? "Anywhere ✓" : "Reset to anywhere"}
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {COUNTRIES.map((c) => (
            <Chip
              key={c.code}
              selected={value.countries.includes(c.code)}
              onClick={() => set({ countries: toggleIn(value.countries, c.code) })}
            >
              <span aria-hidden>{c.flag}</span> {c.label}
            </Chip>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-[13px] font-semibold text-sub">Shared interests</p>
        <div className="flex flex-wrap gap-1.5">
          {ALL_INTERESTS.map((i) => (
            <Chip
              key={i.id}
              selected={value.interests.includes(i.id)}
              onClick={() => set({ interests: toggleIn(value.interests, i.id) })}
            >
              {i.label}
            </Chip>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-[13px] font-semibold text-sub">Personality vibes</p>
        <div className="flex flex-wrap gap-1.5">
          {PERSONALITIES.map((p) => (
            <Chip
              key={p}
              selected={value.personality.includes(p)}
              onClick={() => set({ personality: toggleIn(value.personality, p) })}
            >
              {p}
            </Chip>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-[13px] font-semibold text-sub">They speak</p>
        <div className="flex flex-wrap gap-1.5">
          {LANGUAGES.map((l) => (
            <Chip
              key={l.code}
              selected={value.languages.includes(l.code)}
              onClick={() => set({ languages: toggleIn(value.languages, l.code) })}
            >
              {l.label}
            </Chip>
          ))}
        </div>
      </div>
    </div>
  );
}
