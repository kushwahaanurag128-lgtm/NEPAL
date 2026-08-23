import { useEffect, useState, type ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  Compass, Home, LogOut, Moon, ShieldHalf, Sun, Users, User, Settings, WifiOff, RefreshCw,
} from "lucide-react";
import { APP_NAME } from "../lib/constants";
import { cx } from "../lib/utils";
import { useAuth, useTheme, useToast } from "../state/store";
import { Avatar, OnlineDot } from "./ui";
import { sim } from "../server/simulator";

export function Logo({ size = 30, wordmark = true }: { size?: number; wordmark?: boolean }) {
  return (
    <span className="inline-flex select-none items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="8" fill="var(--color-brand)" />
        <path d="M10 22V10l12 12V10" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <circle cx="25" cy="8" r="3" fill="var(--color-bloom)" />
      </svg>
      {wordmark && (
        <span className="font-display text-[19px] font-extrabold tracking-tight">
          Nepo<span className="text-brand">Talk</span>
        </span>
      )}
    </span>
  );
}

const NAV = [
  { to: "/home", label: "Home", icon: Home },
  { to: "/discover", label: "Discover", icon: Compass },
  { to: "/connections", label: "Connections", icon: Users },
  { to: "/profile", label: "Profile", icon: User },
  { to: "/settings", label: "Settings", icon: Settings },
];

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  return (
    <button
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-card/70 text-sub transition-all hover:text-ink active:scale-95"
    >
      {dark ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}

function OfflineBanner() {
  const [online, setOnline] = useState(navigator.onLine);
  const [retrying, setRetrying] = useState(false);
  const { push } = useToast();

  useEffect(() => {
    const on = () => { setOnline(true); push("success", "Back online", "Connection restored."); };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, [push]);

  if (online) return null;
  return (
    <div className="fixed inset-x-0 top-0 z-[85] flex items-center justify-center gap-3 border-b border-warn/30 bg-warn/15 px-4 py-2.5 backdrop-blur">
      <WifiOff size={15} className="text-warn" />
      <p className="text-[13px] font-semibold">You're offline — matching is paused.</p>
      <button
        onClick={() => {
          setRetrying(true);
          setTimeout(() => {
            setRetrying(false);
            if (navigator.onLine) setOnline(true);
            else push("warning", "Still offline", "Check your connection and retry.");
          }, 900);
        }}
        className="inline-flex items-center gap-1.5 rounded-lg border border-warn/40 bg-warn/15 px-2.5 py-1 text-[12px] font-bold text-warn transition-transform active:scale-95"
      >
        <RefreshCw size={12} className={retrying ? "a-spin" : ""} /> Retry
      </button>
    </div>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const { user, role, signOut } = useAuth();
  const nav = useNavigate();
  const [online, setOnline] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setOnline(sim.onlineCount()), 4000);
    setOnline(sim.onlineCount());
    return () => clearInterval(t);
  }, []);

  const links = role === "admin" ? [...NAV, { to: "/admin", label: "Admin", icon: ShieldHalf }] : NAV;

  return (
    <div className="min-h-screen">
      <OfflineBanner />

      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[232px] flex-col border-r border-line bg-panel lg:flex">
        <div className="px-5 pb-5 pt-6">
          <Logo />
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                cx(
                  "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14px] font-semibold transition-all duration-150",
                  isActive ? "bg-brand/12 text-brand" : "text-sub hover:bg-card hover:text-ink"
                )
              }
            >
              <l.icon size={18} />
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-line p-3">
          <div className="flex items-center gap-2.5 rounded-xl bg-card/60 p-2.5">
            <Avatar src={user?.avatar ?? null} name={user?.name ?? "?"} size={34} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-bold leading-tight">{user?.name}</p>
              <p className="flex items-center gap-1.5 text-[11.5px] text-sub">
                <OnlineDot /> {online} online
              </p>
            </div>
            <button
              onClick={() => { signOut(); nav("/"); }}
              aria-label="Sign out"
              title="Sign out"
              className="rounded-lg p-2 text-sub transition-colors hover:bg-bad/10 hover:text-bad"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* mobile top bar */}
      <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-page/90 px-4 backdrop-blur lg:hidden">
        <Logo size={26} />
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 rounded-full border border-line bg-card/70 px-2.5 py-1 text-[11.5px] font-bold text-sub">
            <OnlineDot /> {online}
          </span>
          <ThemeToggle />
        </div>
      </header>

      {/* content */}
      <main className="pb-20 pt-14 lg:pb-8 lg:pl-[232px] lg:pt-0">
        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:py-8">{children}</div>
      </main>

      {/* mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-panel/95 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-md items-stretch justify-between px-2 pb-[max(env(safe-area-inset-bottom),6px)] pt-1.5">
          {NAV.slice(0, 5).map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                cx(
                  "flex min-w-[56px] flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-[10.5px] font-bold transition-colors",
                  isActive ? "text-brand" : "text-sub"
                )
              }
            >
              <l.icon size={20} />
              {l.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}

export { APP_NAME };
