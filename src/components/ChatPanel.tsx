import { useEffect, useRef, useState } from "react";
import { Check, CheckCheck, Copy, Send } from "lucide-react";
import type { MessageRec } from "../lib/types";
import { fmtTime, cx, sanitizeText } from "../lib/utils";
import { MSG_MAX } from "../lib/constants";
import { useToast } from "../state/store";
import { Avatar } from "./ui";

const QUICK_EMOJI = ["😄", "😂", "❤️", "🔥", "👍", "😮", "🙌", "😅", "👋", "🎉", "😎", "🥲"];

export function TypingDots({ name }: { name: string }) {
  return (
    <div className="flex items-center gap-2 px-4 py-1.5 text-[12.5px] text-sub">
      <span className="font-semibold">{name}</span> is typing
      <span className="flex items-end gap-[3px]">
        <i className="typing-dot inline-block h-1 w-1 rounded-full bg-sub" />
        <i className="typing-dot inline-block h-1 w-1 rounded-full bg-sub" />
        <i className="typing-dot inline-block h-1 w-1 rounded-full bg-sub" />
      </span>
    </div>
  );
}

export default function ChatPanel({
  meId,
  peerName,
  peerAvatar,
  messages,
  typing,
  onSend,
  compact,
}: {
  meId: string;
  peerName: string;
  peerAvatar: string | null;
  messages: MessageRec[];
  typing: boolean;
  onSend: (text: string) => Promise<void> | void;
  compact?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { push } = useToast();

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, typing]);

  const submit = async () => {
    const text = sanitizeText(draft, MSG_MAX);
    if (!text || sending) return;
    setSending(true);
    setDraft("");
    try {
      await onSend(text);
    } catch (e) {
      push("warning", e instanceof Error ? e.message : "Message not sent");
      setDraft(text);
    } finally {
      setSending(false);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      push("success", "Copied to clipboard");
    } catch {
      push("error", "Couldn't copy");
    }
  };

  return (
    <div className={cx("flex h-full min-h-0 flex-col", compact ? "h-full" : "")}>
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-4">
        <div className="mb-2 flex items-center gap-2 px-1">
          <Avatar src={peerAvatar} name={peerName} size={22} />
          <p className="text-[12px] font-semibold text-sub">
            Chat with <span className="text-ink">{peerName}</span> · messages are ephemeral
          </p>
        </div>
        {messages.length === 0 && !typing && (
          <p className="px-1 py-6 text-center text-[13px] text-sub/80">
            Say hi 👋 — the chat disappears when the conversation ends.
          </p>
        )}
        <div className="space-y-2">
          {messages.map((m) => {
            const mine = m.senderId === meId;
            return (
              <div key={m.id} className={cx("group flex items-end gap-1.5", mine ? "justify-end" : "justify-start")}>
                <div
                  className={cx(
                    "relative max-w-[82%] rounded-2xl px-3.5 py-2 text-[14px] leading-relaxed break-words",
                    mine
                      ? "rounded-br-md bg-brand text-white"
                      : "rounded-bl-md border border-line bg-card"
                  )}
                >
                  {m.content}
                  <span
                    className={cx(
                      "ml-2 inline-flex translate-y-[3px] items-center gap-0.5 text-[10px] tabular-nums",
                      mine ? "text-white/65" : "text-sub/70"
                    )}
                  >
                    {fmtTime(m.at)}
                    {mine &&
                      (m.status === "sent" ? (
                        <Check size={11} />
                      ) : (
                        <CheckCheck size={11} className={m.status === "read" ? "text-white" : "text-white/65"} />
                      ))}
                  </span>
                </div>
                <button
                  onClick={() => copy(m.content)}
                  aria-label="Copy message"
                  className="rounded-md p-1 text-sub/0 transition-colors hover:bg-card hover:text-sub group-hover:text-sub/80"
                >
                  <Copy size={13} />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {typing && <TypingDots name={peerName} />}

      <div className="border-t border-line p-2.5 sm:p-3">
        <div className="no-scrollbar mb-2 flex gap-1 overflow-x-auto px-0.5">
          {QUICK_EMOJI.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => setDraft((d) => (d + e).slice(0, MSG_MAX))}
              className="rounded-lg px-1.5 py-1 text-[17px] transition-transform hover:scale-125 active:scale-95"
              aria-label={`Insert ${e}`}
            >
              {e}
            </button>
          ))}
        </div>
        <div className="flex items-end gap-2">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, MSG_MAX))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void submit();
              }
            }}
            rows={1}
            placeholder="Type a message…"
            aria-label="Message"
            className="max-h-28 min-h-[44px] flex-1 resize-none rounded-xl border border-line bg-card/70 px-3.5 py-2.5 text-sm outline-none transition-colors placeholder:text-sub/60 focus:border-brand/70"
          />
          <button
            onClick={() => void submit()}
            disabled={!draft.trim() || sending}
            aria-label="Send message"
            className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl bg-brand text-white transition-all hover:bg-brandhi active:scale-95 disabled:opacity-40"
          >
            <Send size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}
