/* ------------------------------------------------------------------ */
/* NepoTalk shared data models.                                        */
/* These types are the contract between the client and the backend     */
/* seam (src/server/simulator.ts). A real API would keep this shape.   */
/* ------------------------------------------------------------------ */

export type Gender = "female" | "male" | "nonbinary";
export type Mode = "video" | "audio" | "text";
export type Role = "user" | "admin";
export type Provider = "email" | "google" | "facebook" | "phone";

export interface Profile {
  id: string;
  name: string;
  dob: string; // ISO yyyy-mm-dd
  gender: Gender;
  country: string; // ISO code
  avatar: string | null;
  bio: string;
  interests: string[];
  personality: string[];
  languages: string[]; // spoken
  practicing: string[]; // learning / wants to practice
  active: boolean; // onboarding complete
  showOnline: boolean;
  discoverable: boolean;
  createdAt: number;
  provider: Provider;
  email: string;
  status: "active" | "suspended";
}

export interface Prefs {
  gender: "any" | Gender;
  ageMin: number;
  ageMax: number;
  countries: string[]; // empty = anywhere
  interests: string[]; // empty = any
  personality: string[];
  languages: string[];
}

/** A matchable user as seen by the matchmaking engine. */
export interface Candidate {
  id: string;
  name: string;
  dob: string;
  age: number;
  gender: Gender;
  country: string;
  avatar: string | null;
  bio: string;
  interests: string[];
  personality: string[];
  languages: string[];
  practicing: string[];
  reputation: number; // 0..1 safety/trust signal
  available: boolean;
}

export interface MatchWeights {
  gender: number;
  age: number;
  country: number;
  interests: number;
  languages: number;
  personality: number;
  reputation: number;
}

export interface ScoreParts {
  gender: number;
  age: number;
  country: number;
  interests: number;
  languages: number;
  personality: number;
  reputation: number;
}

export interface ScoreResult {
  total: number; // 0..100
  parts: ScoreParts;
  shared: string[]; // shared interest/personality labels
}

export type EndReason =
  | "next"
  | "end"
  | "peer_left"
  | "blocked"
  | "reported"
  | "connection_failed"
  | "banned"
  | "abandoned";

export interface SessionRec {
  id: string;
  userA: string; // real user
  userB: string; // peer (user or bot id)
  mode: Mode;
  status: "active" | "ended";
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
  endReason: EndReason | null;
  score: number;
  feedback: number | null;
}

export type MessageStatus = "sent" | "delivered" | "read";

export interface MessageRec {
  id: string;
  sessionId: string;
  senderId: string;
  content: string;
  at: number;
  status: MessageStatus;
}

export interface ReportRec {
  id: string;
  sessionId: string | null;
  reporterId: string;
  targetId: string;
  category: string;
  note: string;
  at: number;
  status: "open" | "resolved" | "rejected";
  resolution: string | null;
}

export interface BlockRec {
  blockerId: string;
  blockedId: string;
  at: number;
}

export interface BanRec {
  id: string;
  userId: string;
  type: "warning" | "temp" | "perm";
  reason: string;
  at: number;
  until: number | null;
  active: boolean;
}

export interface ConnectionRec {
  ownerId: string;
  otherId: string;
  mode: Mode;
  score: number;
  at: number;
}

export interface FacePolicyCfg {
  enabled: boolean;
  checkEverySec: number;
  warnAfterSec: number;
  restrictAfterSec: number;
  restrictForSec: number;
}

export interface SystemSettings {
  weights: MatchWeights;
  facePolicy: FacePolicyCfg;
  connectTimeoutSec: number;
}

export interface AdminStats {
  online: number;
  queue: number;
  sessionsActive: number;
  sessionsTotal: number;
  avgConnectMs: number;
  connectSamples: number[];
  openReports: number;
}

export interface UserAdminRow {
  id: string;
  name: string;
  email: string;
  avatar: string | null;
  country: string;
  age: number;
  provider: Provider;
  status: "active" | "suspended";
  sessions: number;
  reportsAgainst: number;
  banned: boolean;
  createdAt: number;
  isBot: boolean;
}

/* ----------------------- realtime event contract ------------------ */

export type RTEvent =
  | { type: "MATCH_FOUND"; sessionId: string; candidate: Candidate; score: number; level: number }
  | { type: "SEARCH_LEVEL"; level: number; label: string }
  | { type: "SEARCH_INFO"; online: number; queue: number }
  | { type: "SESSION_ENDED"; sessionId: string; reason: EndReason }
  | { type: "MESSAGE_RECEIVED"; message: MessageRec }
  | { type: "MESSAGE_DELIVERED"; messageId: string }
  | { type: "MESSAGE_READ"; messageId: string }
  | { type: "TYPING_STARTED" }
  | { type: "TYPING_STOPPED" }
  | { type: "REACTION_RECEIVED"; reaction: string }
  | { type: "PEER_LEFT"; reason: EndReason };

export type ConnectionState =
  | "idle"
  | "gathering"
  | "checking"
  | "connected"
  | "reconnecting"
  | "failed"
  | "closed";

export interface DeviceMap {
  cameras: MediaDeviceInfo[];
  mics: MediaDeviceInfo[];
  speakers: MediaDeviceInfo[];
}
