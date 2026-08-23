import {
  useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes,
  type ReactNode, type TextareaHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";
import { cx, initials, strHue } from "../lib/utils";

/* ------------------------------- button ---------------------------- */

type BtnVariant = "primary" | "soft" | "outline" | "ghost" | "danger" | "dangerSoft" | "bloom";
type BtnSize = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: BtnVariant;
  size?: BtnSize;
  full?: boolean;
  loading?: boolean;
}

const btnVariants: Record<BtnVariant, string> = {
  primary:
    "bg-brand text-white hover:bg-brandhi shadow-[0_2px_12px_rgb(99_91_255/0.35)] active:scale-[0.98]",
  bloom:
    "bg-bloom text-white hover:brightness-110 shadow-[0_2px_12px_rgb(244_114_182/0.3)] active:scale-[0.98]",
  soft: "bg-brand/12 text-brand hover:bg-brand/18 active:scale-[0.98]",
  outline: "border border-line bg-transparent hover:bg-card active:scale-[0.98]",
  ghost: "bg-transparent hover:bg-card active:scale-[0.98]",
  danger: "bg-bad text-white hover:brightness-110 active:scale-[0.98]",
  dangerSoft: "bg-bad/12 text-bad hover:bg-bad/18 active:scale-[0.98]",
};

const btnSizes: Record<BtnSize, string> = {
  sm: "h-8 px-3 text-[13px] gap-1.5 rounded-lg",
  md: "h-10 px-4 text-sm gap-2 rounded-xl",
  lg: "h-12 px-6 text-[15px] gap-2 rounded-xl",
};

export function Button({
  variant = "primary",
  size = "md",
  full,
  loading,
  className,
  children,
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={cx(
        "inline-flex select-none items-center justify-center font-semibold transition-all duration-150",
        btnVariants[variant],
        btnSizes[size],
        full && "w-full",
        (disabled || loading) && "pointer-events-none opacity-55",
        className
      )}
      disabled={disabled || loading}
      {...rest}
    >
      {loading && <Loader2 size={16} className="a-spin" />}
      {children}
    </button>
  );
}

export function IconBtn({
  label,
  active,
  tone = "default",
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  active?: boolean;
  tone?: "default" | "danger" | "brand" | "ok";
}) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cx(
        "inline-flex h-11 w-11 items-center justify-center rounded-xl border transition-all duration-150 active:scale-95",
        tone === "default" && "border-line bg-card/80 hover:border-sub/40 hover:bg-card",
        tone === "danger" && "border-bad/30 bg-bad/12 text-bad hover:bg-bad/20",
        tone === "brand" && "border-brand/30 bg-brand/12 text-brand hover:bg-brand/20",
        tone === "ok" && "border-ok/30 bg-ok/12 text-ok hover:bg-ok/20",
        active && "border-brand/60 bg-brand/18 text-brand",
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/* -------------------------------- chip ----------------------------- */

export function Chip({
  selected,
  onClick,
  children,
  className,
}: {
  selected?: boolean;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-all duration-150 active:scale-95",
        selected
          ? "border-brand/60 bg-brand/15 text-brand"
          : "border-line bg-card/60 text-sub hover:border-sub/40 hover:text-ink",
        className
      )}
    >
      {children}
    </button>
  );
}

/* ------------------------------- fields ---------------------------- */

export const inputCls =
  "h-11 w-full rounded-xl border border-line bg-card/70 px-3.5 text-sm outline-none transition-colors placeholder:text-sub/60 focus:border-brand/70 focus:bg-card";

export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string | null;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-semibold text-sub">{label}</span>
      {children}
      {error ? (
        <span className="mt-1.5 block text-[12.5px] font-medium text-bad">{error}</span>
      ) : hint ? (
        <span className="mt-1.5 block text-[12.5px] text-sub/80">{hint}</span>
      ) : null}
    </label>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const { className, ...rest } = props;
  return <input className={cx(inputCls, className)} {...rest} />;
}

export function TextArea({
  max,
  value,
  className,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { max?: number }) {
  const len = String(value ?? "").length;
  return (
    <div className="relative">
      <textarea
        value={value}
        className={cx(
          "w-full resize-none rounded-xl border border-line bg-card/70 p-3.5 text-sm outline-none transition-colors placeholder:text-sub/60 focus:border-brand/70 focus:bg-card",
          className
        )}
        {...rest}
      />
      {max !== undefined && (
        <span
          className={cx(
            "absolute bottom-2.5 right-3 text-[11px] tabular-nums",
            len > max * 0.9 ? "text-warn" : "text-sub/60"
          )}
        >
          {len}/{max}
        </span>
      )}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx(
        "relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200",
        checked ? "bg-brand" : "bg-line"
      )}
    >
      <span
        className={cx(
          "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200",
          checked ? "translate-x-[22px]" : "translate-x-0.5"
        )}
      />
    </button>
  );
}

export function Seg<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={cx("inline-flex rounded-xl border border-line bg-card/60 p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={cx(
            "flex-1 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-all duration-150",
            value === o.value ? "bg-brand text-white shadow-sm" : "text-sub hover:text-ink"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------- avatar ---------------------------- */

export function Avatar({
  src,
  name,
  size = 40,
  className,
  ring,
}: {
  src: string | null;
  name: string;
  size?: number;
  className?: string;
  ring?: boolean;
}) {
  const ref = useRef<HTMLImageElement>(null);
  const [broken, setBroken] = useState(false);
  const hue = strHue(name || "?");
  return (
    <div
      className={cx("relative shrink-0 select-none overflow-hidden rounded-full", ring && "ring-2 ring-brand/60 ring-offset-2 ring-offset-page", className)}
      style={{ width: size, height: size }}
    >
      {src && !broken ? (
        <img
          ref={ref}
          src={src}
          alt={name}
          loading="lazy"
          onError={() => setBroken(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center font-display font-bold text-white"
          style={{
            fontSize: size * 0.38,
            background: `linear-gradient(135deg, hsl(${hue} 65% 55%), hsl(${(hue + 50) % 360} 60% 42%))`,
          }}
        >
          {initials(name)}
        </div>
      )}
    </div>
  );
}

/* ------------------------------- modal ----------------------------- */

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true">
      <div className="a-fade absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={cx(
          "a-scale-in relative max-h-[88vh] w-full overflow-y-auto rounded-t-2xl border border-line bg-panel shadow-lift sm:rounded-2xl",
          wide ? "sm:max-w-2xl" : "sm:max-w-md"
        )}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-panel/95 px-5 py-4 backdrop-blur">
          <h2 className="font-display text-[17px] font-bold">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-sub transition-colors hover:bg-card hover:text-ink"
          >
            <X size={18} />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="sticky bottom-0 border-t border-line bg-panel px-5 py-3.5">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
}) {
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[70] lg:hidden" role="dialog" aria-modal="true">
      <div className="a-fade absolute inset-0 bg-black/55" onClick={onClose} />
      <div className="a-sheet absolute inset-x-0 bottom-0 max-h-[78vh] overflow-hidden rounded-t-2xl border-t border-line bg-panel shadow-lift">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="font-display text-[15px] font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Close panel" className="rounded-lg p-1.5 text-sub hover:bg-card hover:text-ink">
            <X size={17} />
          </button>
        </div>
        <div className="max-h-[calc(78vh-56px)] overflow-y-auto">{children}</div>
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------ misc ------------------------------- */

export function Badge({
  tone = "default",
  children,
  className,
}: {
  tone?: "default" | "brand" | "ok" | "warn" | "bad" | "bloom";
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-bold",
        tone === "default" && "bg-card text-sub",
        tone === "brand" && "bg-brand/14 text-brand",
        tone === "ok" && "bg-ok/14 text-ok",
        tone === "warn" && "bg-warn/14 text-warn",
        tone === "bad" && "bg-bad/14 text-bad",
        tone === "bloom" && "bg-bloom/14 text-bloom",
        className
      )}
    >
      {children}
    </span>
  );
}

export function Spinner({ size = 22, className }: { size?: number; className?: string }) {
  return <Loader2 size={size} className={cx("a-spin text-brand", className)} />;
}

export function EmptyState({
  icon,
  title,
  desc,
  action,
}: {
  icon: ReactNode;
  title: string;
  desc: string;
  action?: ReactNode;
}) {
  return (
    <div className="a-fadeup flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-card/40 px-6 py-12 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/10 text-brand">
        {icon}
      </div>
      <h3 className="font-display text-[16px] font-bold">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-sub">{desc}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <h2 className="font-display text-[19px] font-bold tracking-tight">{children}</h2>
      {right}
    </div>
  );
}

export function OnlineDot({ online = true }: { online?: boolean }) {
  return (
    <span className="relative inline-flex h-2 w-2">
      <span className={cx("a-pulse-dot absolute inline-flex h-full w-full rounded-full", online ? "bg-ok" : "bg-sub/50")} />
      <span className={cx("relative inline-flex h-2 w-2 rounded-full", online ? "bg-ok" : "bg-sub/50")} />
    </span>
  );
}
