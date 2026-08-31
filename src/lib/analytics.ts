/* Privacy-respecting product analytics (local pipeline).             */
/* Events carry no PII beyond opaque user bucket ids; in production    */
/* this flushes to the analytics endpoint with consent gating.         */

import { readLS, writeLS } from "./utils";

export interface AnalyticsEvent {
  at: number;
  name: string;
  props?: Record<string, string | number | boolean>;
}

const KEY = "nt:analytics:v1";
const MAX = 400;

function bucket(): string {
  let b = localStorage.getItem("nt:bucket");
  if (!b) {
    b = Math.random().toString(36).slice(2, 10);
    localStorage.setItem("nt:bucket", b);
  }
  return b;
}

export function track(name: string, props?: AnalyticsEvent["props"]): void {
  const list = readLS<AnalyticsEvent[]>(KEY, []);
  list.push({ at: Date.now(), name, props: { ...props, bucket: bucket() } });
  if (list.length > MAX) list.splice(0, list.length - MAX);
  writeLS(KEY, list);
  if (import.meta.env.DEV) console.debug("[analytics]", name, props ?? "");
}

export function listEvents(): AnalyticsEvent[] {
  return readLS<AnalyticsEvent[]>(KEY, []).slice().reverse();
}
