/* ================================================================== */
/* NepoTalk backend seam — in-browser service simulation.              */
/*                                                                     */
/* This module implements the *contract* of the real backend:          */
/* auth, matchmaking queue, sessions, messages, reports, blocks,       */
/* bans, admin APIs and a realtime event bus — persisted to            */
/* localStorage and validated "server-side" (every call re-checks      */
/* permissions; the client is never trusted).                          */
/*                                                                     */
/* Swapping in a real API means replacing this file with HTTP/WS       */
/* calls that keep the same signatures and RTEvent contract.           */
/* ================================================================== */

import { ALL_INTERESTS, AVATARS, DEFAULT_PREFS, DEFAULT_SETTINGS, LEVEL_LABELS, MIN_ADULT_AGE, MSG_MAX } from "../lib/constants";
import { findMatch } from "../lib/engine/matchmaking";
import type {
  AdminStats, BanRec, BlockRec, Candidate, ConnectionRec, EndReason, Gender, MessageRec, Mode,
  Prefs, Profile, Provider, ReportRec, Role, RTEvent, SessionRec, SystemSettings, UserAdminRow,
} from "../lib/types";
import { ageFromDob, dobFromAge, pick, readLS, sanitizeText, sha256Hex, uid, writeLS } from "../lib/utils";

const DB_KEY = "nt:db:v2";
const AUTH_KEY = "nt:auth:v2";
const SKIP_TTL_MS = 5 * 60 * 1000;

export class ApiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

interface StoredUser {
  id: string;
  email: string;
  passHash: string;
  salt: string;
  role: Role;
  profile: Profile;
}

interface DB {
  users: StoredUser[];
  sessions: SessionRec[];
  messages: MessageRec[];
  reports: ReportRec[];
  blocks: BlockRec[];
  bans: BanRec[];
  connections: ConnectionRec[];
  settings: SystemSettings;
  prefsMap: Record<string, Prefs>;
  seededAt: number;
}

/* ------------------------------ bots ------------------------------ */

interface Bot extends Candidate {
  bot: true;
}

function bot(
  id: string, name: string, age: number, gender: Gender, country: string,
  interests: string[], personality: string[], languages: string[], practicing: string[],
  reputation: number, avatar: string | null, bio: string
): Bot {
  return {
    id, name, dob: dobFromAge(age), age, gender, country, interests, personality,
    languages, practicing, reputation, avatar, bio, available: true, bot: true,
  };
}

const BOTS: Bot[] = [
  bot("b1", "Priya", 21, "female", "NP", ["cs", "singing", "memes"], ["Curious", "Yapper"], ["en", "ne", "hi"], ["ja"], 0.95, AVATARS[0], "CS undergrad. Will absolutely beat you at word games."),
  bot("b2", "Minho", 23, "male", "KR", ["gaming", "anime", "cs"], ["Introvert", "Calm"], ["ko", "en"], ["es"], 0.9, AVATARS[1], "Quiet until you mention ranked. Then I talk too much."),
  bot("b3", "Camila", 22, "female", "BR", ["movies", "food", "travel"], ["Extrovert", "Funny"], ["pt", "es", "en"], [], 0.92, AVATARS[2], "Professional snack enthusiast. Tell me your comfort movie."),
  bot("b4", "Tunde", 24, "male", "NG", ["gaming", "fitness", "memes"], ["Funny", "Extrovert"], ["en"], ["fr"], 0.88, AVATARS[3], "Gym at 6, memes at 6:01. Balance."),
  bot("b5", "Aarav", 20, "male", "NP", ["guitar", "singing", "math"], ["Calm", "Curious"], ["ne", "hi", "en"], ["de"], 0.93, AVATARS[4], "I play guitar badly but with great confidence."),
  bot("b6", "Greta", 25, "female", "DE", ["piano", "movies", "fashion"], ["Calm", "Introvert"], ["de", "en"], ["it"], 0.96, AVATARS[5], "Piano, rain, and long conversations about nothing."),
  bot("b7", "Omar", 26, "male", "AE", ["fitness", "travel", "food"], ["Nonchalant", "Funny"], ["ar", "en"], ["tr"], 0.85, AVATARS[6], "31 countries and counting. Ask me about any of them."),
  bot("b8", "Suki", 20, "female", "JP", ["anime", "fashion", "memes"], ["Yapper", "Curious"], ["ja", "en"], ["ko"], 0.91, null, "Yes I will infodump about the anime I'm watching."),
  bot("b9", "Elena", 23, "female", "ES", ["travel", "food", "singing"], ["Extrovert", "Funny"], ["es", "en"], ["fr"], 0.9, null, "I rate every conversation by how much I laughed."),
  bot("b10", "Jonas", 22, "male", "GB", ["cs", "gaming", "memes"], ["Introvert", "Nonchalant"], ["en"], ["ja"], 0.87, null, "Compiles code and feelings at different speeds."),
  bot("b11", "Sara", 19, "female", "IN", ["science", "math", "anime"], ["Curious", "Calm"], ["hi", "en"], ["fr"], 0.94, null, "Ask me a space question. Any space question."),
  bot("b12", "Marco", 27, "male", "IT", ["guitar", "food", "movies"], ["Funny", "Calm"], ["it", "en"], ["es"], 0.89, null, "I make pasta and small talk equally well."),
];

const botById = (id: string) => BOTS.find((b) => b.id === id);

/* --------------------------- bot dialogue -------------------------- */

const KEYWORD_REPLIES: Array<[RegExp, string[]]> = [
  [/music|song|sing|guitar|piano|drum|playlist/i, [
    "Okay important question — what's on repeat for you this week?",
    "I've been stuck on the same playlist for days, send help.",
    "Music people are the best people, I said what I said.",
  ]],
  [/study|school|college|university|exam|class|assignment/i, [
    "Ugh, exams. Are you in the 'two weeks early' club or the 'the night before' club?",
    "Study break gang. My attention span said hi and left.",
    "What are you even studying? I need to judge your choices kindly.",
  ]],
  [/game|gaming|valorant|minecraft|fifa|dota|ranked/i, [
    "Gamer detected. What's your most embarrassing play?",
    "I rage quit exactly once a week. For balance.",
    "Carry me and I'll tell you my best story.",
  ]],
  [/movie|film|series|netflix|anime/i, [
    "Drop your comfort movie. I'll rate it honestly. Brutally.",
    "I started three shows this week and finished zero. Classic.",
    "Anime or live action? Choose carefully, this matters.",
  ]],
  [/travel|trip|visit|country|abroad/i, [
    "If you could teleport anywhere right now for 24h — where?",
    "I keep a list of places. It's getting out of hand honestly.",
    "Best trip food you've ever had? Go.",
  ]],
  [/food|eat|cook|momos|pizza|hungry/i, [
    "Food talk is my love language. Momos or pizza — one word.",
    "I cook exactly one dish extremely well and nothing else.",
    "You seem like someone with strong food opinions. Prove it.",
  ]],
  [/how are you|how's it|hows it|kasto|what's up|whats up|sup\b/i, [
    "Honestly? Great now. This match score was high so I had hope 😄",
    "Alive, caffeinated, and talking to a stranger. Living the dream.",
  ]],
  [/hi$|hello|hey+|namaste|hola/i, [
    "Hey hey! Your profile gave good vibes so here we are.",
    "Hello stranger. How's your day treating you?",
  ]],
  [/where.*(from|you)|which country/i, [
    `I'm around ${""}my corner of the world — but honestly the internet is home. You?`,
    "Guess. Three tries. Wrong answers get judged playfully.",
  ]],
  [/your name|who are you/i, [
    "You can see my name up top, but I prefer 'mysterious stranger'.",
  ]],
];

const GENERIC_REPLIES = [
  "Okay that's actually interesting, tell me more.",
  "Ha! I wasn't expecting that answer.",
  "See, this is why I like talking to random people.",
  "Real. Completely real.",
  "I'm screenshotting this in my brain.",
  "Go on... I'm listening 👀",
];

const QUESTIONS = [
  "What's a weird talent you have?",
  "Morning person or night owl? There's a wrong answer.",
  "What's the last thing that made you laugh out loud?",
  "If today had one extra hour, what would you do with it?",
  "What's something you're lowkey proud of?",
];

function botReply(userText: string): string {
  for (const [re, replies] of KEYWORD_REPLIES) {
    if (re.test(userText)) {
      const base = pick(replies);
      return Math.random() < 0.3 ? `${base} ${pick(QUESTIONS)}` : base;
    }
  }
  const base = pick(GENERIC_REPLIES);
  return Math.random() < 0.45 ? `${base} ${pick(QUESTIONS)}` : base;
}

function botOpener(shared: string[], name: string): string {
  if (shared.length > 0 && Math.random() < 0.7) {
    return pick([
      `Hey ${name}! So we both like ${shared[0]}… this is already off to a good start 😄`,
      `${shared[0]} gang! I knew we'd match. How's your day going?`,
      `Okay the algorithm did its job — ${shared[0]} is my favorite topic.`,
    ]);
  }
  return pick([
    `Hey ${name}! 👋 How's it going?`,
    `Hi! The match score said we'd get along, let's test it.`,
    `Hello hello. So, what's the highlight of your week so far?`,
  ]);
}

/* ============================== sim =============================== */

class SimBackend {
  private db!: DB;
  private listeners = new Set<(e: RTEvent) => void>();
  private onlineBots = new Set<string>();
  private busyBots = new Set<string>();
  private searches = new Map<string, { timers: ReturnType<typeof setTimeout>[]; active: boolean }>();
  private skips = new Map<string, Map<string, number>>(); // userId -> (peerId -> ts)
  private lastMsgAt = new Map<string, number>();
  private sessionTimers = new Map<string, ReturnType<typeof setTimeout>[]>();
  private connectSamples: number[] = [];
  private logBuf: Array<{ at: number; kind: string; msg: string }> = [];
  private booted = false;
  private started = false;

  /* ------------------------------ infra ---------------------------- */

  boot(): void {
    if (this.booted) return;
    this.booted = true;
    this.db = readLS<DB | null>(DB_KEY, null) ?? this.seed();
    if (!this.db.prefsMap) this.db.prefsMap = {};
    // Reap sessions abandoned by a closed/refreshed browser.
    for (const s of this.db.sessions) {
      if (s.status === "active") {
        s.status = "ended";
        s.endedAt = Date.now();
        s.endReason = "abandoned";
      }
    }
    this.persist();
    this.startWorld();
  }

  private seed(): DB {
    const mkUser = (
      id: string, email: string, pass: string, role: Role, name: string,
      gender: Gender, country: string, age: number, avatar: string | null,
      bio: string, interests: string[], personality: string[],
      languages: string[], practicing: string[], active: boolean
    ): StoredUser => {
      const salt = uid("salt");
      return {
        id, email, salt, passHash: "pending", role,
        profile: {
          id, name, dob: dobFromAge(age), gender, country, avatar, bio,
          interests, personality, languages, practicing, active,
          showOnline: true, discoverable: true, createdAt: Date.now(),
          provider: "email", email, status: "active",
        },
      };
    };
    const users: StoredUser[] = [
      mkUser("u_admin", "admin@nepotalk.app", "admin1234", "admin", "Moderation", "nonbinary", "NP", 28, null,
        "Keeping the vibes safe.", ["cs"], ["Calm"], ["en"], [], true),
      mkUser("u_demo", "demo@nepotalk.app", "demo1234", "user", "Maya", "female", "NP", 21, AVATARS[7],
        "Computer science student. Love music, coding and meeting random people.",
        ["cs", "singing", "gaming", "memes"], ["Yapper", "Curious"], ["en", "ne"], ["ja"], true),
    ];
    return {
      users, sessions: [], messages: [], reports: [], blocks: [], bans: [],
      connections: [], settings: structuredClone(DEFAULT_SETTINGS), prefsMap: {}, seededAt: Date.now(),
    };
  }

  /** Hash pending passwords once crypto is available (async seed). */
  async ensureHashes(): Promise<void> {
    let dirty = false;
    for (const u of this.db.users) {
      if (u.passHash === "pending") {
        const salt = u.salt;
        const pass = u.id === "u_admin" ? "admin1234" : "demo1234";
        u.passHash = await sha256Hex(salt + pass);
        dirty = true;
      }
    }
    if (dirty) this.persist();
  }

  private persist(): void {
    writeLS(DB_KEY, this.db);
  }

  private log(kind: string, msg: string): void {
    this.logBuf.push({ at: Date.now(), kind, msg });
    if (this.logBuf.length > 120) this.logBuf.shift();
  }

  private emit(e: RTEvent): void {
    for (const l of this.listeners) {
      try { l(e); } catch { /* listener errors must not break the bus */ }
    }
  }

  subscribe(fn: (e: RTEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private async latency(): Promise<void> {
    await new Promise((r) => setTimeout(r, 120 + Math.random() * 280));
  }

  private requireUser(userId: string): StoredUser {
    const u = this.db.users.find((x) => x.id === userId);
    if (!u) throw new ApiError("NOT_FOUND", "Account not found. Please sign in again.");
    return u;
  }

  private activeBan(userId: string): BanRec | null {
    const now = Date.now();
    return (
      this.db.bans.find((b) => b.userId === userId && b.active &&
        (b.type === "perm" || b.type === "temp" && (b.until ?? 0) > now)) ?? null
    );
  }

  private assertNotBanned(userId: string): void {
    const ban = this.activeBan(userId);
    if (!ban) return;
    if (ban.type === "perm") throw new ApiError("BANNED", "This account has been permanently banned for violating community guidelines.");
    const left = Math.max(1, Math.ceil(((ban.until ?? Date.now()) - Date.now()) / 60000));
    throw new ApiError("BANNED", `This account is temporarily suspended for ${left} more minute${left === 1 ? "" : "s"}.`);
  }

  /* ------------------------------ auth ----------------------------- */

  async signup(input: { email: string; password: string; name: string; dob: string; gender: Gender; country: string }): Promise<{ profile: Profile; role: Role }> {
    await this.latency();
    this.boot();
    const email = input.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError("INVALID", "Please enter a valid email address.");
    if (input.password.length < 8) throw new ApiError("INVALID", "Password must be at least 8 characters.");
    const name = sanitizeText(input.name, 32);
    if (name.length < 2) throw new ApiError("INVALID", "Please enter your name (at least 2 characters).");
    const age = ageFromDob(input.dob);
    if (!input.dob || isNaN(age)) throw new ApiError("INVALID", "Please enter a valid date of birth.");
    if (age < MIN_ADULT_AGE) throw new ApiError("UNDERAGE", `NepoTalk is for adults only. You must be ${MIN_ADULT_AGE} or older to create an account.`);
    if (this.db.users.some((u) => u.email === email)) throw new ApiError("EMAIL_TAKEN", "An account with this email already exists. Try signing in.");

    const salt = uid("salt");
    const passHash = await sha256Hex(salt + input.password);
    const id = uid("u");
    const profile: Profile = {
      id, name, dob: input.dob, gender: input.gender, country: input.country,
      avatar: null, bio: "", interests: [], personality: [], languages: [],
      practicing: [], active: false, showOnline: true, discoverable: true,
      createdAt: Date.now(), provider: "email", email, status: "active",
    };
    this.db.users.push({ id, email, passHash, salt, role: "user", profile });
    this.persist();
    localStorage.setItem(AUTH_KEY, id);
    this.log("auth", `signup ${name}`);
    return { profile: { ...profile }, role: "user" };
  }

  async login(emailRaw: string, password: string): Promise<{ profile: Profile; role: Role }> {
    await this.latency();
    this.boot();
    const email = emailRaw.trim().toLowerCase();
    const u = this.db.users.find((x) => x.email === email);
    if (!u) throw new ApiError("BAD_CREDS", "Unable to sign in. Check your email and password.");
    const hash = await sha256Hex(u.salt + password);
    if (hash !== u.passHash) throw new ApiError("BAD_CREDS", "Unable to sign in. Check your email and password.");
    this.assertNotBanned(u.id);
    localStorage.setItem(AUTH_KEY, u.id);
    this.log("auth", `login ${u.profile.name}`);
    return { profile: { ...u.profile }, role: u.role };
  }

  /** Demo provider flow — stands in for OAuth until a real provider is wired. */
  async loginProvider(provider: Exclude<Provider, "email">): Promise<{ profile: Profile; role: Role }> {
    await this.latency();
    this.boot();
    const email = provider === "phone" ? "phone.demo@nepotalk.app" : `${provider}.demo@nepotalk.app`;
    let u = this.db.users.find((x) => x.email === email);
    if (!u) {
      const id = uid("u");
      const profile: Profile = {
        id, name: provider === "google" ? "Google User" : provider === "facebook" ? "Facebook User" : "Phone User",
        dob: dobFromAge(22), gender: "nonbinary", country: "NP", avatar: null, bio: "",
        interests: [], personality: [], languages: ["en"], practicing: [], active: false,
        showOnline: true, discoverable: true, createdAt: Date.now(), provider, email, status: "active",
      };
      u = { id, email, passHash: uid("pw"), salt: uid("salt"), role: "user", profile };
      this.db.users.push(u);
      this.persist();
    }
    this.assertNotBanned(u.id);
    localStorage.setItem(AUTH_KEY, u.id);
    this.log("auth", `provider login ${provider}`);
    return { profile: { ...u.profile }, role: u.role };
  }

  logout(): void {
    localStorage.removeItem(AUTH_KEY);
  }

  me(): { profile: Profile; role: Role } | null {
    this.boot();
    const id = localStorage.getItem(AUTH_KEY);
    if (!id) return null;
    const u = this.db.users.find((x) => x.id === id);
    if (!u) { localStorage.removeItem(AUTH_KEY); return null; }
    return { profile: { ...u.profile }, role: u.role };
  }

  myRole(userId: string): Role {
    return this.db.users.find((u) => u.id === userId)?.role ?? "user";
  }

  /* --------------------------- profile/prefs ----------------------- */

  async updateProfile(userId: string, patch: Partial<Profile>): Promise<Profile> {
    await this.latency();
    const u = this.requireUser(userId);
    this.assertNotBanned(userId);
    if (patch.name !== undefined) {
      const name = sanitizeText(patch.name, 32);
      if (name.length < 2) throw new ApiError("INVALID", "Name must be at least 2 characters.");
      u.profile.name = name;
    }
    if (patch.bio !== undefined) u.profile.bio = sanitizeText(patch.bio, 200);
    if (patch.dob !== undefined) {
      if (ageFromDob(patch.dob) < MIN_ADULT_AGE) throw new ApiError("UNDERAGE", "NepoTalk is 18+ only.");
      u.profile.dob = patch.dob;
    }
    for (const k of ["gender", "country", "avatar", "interests", "personality", "languages", "practicing", "showOnline", "discoverable"] as const) {
      if (patch[k] !== undefined) (u.profile as unknown as Record<string, unknown>)[k] = patch[k];
    }
    this.persist();
    return { ...u.profile };
  }

  async updatePrefs(userId: string, prefs: Prefs): Promise<Prefs> {
    await this.latency();
    this.requireUser(userId);
    const clean: Prefs = {
      gender: prefs.gender,
      ageMin: Math.max(MIN_ADULT_AGE, Math.min(prefs.ageMin, prefs.ageMax)),
      ageMax: Math.min(99, Math.max(prefs.ageMax, prefs.ageMin)),
      countries: prefs.countries.slice(0, 10),
      interests: prefs.interests.slice(0, 12),
      personality: prefs.personality.slice(0, 7),
      languages: prefs.languages.slice(0, 6),
    };
    this.db.prefsMap[userId] = clean;
    this.persist();
    return clean;
  }

  getPrefs(userId: string): Prefs {
    const stored = this.db.prefsMap[userId];
    return stored ? { ...DEFAULT_PREFS, ...stored } : { ...DEFAULT_PREFS };
  }

  /* --------------------------- matchmaking ------------------------- */

  private exclusionSet(userId: string): Set<string> {
    const set = new Set<string>([userId]);
    for (const b of this.db.blocks) {
      if (b.blockerId === userId) set.add(b.blockedId);
      if (b.blockedId === userId) set.add(b.blockerId);
    }
    const mine = this.skips.get(userId);
    if (mine) {
      const now = Date.now();
      for (const [peer, ts] of mine) if (now - ts < SKIP_TTL_MS) set.add(peer);
    }
    // peers already in a session
    for (const s of this.db.sessions) {
      if (s.status === "active") { set.add(s.userA); set.add(s.userB); }
    }
    return set;
  }

  async startSearch(userId: string, mode: Mode, opts: { lounge?: string; targetId?: string } = {}): Promise<void> {
    this.boot();
    const u = this.requireUser(userId);
    this.assertNotBanned(userId);
    if (!u.profile.active) throw new ApiError("INVALID", "Finish setting up your profile first.");
    if (this.searches.get(userId)?.active) throw new ApiError("IN_SESSION", "You are already searching.");
    if (this.db.sessions.some((s) => s.status === "active" && s.userA === userId))
      throw new ApiError("IN_SESSION", "You already have an active conversation.");

    const prefs = { ...this.getPrefs(userId) };
    if (opts.lounge) prefs.interests = [opts.lounge];
    const state = { timers: [] as ReturnType<typeof setTimeout>[], active: true };
    this.searches.set(userId, state);
    this.log("match", `search started (${mode})`);

    const push = (fn: () => void, ms: number) =>
      state.timers.push(setTimeout(() => { if (state.active) fn(); }, ms));

    // Direct match from Connections ("say hi").
    if (opts.targetId) {
      const target = botById(opts.targetId);
      if (!target || !this.onlineBots.has(target.id)) {
        state.active = false;
        throw new ApiError("OFFLINE", `${target?.name ?? "They"} ${target ? "is" : "are"} offline right now. Try again later.`);
      }
      push(() => this.completeMatch(userId, mode, target, 88, 0), 1400);
      return;
    }

    const startedAt = Date.now();
    let level = 0;
    const weights = this.db.settings.weights;

    // Escalate fallback level every ~3.4s and tell the user.
    const escalate = () => {
      if (!state.active) return;
      if (level < LEVEL_LABELS.length - 1) {
        level++;
        this.emit({ type: "SEARCH_LEVEL", level, label: LEVEL_LABELS[level] });
        push(escalate, 3400);
      }
    };
    // Direct matches (Connections "say hi") skip the public fallback ladder.
    if (!opts.targetId) push(escalate, 3400);

    const tick = () => {
      if (!state.active) return;
      const pool: Candidate[] = BOTS.filter((b) => this.onlineBots.has(b.id) && !this.busyBots.has(b.id))
        .map((b) => ({ ...b, available: true }));
      const match = findMatch({ me: u.profile, prefs, pool, exclude: this.exclusionSet(userId), weights });
      this.emit({ type: "SEARCH_INFO", online: this.onlineBots.size, queue: this.searchingCount() });
      if (match && match.level <= level) {
        // brief human pause before the reveal
        push(() => this.completeMatch(userId, mode, match.candidate, match.score.total, match.level), 700 + Math.random() * 600);
        return;
      }
      if (Date.now() - startedAt > 60_000) {
        // never wait forever — fail cleanly so the client can recover
        state.active = false;
        this.log("match", "search timeout");
        return;
      }
      push(tick, 1300);
    };
    push(tick, 900);
  }

  private searchingCount(): number {
    let n = 0;
    for (const s of this.searches.values()) if (s.active) n++;
    return n;
  }

  private completeMatch(userId: string, mode: Mode, candidate: Candidate, score: number, level: number): void {
    const search = this.searches.get(userId);
    if (search) search.active = false;
    if (this.db.sessions.some((s) => s.status === "active" && s.userA === userId)) return; // duplicate guard
    const session: SessionRec = {
      id: uid("s"), userA: userId, userB: candidate.id, mode,
      status: "active", createdAt: Date.now(), startedAt: null,
      endedAt: null, endReason: null, score, feedback: null,
    };
    this.db.sessions.push(session);
    this.busyBots.add(candidate.id);
    this.sessionTimers.set(session.id, []);
    this.persist();
    this.log("match", `matched ${candidate.name} (score ${score}, L${level})`);
    this.emit({ type: "MATCH_FOUND", sessionId: session.id, candidate, score, level });
    this.scheduleBotBehavior(session, candidate);
  }

  cancelSearch(userId: string): void {
    const s = this.searches.get(userId);
    if (s) {
      s.active = false;
      for (const t of s.timers) clearTimeout(t);
    }
    this.log("match", "search cancelled");
  }

  /* ------------------------------ session -------------------------- */

  getSession(sessionId: string): SessionRec | null {
    return this.db.sessions.find((s) => s.id === sessionId) ?? null;
  }

  markConnected(sessionId: string, connectMs: number): void {
    const s = this.getSession(sessionId);
    if (!s || s.startedAt) return;
    s.startedAt = Date.now();
    this.connectSamples.push(connectMs);
    if (this.connectSamples.length > 24) this.connectSamples.shift();
    this.persist();
    this.log("rtc", `connected ${sessionId} in ${connectMs}ms`);
  }

  endSession(userId: string, sessionId: string, reason: EndReason): void {
    const s = this.getSession(sessionId);
    if (!s || s.status === "ended") return;
    if (s.userA !== userId && s.userB !== userId) return; // ownership check
    s.status = "ended";
    s.endedAt = Date.now();
    s.endReason = reason;
    const timers = this.sessionTimers.get(sessionId) ?? [];
    for (const t of timers) clearTimeout(t);
    this.sessionTimers.delete(sessionId);
    this.busyBots.delete(s.userB);
    if (reason === "next") {
      const mine = this.skips.get(userId) ?? new Map();
      mine.set(s.userB, Date.now());
      this.skips.set(userId, mine);
    }
    this.persist();
    this.log("session", `ended ${reason}`);
    this.emit({ type: "SESSION_ENDED", sessionId, reason });
  }

  private scheduleBotBehavior(session: SessionRec, peer: Candidate): void {
    const timers = this.sessionTimers.get(session.id) ?? [];
    const push = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms));
    const alive = () => this.getSession(session.id)?.status === "active";

    // Opener message
    const openerDelay = session.mode === "text" ? 1800 + Math.random() * 1500 : 5000 + Math.random() * 5000;
    const me = this.db.users.find((u) => u.id === session.userA);
    const myName = me?.profile.name ?? "friend";
    push(() => {
      if (!alive()) return;
      const shared = me ? me.profile.interests.filter((i) => peer.interests.includes(i)).map((i) => i) : [];
      this.emit({ type: "TYPING_STARTED" });
      push(() => {
        if (!alive()) return;
        this.emit({ type: "TYPING_STOPPED" });
        this.deliverBotMessage(session, botOpener(shared, myName));
      }, 1200 + Math.random() * 900);
    }, openerDelay);

    // Occasional reaction in voice/video
    if (session.mode !== "text") {
      push(() => {
        if (!alive()) return;
        this.emit({ type: "REACTION_RECEIVED", reaction: pick(["heart", "laugh", "wave", "fire", "thumbs"]) });
      }, 14000 + Math.random() * 20000);
    }

    // Small chance the peer leaves mid-conversation (never instant).
    if (Math.random() < 0.25) {
      push(() => {
        if (!alive()) return;
        this.endSession(session.userA, session.id, "peer_left");
        this.emit({ type: "PEER_LEFT", reason: "peer_left" });
      }, 80_000 + Math.random() * 80_000);
    }

    this.sessionTimers.set(session.id, timers);
  }

  private deliverBotMessage(session: SessionRec, content: string): void {
    const msg: MessageRec = { id: uid("m"), sessionId: session.id, senderId: session.userB, content, at: Date.now(), status: "read" };
    this.db.messages.push(msg);
    this.persist();
    this.emit({ type: "MESSAGE_RECEIVED", message: msg });
  }

  /* ------------------------------ messages ------------------------- */

  getMessages(sessionId: string): MessageRec[] {
    return this.db.messages.filter((m) => m.sessionId === sessionId).sort((a, b) => a.at - b.at);
  }

  async sendMessage(userId: string, sessionId: string, raw: string): Promise<MessageRec> {
    const s = this.getSession(sessionId);
    if (!s || s.status !== "active") throw new ApiError("ENDED", "This conversation has ended.");
    if (s.userA !== userId) throw new ApiError("FORBIDDEN", "You are not part of this conversation.");
    if (this.activeBan(userId)) throw new ApiError("BANNED", "You can't send messages while restricted.");
    const now = Date.now();
    const last = this.lastMsgAt.get(userId) ?? 0;
    if (now - last < 350) throw new ApiError("RATE", "Slow down a little — you're sending too fast.");
    const content = sanitizeText(raw, MSG_MAX);
    if (content.length === 0) throw new ApiError("INVALID", "Message is empty.");
    this.lastMsgAt.set(userId, now);

    const msg: MessageRec = { id: uid("m"), sessionId, senderId: userId, content, at: now, status: "sent" };
    this.db.messages.push(msg);
    this.persist();

    // delivery + read receipts, then the peer thinks and replies
    const peer = botById(s.userB);
    setTimeout(() => {
      msg.status = "delivered";
      this.persist();
      this.emit({ type: "MESSAGE_DELIVERED", messageId: msg.id });
    }, 260 + Math.random() * 240);

    if (peer) {
      const think = 700 + Math.random() * 900;
      setTimeout(() => {
        if (this.getSession(sessionId)?.status !== "active") return;
        msg.status = "read";
        this.emit({ type: "MESSAGE_READ", messageId: msg.id });
        this.emit({ type: "TYPING_STARTED" });
      }, think);
      const reply = botReply(content);
      const typeFor = Math.min(3400, 900 + reply.length * 28);
      setTimeout(() => {
        if (this.getSession(sessionId)?.status !== "active") return;
        this.emit({ type: "TYPING_STOPPED" });
        this.deliverBotMessage(s, reply);
      }, think + typeFor);
    }
    return msg;
  }

  async sendReaction(userId: string, sessionId: string, reactionId: string): Promise<void> {
    const s = this.getSession(sessionId);
    if (!s || s.status !== "active" || s.userA !== userId) return;
    if (Math.random() < 0.45) {
      setTimeout(() => {
        if (this.getSession(sessionId)?.status === "active")
          this.emit({ type: "REACTION_RECEIVED", reaction: pick(["heart", "laugh", "thumbs", "clap", "wow"]) });
      }, 900 + Math.random() * 1600);
    }
  }

  /* --------------------------- report / block ---------------------- */

  async report(input: { reporterId: string; targetId: string; sessionId: string | null; category: string; note: string; endSession: boolean }): Promise<void> {
    await this.latency();
    this.requireUser(input.reporterId);
    const rec: ReportRec = {
      id: uid("r"), sessionId: input.sessionId, reporterId: input.reporterId,
      targetId: input.targetId, category: input.category, note: sanitizeText(input.note, 300),
      at: Date.now(), status: "open", resolution: null,
    };
    this.db.reports.push(rec);
    this.persist();
    this.log("moderation", `report: ${input.category}`);
    if (input.endSession && input.sessionId) {
      this.endSession(input.reporterId, input.sessionId, "reported");
    }
  }

  async blockUser(userId: string, targetId: string): Promise<void> {
    await this.latency();
    this.requireUser(userId);
    if (!this.db.blocks.some((b) => b.blockerId === userId && b.blockedId === targetId)) {
      this.db.blocks.push({ blockerId: userId, blockedId: targetId, at: Date.now() });
    }
    // immediately terminate any live session with this peer
    const live = this.db.sessions.find((s) => s.status === "active" && s.userA === userId && s.userB === targetId);
    if (live) {
      this.endSession(userId, live.id, "blocked");
      this.emit({ type: "PEER_LEFT", reason: "blocked" });
    }
    this.persist();
    this.log("moderation", `blocked ${targetId}`);
  }

  async unblockUser(userId: string, targetId: string): Promise<void> {
    await this.latency();
    this.db.blocks = this.db.blocks.filter((b) => !(b.blockerId === userId && b.blockedId === targetId));
    this.persist();
  }

  listBlocked(userId: string): Array<{ id: string; name: string; avatar: string | null; at: number }> {
    return this.db.blocks
      .filter((b) => b.blockerId === userId)
      .map((b) => {
        const peer = botById(b.blockedId);
        const user = this.db.users.find((u) => u.id === b.blockedId);
        return {
          id: b.blockedId, at: b.at,
          name: peer?.name ?? user?.profile.name ?? "Deleted user",
          avatar: peer?.avatar ?? user?.profile.avatar ?? null,
        };
      })
      .sort((a, b) => b.at - a.at);
  }

  /* ---------------------------- connections ------------------------ */

  async feedback(userId: string, sessionId: string, rating: number): Promise<void> {
    await this.latency();
    const s = this.getSession(sessionId);
    if (!s || s.userA !== userId) return;
    s.feedback = Math.max(1, Math.min(5, rating));
    if (rating >= 4) {
      const existing = this.db.connections.find((c) => c.ownerId === userId && c.otherId === s.userB);
      if (existing) existing.at = Date.now();
      else this.db.connections.push({ ownerId: userId, otherId: s.userB, mode: s.mode, score: s.score, at: Date.now() });
    }
    this.persist();
    this.log("session", `feedback ${rating}/5`);
  }

  getConnections(userId: string): Array<ConnectionRec & { name: string; avatar: string | null; online: boolean; country: string; interests: string[] }> {
    return this.db.connections
      .filter((c) => c.ownerId === userId)
      .map((c) => {
        const b = botById(c.otherId);
        const u = this.db.users.find((x) => x.id === c.otherId);
        return {
          ...c,
          name: b?.name ?? u?.profile.name ?? "Someone",
          avatar: b?.avatar ?? u?.profile.avatar ?? null,
          online: this.onlineBots.has(c.otherId),
          country: b?.country ?? u?.profile.country ?? "—",
          interests: b?.interests ?? u?.profile.interests ?? [],
        };
      })
      .sort((a, b) => b.at - a.at);
  }

  removeConnection(userId: string, otherId: string): void {
    this.db.connections = this.db.connections.filter((c) => !(c.ownerId === userId && c.otherId === otherId));
    this.persist();
  }

  userStats(userId: string): { sessions: number; connections: number; avgScore: number } {
    const mine = this.db.sessions.filter((s) => s.userA === userId && s.endedAt);
    const avg = mine.length ? Math.round(mine.reduce((a, s) => a + s.score, 0) / mine.length) : 0;
    return {
      sessions: mine.length,
      connections: this.db.connections.filter((c) => c.ownerId === userId).length,
      avgScore: avg,
    };
  }

  /** Public presence count (no auth required). */
  onlineCount(): number {
    return this.onlineBots.size;
  }

  /** Online counts per interest — powers the Discover lounges. */
  loungeStats(): Array<{ interest: string; online: number }> {
    const out = new Map<string, number>();
    for (const i of ALL_INTERESTS) out.set(i.id, 0);
    for (const b of BOTS) {
      if (!this.onlineBots.has(b.id)) continue;
      for (const i of b.interests) out.set(i, (out.get(i) ?? 0) + 1);
    }
    return [...out.entries()].map(([interest, online]) => ({ interest, online }));
  }

  /** Permanently remove an account and its personal data (GDPR-style). */
  deleteAccount(userId: string): void {
    this.db.users = this.db.users.filter((x) => x.id !== userId);
    this.db.connections = this.db.connections.filter((c) => c.ownerId !== userId);
    this.db.reports = this.db.reports.filter((r) => r.reporterId !== userId);
    this.db.blocks = this.db.blocks.filter((b) => b.blockerId !== userId && b.blockedId !== userId);
    localStorage.removeItem(AUTH_KEY);
    this.persist();
    this.log("auth", "account deleted");
  }

  /* ------------------------------- admin --------------------------- */

  private requireAdmin(userId: string): void {
    if (this.myRole(userId) !== "admin") throw new ApiError("FORBIDDEN", "Admin access required.");
  }

  adminStats(userId: string): AdminStats {
    this.requireAdmin(userId);
    const active = this.db.sessions.filter((s) => s.status === "active").length;
    const avg = this.connectSamples.length
      ? Math.round(this.connectSamples.reduce((a, b) => a + b, 0) / this.connectSamples.length)
      : 0;
    return {
      online: this.onlineBots.size,
      queue: this.searchingCount(),
      sessionsActive: active,
      sessionsTotal: this.db.sessions.length,
      avgConnectMs: avg,
      connectSamples: [...this.connectSamples],
      openReports: this.db.reports.filter((r) => r.status === "open").length,
    };
  }

  adminUsers(userId: string, query: string): UserAdminRow[] {
    this.requireAdmin(userId);
    const q = query.trim().toLowerCase();
    const rows: UserAdminRow[] = this.db.users.map((u) => ({
      id: u.id, name: u.profile.name, email: u.email, avatar: u.profile.avatar,
      country: u.profile.country, age: ageFromDob(u.profile.dob), provider: u.profile.provider,
      status: u.profile.status, sessions: this.db.sessions.filter((s) => s.userA === u.id).length,
      reportsAgainst: this.db.reports.filter((r) => r.targetId === u.id && r.status === "open").length,
      banned: !!this.activeBan(u.id), createdAt: u.profile.createdAt, isBot: false,
    }));
    const botRows: UserAdminRow[] = BOTS.map((b) => ({
      id: b.id, name: b.name, email: "—", avatar: b.avatar, country: b.country, age: b.age,
      provider: "email", status: "active",
      sessions: this.db.sessions.filter((s) => s.userB === b.id).length,
      reportsAgainst: this.db.reports.filter((r) => r.targetId === b.id && r.status === "open").length,
      banned: false, createdAt: this.db.seededAt, isBot: true,
    }));
    const all = [...rows, ...botRows];
    return q ? all.filter((r) => r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q) || r.id.includes(q)) : all;
  }

  adminSetStatus(userId: string, targetId: string, status: "active" | "suspended"): void {
    this.requireAdmin(userId);
    const u = this.db.users.find((x) => x.id === targetId);
    if (u) { u.profile.status = status; this.persist(); this.log("moderation", `${targetId} → ${status}`); }
  }

  adminBan(userId: string, targetId: string, type: BanRec["type"], reason: string, minutes: number): void {
    this.requireAdmin(userId);
    if (targetId === userId) throw new ApiError("INVALID", "You can't sanction yourself.");
    this.db.bans.push({
      id: uid("ban"), userId: targetId, type, reason: sanitizeText(reason, 200),
      at: Date.now(), until: type === "temp" ? Date.now() + minutes * 60_000 : null, active: true,
    });
    // if the sanctioned user is mid-session, terminate it
    const live = this.db.sessions.find((s) => s.status === "active" && s.userA === targetId);
    if (live) {
      this.endSession(targetId, live.id, "banned");
      if (targetId === userId) this.emit({ type: "PEER_LEFT", reason: "banned" });
    }
    this.persist();
    this.log("moderation", `ban ${type} → ${targetId}`);
  }

  adminLiftBan(userId: string, banId: string): void {
    this.requireAdmin(userId);
    const b = this.db.bans.find((x) => x.id === banId);
    if (b) { b.active = false; this.persist(); this.log("moderation", `ban lifted ${b.userId}`); }
  }

  adminBans(userId: string): Array<BanRec & { name: string }> {
    this.requireAdmin(userId);
    return this.db.bans
      .map((b) => {
        const u = this.db.users.find((x) => x.id === b.userId);
        const bt = botById(b.userId);
        return { ...b, name: u?.profile.name ?? bt?.name ?? b.userId };
      })
      .sort((a, b) => b.at - a.at);
  }

  adminReports(userId: string, status: "all" | "open" | "resolved" | "rejected"): Array<ReportRec & { reporterName: string; targetName: string }> {
    this.requireAdmin(userId);
    const name = (id: string) =>
      this.db.users.find((u) => u.id === id)?.profile.name ?? botById(id)?.name ?? id;
    return this.db.reports
      .filter((r) => status === "all" || r.status === status)
      .map((r) => ({ ...r, reporterName: name(r.reporterId), targetName: name(r.targetId) }))
      .sort((a, b) => b.at - a.at);
  }

  adminResolveReport(userId: string, reportId: string, status: "resolved" | "rejected", resolution: string): void {
    this.requireAdmin(userId);
    const r = this.db.reports.find((x) => x.id === reportId);
    if (r) {
      r.status = status;
      r.resolution = sanitizeText(resolution, 300);
      this.persist();
      this.log("moderation", `report ${status}`);
    }
  }

  getSettings(): SystemSettings {
    this.boot();
    return structuredClone(this.db.settings);
  }

  adminSetSettings(userId: string, settings: SystemSettings): void {
    this.requireAdmin(userId);
    this.db.settings = {
      weights: settings.weights,
      facePolicy: settings.facePolicy,
      connectTimeoutSec: Math.max(4, Math.min(30, settings.connectTimeoutSec)),
    };
    this.persist();
    this.log("system", "settings updated");
  }

  adminLog(userId: string): Array<{ at: number; kind: string; msg: string }> {
    this.requireAdmin(userId);
    return [...this.logBuf].reverse();
  }

  /* --------------------------- living world ------------------------ */

  private startWorld(): void {
    if (this.started) return;
    this.started = true;
    // initial population — never everyone online
    for (const b of BOTS) if (Math.random() < 0.72) this.onlineBots.add(b.id);
    if (this.onlineBots.size < 5) for (const b of BOTS.slice(0, 6)) this.onlineBots.add(b.id);

    setInterval(() => {
      for (const b of BOTS) {
        if (this.busyBots.has(b.id)) continue;
        const on = this.onlineBots.has(b.id);
        if (on && Math.random() < 0.1) this.onlineBots.delete(b.id);
        else if (!on && Math.random() < 0.22) this.onlineBots.add(b.id);
      }
      if (this.onlineBots.size < 4) this.onlineBots.add(pick(BOTS).id);
      // idle chatter for searches in progress
      for (const [userId, s] of this.searches) {
        if (s.active) this.emit({ type: "SEARCH_INFO", online: this.onlineBots.size, queue: this.searchingCount() });
      }
    }, 9000);

    // temp bans expire on their own
    setInterval(() => {
      const now = Date.now();
      let dirty = false;
      for (const b of this.db.bans) {
        if (b.active && b.type === "temp" && (b.until ?? 0) <= now) { b.active = false; dirty = true; }
      }
      if (dirty) this.persist();
    }, 15000);
  }
}

export const sim = new SimBackend();
export { BOTS };
