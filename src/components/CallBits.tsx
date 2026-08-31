import { useState, type ReactNode } from "react";
import { Flag, Heart, ShieldAlert, UserX, X } from "lucide-react";
import { FEEDBACK_TAGS, REPORT_CATEGORIES, countryInfo, interestLabel } from "../lib/constants";
import type { Candidate, Mode } from "../lib/types";
import { cx, fmtDuration } from "../lib/utils";
import { Avatar, Badge, Button, Chip, Modal, TextArea } from "./ui";

/* ------------------------- floating reactions ---------------------- */

export interface ReactionPop {
  id: number;
  emoji: string;
}

export function ReactionsLayer({ feed }: { feed: ReactionPop[] }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-28 z-20 flex justify-center">
      {feed.map((r, i) => (
        <span
          key={r.id}
          className="a-pop absolute text-[34px] drop-shadow-lg"
          style={{ left: `calc(50% + ${(i % 5) * 26 - 52}px)` }}
        >
          {r.emoji}
        </span>
      ))}
    </div>
  );
}

/* ---------------------------- searching ---------------------------- */

export function SearchingView({
  mode,
  chips,
  levelLabel,
  online,
  elapsed,
  onCancel,
}: {
  mode: Mode;
  chips: string[];
  levelLabel: string;
  online: number;
  elapsed: number;
  onCancel: () => void;
}) {
  const modeLabel = mode === "video" ? "Video chat" : mode === "audio" ? "Audio chat" : "Text chat";
  return (
    <div className="flex min-h-full flex-col items-center justify-center px-6 py-10 text-center">
      <div className="relative mb-8 h-44 w-44">
        <span className="a-radar absolute inset-0 rounded-full border-2 border-brand/50" />
        <span className="a-radar absolute inset-0 rounded-full border-2 border-brand/30" style={{ animationDelay: "0.7s" }} />
        <span className="a-radar absolute inset-0 rounded-full border-2 border-brand/20" style={{ animationDelay: "1.4s" }} />
        <div className="absolute inset-6 flex items-center justify-center rounded-full border border-line bg-card shadow-lift">
          <div className="text-center">
            <p className="font-display text-3xl font-extrabold tabular-nums text-brand">{fmtDuration(elapsed)}</p>
            <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-sub">searching</p>
          </div>
        </div>
      </div>

      <p className="font-display text-2xl font-bold tracking-tight">
        Finding someone for {modeLabel.toLowerCase()}…
      </p>
      <p key={levelLabel} className="a-fadeup mt-2 max-w-sm text-sm leading-relaxed text-sub">
        {levelLabel}. We never break your hard limits — safety filters always stay on.
      </p>

      {chips.length > 0 && (
        <div className="mt-5 flex max-w-md flex-wrap justify-center gap-1.5">
          {chips.map((c) => (
            <Badge key={c} tone="brand">{c}</Badge>
          ))}
        </div>
      )}

      <p className="mt-6 flex items-center gap-2 text-[13px] font-medium text-sub">
        <span className="relative inline-flex h-2 w-2">
          <span className="a-pulse-dot absolute h-full w-full rounded-full bg-ok" />
          <span className="relative h-2 w-2 rounded-full bg-ok" />
        </span>
        {online} {online === 1 ? "person" : "people"} online right now
      </p>

      <Button variant="outline" className="mt-8" onClick={onCancel}>
        <X size={15} /> Cancel search
      </Button>
    </div>
  );
}

/* --------------------------- match found --------------------------- */

export function MatchFoundCard({
  candidate,
  score,
  shared,
}: {
  candidate: Candidate;
  score: number;
  shared: string[];
}) {
  const c = countryInfo(candidate.country);
  return (
    <div className="flex min-h-full items-center justify-center px-6 py-10">
      <div className="a-scale-in w-full max-w-sm rounded-2xl border border-line bg-panel p-7 text-center shadow-lift">
        <p className="font-display text-[13px] font-extrabold uppercase tracking-[0.22em] text-bloom">Match found</p>
        <div className="mt-5 flex justify-center">
          <div className="relative">
            <Avatar src={candidate.avatar} name={candidate.name} size={96} ring />
            <span className="absolute -bottom-1 -right-1 rounded-full border border-line bg-panel px-2 py-0.5 text-[11px] font-extrabold text-brand shadow-sm">
              {score}%
            </span>
          </div>
        </div>
        <h2 className="mt-4 font-display text-2xl font-bold">
          {candidate.name}, {candidate.age}
        </h2>
        <p className="mt-1 text-sm text-sub">
          <span aria-hidden>{c.flag}</span> {c.label} · compatibility {score}%
        </p>
        {shared.length > 0 && (
          <div className="mt-4 flex flex-wrap justify-center gap-1.5">
            {shared.slice(0, 5).map((s) => (
              <Badge key={s} tone="brand">{interestLabel(s)}</Badge>
            ))}
          </div>
        )}
        <div className="mt-6 flex items-center justify-center gap-1.5 text-[13px] font-semibold text-sub">
          Connecting
          <i className="typing-dot inline-block h-1 w-1 rounded-full bg-brand" />
          <i className="typing-dot inline-block h-1 w-1 rounded-full bg-brand" />
          <i className="typing-dot inline-block h-1 w-1 rounded-full bg-brand" />
        </div>
      </div>
    </div>
  );
}

/* ----------------------------- feedback ---------------------------- */

export function FeedbackView({
  peerName,
  peerAvatar,
  durationSec,
  onSubmit,
  onSkip,
}: {
  peerName: string;
  peerAvatar: string | null;
  durationSec: number;
  onSubmit: (rating: number, tags: string[]) => void;
  onSkip: () => void;
}) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center px-6 text-center">
        <div className="a-scale-in flex h-16 w-16 items-center justify-center rounded-full bg-ok/15 text-ok">
          <Heart size={30} fill="currentColor" />
        </div>
        <h2 className="mt-5 font-display text-2xl font-bold">Thanks for the feedback</h2>
        <p className="mt-2 max-w-xs text-sm text-sub">It directly shapes who you meet next.</p>
        <div className="mt-7 flex gap-2.5">
          <Button onClick={onSkip}>Match again</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col items-center justify-center px-6 py-10 text-center">
      <Avatar src={peerAvatar} name={peerName} size={72} />
      <p className="mt-4 text-[13px] font-semibold uppercase tracking-[0.18em] text-sub">
        Conversation ended · {fmtDuration(durationSec)}
      </p>
      <h2 className="mt-2 font-display text-2xl font-bold">How was it with {peerName}?</h2>

      <div className="mt-6 flex gap-2" role="radiogroup" aria-label="Rate the conversation">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} of 5`}
            onMouseEnter={() => setHover(n)}
            onMouseLeave={() => setHover(0)}
            onClick={() => setRating(n)}
            className="transition-transform hover:scale-115 active:scale-95"
          >
            <Heart
              size={34}
              className={cx(
                "transition-colors",
                n <= (hover || rating) ? "text-bloom" : "text-line"
              )}
              fill={n <= (hover || rating) ? "currentColor" : "none"}
            />
          </button>
        ))}
      </div>

      {rating > 0 && (
        <div className="a-fadeup mt-6 w-full max-w-md">
          <div className="flex flex-wrap justify-center gap-1.5">
            {FEEDBACK_TAGS.map((t) => (
              <Chip
                key={t}
                selected={tags.includes(t)}
                onClick={() =>
                  setTags((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))
                }
              >
                {t}
              </Chip>
            ))}
          </div>
          <div className="mt-6 flex justify-center gap-2.5">
            <Button variant="outline" onClick={onSkip}>Skip</Button>
            <Button
              onClick={() => {
                onSubmit(rating, tags);
                setDone(true);
              }}
            >
              Submit feedback
            </Button>
          </div>
        </div>
      )}

      {rating === 0 && (
        <button onClick={onSkip} className="mt-7 text-[13px] font-semibold text-sub transition-colors hover:text-ink">
          Skip feedback
        </button>
      )}
    </div>
  );
}

/* --------------------------- report modal -------------------------- */

export function ReportModal({
  open,
  targetName,
  onClose,
  onSubmit,
}: {
  open: boolean;
  targetName: string;
  onClose: () => void;
  onSubmit: (category: string, note: string, endSession: boolean) => void;
}) {
  const [category, setCategory] = useState<string | null>(null);
  const [note, setNote] = useState("");
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <Flag size={17} className="text-bad" /> Report {targetName}
        </span>
      }
      footer={
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            disabled={!category}
            onClick={() => {
              if (category) onSubmit(category, note, false);
              setCategory(null);
              setNote("");
            }}
          >
            Report & continue
          </Button>
          <Button
            variant="danger"
            disabled={!category}
            onClick={() => {
              if (category) onSubmit(category, note, true);
              setCategory(null);
              setNote("");
            }}
          >
            Report & end chat
          </Button>
        </div>
      }
    >
      <p className="mb-3 text-[13px] leading-relaxed text-sub">
        Reports are reviewed by our moderation team. Pick the reason that fits best — you can add details below.
      </p>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Report category">
        {REPORT_CATEGORIES.map((c) => (
          <Chip key={c} selected={category === c} onClick={() => setCategory(c)}>
            {c}
          </Chip>
        ))}
      </div>
      <div className="mt-4">
        <TextArea
          max={300}
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional details (what happened, when…)"
        />
      </div>
    </Modal>
  );
}

/* ---------------------------- block modal -------------------------- */

export function BlockModal({
  open,
  targetName,
  onClose,
  onConfirm,
}: {
  open: boolean;
  targetName: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <UserX size={17} className="text-bad" /> Block {targetName}?
        </span>
      }
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="danger" onClick={onConfirm}>
            <UserX size={15} /> Block user
          </Button>
        </div>
      }
    >
      <p className="text-sm leading-relaxed text-sub">
        Blocking ends this conversation immediately and permanently removes{" "}
        <span className="font-semibold text-ink">{targetName}</span> from your matchmaking pool.
        They won't know they were blocked. You can unblock later in Settings → Privacy.
      </p>
    </Modal>
  );
}

/* --------------------------- notice overlay ------------------------ */

export function NoticeOverlay({
  icon,
  title,
  desc,
  actions,
}: {
  icon: ReactNode;
  title: string;
  desc: string;
  actions: ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center px-6 py-10 text-center">
      <div className="a-scale-in flex h-16 w-16 items-center justify-center rounded-full border border-line bg-card text-sub shadow-soft">
        {icon}
      </div>
      <h2 className="mt-5 font-display text-2xl font-bold">{title}</h2>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-sub">{desc}</p>
      <div className="mt-7 flex flex-wrap justify-center gap-2.5">{actions}</div>
    </div>
  );
}

export function ShieldNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-xl border border-line bg-card/50 p-3 text-[12.5px] leading-relaxed text-sub">
      <ShieldAlert size={15} className="mt-0.5 shrink-0 text-warn" />
      <span>{children}</span>
    </p>
  );
}
