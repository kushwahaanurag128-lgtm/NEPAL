import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { sim } from "../server/simulator";
import type { Profile, Role } from "../lib/types";
import { cx } from "../lib/utils";

/* ------------------------------- theme ----------------------------- */

type ThemePref = "dark" | "light" | "system";
const THEME_KEY = "nt:theme";

const ThemeCtx = createContext<{ theme: ThemePref; setTheme: (t: ThemePref) => void }>({
  theme: "dark",
  setTheme: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemePref>(() => {
    const t = localStorage.getItem(THEME_KEY);
    return t === "light" || t === "system" || t === "dark" ? t : "dark";
  });

  useEffect(() => {
    const apply = () => {
      const dark =
        theme === "dark" ||
        (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    };
    apply();
    localStorage.setItem(THEME_KEY, theme);
    if (theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [theme]);

  const value = useMemo(() => ({ theme, setTheme: setThemeState }), [theme]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => useContext(ThemeCtx);

/* ------------------------------- toasts ---------------------------- */

export type ToastKind = "success" | "error" | "info" | "warning";
interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  desc?: string;
}

const ToastCtx = createContext<{ push: (kind: ToastKind, title: string, desc?: string) => void }>({
  push: () => {},
});

export const useToast = () => useContext(ToastCtx);

const toastIcon: Record<ToastKind, typeof Info> = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
  warning: AlertTriangle,
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const idRef = useRef(1);

  const push = useCallback((kind: ToastKind, title: string, desc?: string) => {
    const id = idRef.current++;
    setToasts((t) => [...t.slice(-3), { id, kind, title, desc }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 bottom-20 z-[90] flex flex-col items-center gap-2 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:items-end lg:bottom-5"
      >
        {toasts.map((t) => {
          const Icon = toastIcon[t.kind];
          return (
            <div
              key={t.id}
              className="a-scale-in pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-line bg-panel p-3.5 shadow-lift"
            >
              <Icon
                size={19}
                className={cx(
                  "mt-0.5 shrink-0",
                  t.kind === "success" && "text-ok",
                  t.kind === "error" && "text-bad",
                  t.kind === "warning" && "text-warn",
                  t.kind === "info" && "text-brand"
                )}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-snug">{t.title}</p>
                {t.desc && <p className="mt-0.5 text-[13px] leading-snug text-sub">{t.desc}</p>}
              </div>
              <button
                onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}
                className="rounded-md p-1 text-sub transition-colors hover:bg-card hover:text-ink"
                aria-label="Dismiss notification"
              >
                <X size={15} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}

/* -------------------------------- auth ----------------------------- */

interface AuthState {
  user: Profile | null;
  role: Role;
  booting: boolean;
  refresh: () => void;
  setUser: (p: Profile | null) => void;
  signOut: () => void;
}

const AuthCtx = createContext<AuthState>({
  user: null,
  role: "user",
  booting: true,
  refresh: () => {},
  setUser: () => {},
  signOut: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [role, setRole] = useState<Role>("user");
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      sim.boot();
      await sim.ensureHashes();
      if (!alive) return;
      const m = sim.me();
      if (m) {
        setUser(m.profile);
        setRole(m.role);
      }
      setBooting(false);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const refresh = useCallback(() => {
    const m = sim.me();
    setUser(m?.profile ?? null);
    setRole(m?.role ?? "user");
  }, []);

  const signOut = useCallback(() => {
    sim.logout();
    setUser(null);
    setRole("user");
  }, []);

  const value = useMemo(
    () => ({ user, role, booting, refresh, setUser, signOut }),
    [user, role, booting, refresh, signOut]
  );

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
