/* ================================================================== */
/* WebRTC layer.                                                       */
/*                                                                     */
/* - Real getUserMedia for the local camera/mic (with typed errors).   */
/* - Real RTCPeerConnection pair with in-memory signaling: offer,      */
/*   answer and ICE candidates are exchanged exactly as they would be  */
/*   over a signaling server. The remote participant is a simulated    */
/*   peer whose media is generated locally (canvas video capture /     */
/*   synthesized voice). Point `signal()` at a real signaling backend  */
/*   and the same state machine drives production calls.               */
/* - Connection states, ICE restart and teardown are handled here.     */
/* ================================================================== */

import type { Candidate, ConnectionState, DeviceMap, FacePolicyCfg, Mode } from "./types";

export const STUN_SERVERS: RTCConfiguration = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
  // TURN credentials would come from the backend (time-limited HMAC).
  // iceServers: [..., { urls: "turn:turn.nepotalk.app", username, credential }]
};

export type MediaErrorKind = "denied" | "notfound" | "busy" | "failed";

export class MediaError extends Error {
  kind: MediaErrorKind;
  constructor(kind: MediaErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

function mapMediaError(e: unknown): MediaError {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return new MediaError("denied", "Permission was denied. Enable camera/microphone access in your browser settings, then try again.");
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return new MediaError("notfound", "No suitable camera or microphone was found on this device.");
  if (name === "NotReadableError")
    return new MediaError("busy", "Your camera or microphone is busy in another app. Close it and try again.");
  return new MediaError("failed", "We couldn't start your media devices.");
}

export async function getLocalMedia(
  mode: Mode,
  devices: { cameraId?: string; micId?: string } = {}
): Promise<MediaStream> {
  try {
    const audio: MediaTrackConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      ...(devices.micId ? { deviceId: { ideal: devices.micId } } : {}),
    };
    if (mode === "audio") return await navigator.mediaDevices.getUserMedia({ audio });
    const video: MediaTrackConstraints = {
      width: { ideal: 1280 },
      height: { ideal: 720 },
      facingMode: "user",
      ...(devices.cameraId ? { deviceId: { ideal: devices.cameraId } } : {}),
    };
    return await navigator.mediaDevices.getUserMedia({ audio, video });
  } catch (e) {
    throw mapMediaError(e);
  }
}

export function stopStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((t) => t.stop());
}

export async function listDevices(): Promise<DeviceMap> {
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    return {
      cameras: all.filter((d) => d.kind === "videoinput"),
      mics: all.filter((d) => d.kind === "audioinput"),
      speakers: all.filter((d) => d.kind === "audiooutput"),
    };
  } catch {
    return { cameras: [], mics: [], speakers: [] };
  }
}

export interface PeerLink {
  remoteStream: MediaStream;
  state: () => ConnectionState;
  restartIce: () => void;
  close: () => void;
}

function mapIce(s: RTCIceConnectionState): ConnectionState {
  switch (s) {
    case "connected":
    case "completed":
      return "connected";
    case "disconnected":
      return "reconnecting";
    case "failed":
      return "failed";
    case "closed":
      return "closed";
    default:
      return "checking";
  }
}

/**
 * Establish a real peer connection. `local` carries the user's tracks;
 * `remoteSource` carries the (simulated) peer's tracks. Signaling is
 * performed in-memory — replace with a websocket exchange for production.
 */
export async function createPeerLink(
  local: MediaStream | null,
  remoteSource: MediaStream,
  onState: (s: ConnectionState) => void
): Promise<PeerLink> {
  const a = new RTCPeerConnection(STUN_SERVERS); // "me"
  const b = new RTCPeerConnection(STUN_SERVERS); // "them"

  const out = new MediaStream();

  a.onicecandidate = (e) => { if (e.candidate) void b.addIceCandidate(e.candidate).catch(() => {}); };
  b.onicecandidate = (e) => { if (e.candidate) void a.addIceCandidate(e.candidate).catch(() => {}); };

  b.ontrack = (e) => {
    out.addTrack(e.track);
  };
  a.ontrack = () => { /* remote of our own tracks — not rendered */ };

  a.oniceconnectionstatechange = () => onState(mapIce(a.iceConnectionState));

  local?.getTracks().forEach((t) => a.addTrack(t, local));
  remoteSource.getTracks().forEach((t) => b.addTrack(t, remoteSource));

  const offer = await a.createOffer();
  await a.setLocalDescription(offer);
  await b.setRemoteDescription(offer);
  const answer = await b.createAnswer();
  await b.setLocalDescription(answer);
  await a.setRemoteDescription(answer);

  return {
    remoteStream: out,
    state: () => mapIce(a.iceConnectionState),
    restartIce: () => a.restartIce(),
    close: () => {
      try { a.close(); } catch { /* already closed */ }
      try { b.close(); } catch { /* already closed */ }
    },
  };
}

/* --------------------- simulated peer media ----------------------- */

export interface StrangerVideo {
  stream: MediaStream;
  stop: () => void;
}

/** Renders the peer's "camera" to a canvas and captures it as a stream. */
export function createStrangerVideo(peer: Candidate): StrangerVideo {
  const W = 640, H = 480;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const img = new Image();
  img.crossOrigin = "anonymous";
  let imgReady = false;
  let failed = false;
  if (peer.avatar) {
    img.onload = () => { imgReady = true; };
    img.onerror = () => { failed = true; };
    img.src = peer.avatar;
  } else {
    failed = true;
  }

  let t = Math.random() * 100;
  let raf = 0;
  let running = true;
  const seedHue = (peer.name.charCodeAt(0) * 47) % 360;

  const drawFallback = () => {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, `hsl(${seedHue} 45% 22%)`);
    g.addColorStop(1, `hsl(${(seedHue + 60) % 360} 50% 12%)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgb(255 255 255 / 0.14)";
    ctx.beginPath();
    ctx.arc(W / 2, H / 2 - 20, 90, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgb(255 255 255 / 0.85)";
    ctx.font = "700 64px 'Bricolage Grotesque', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(peer.name[0] ?? "?", W / 2, H / 2 - 18);
  };

  const draw = () => {
    if (!running) return;
    t += 1 / 24;
    if (imgReady && !failed) {
      // subtle breathing zoom + drift, like a person lightly moving
      try {
        const scale = 1.07 + Math.sin(t * 0.35) * 0.022;
        const dx = Math.sin(t * 0.21) * 5;
        const dy = Math.cos(t * 0.17) * 4;
        const w = W * scale, h = H * scale;
        ctx.drawImage(img, (W - w) / 2 + dx, (H - h) / 2 + dy, w, h);
        // gentle light flicker
        ctx.fillStyle = `rgb(255 244 214 / ${0.03 + Math.sin(t * 0.9) * 0.015})`;
        ctx.fillRect(0, 0, W, H);
      } catch {
        failed = true; // CORS taint or draw failure → gradient scene
      }
    } else {
      drawFallback();
    }
    // vignette
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.85);
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, "rgba(0,0,0,0.32)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
    raf = requestAnimationFrame(draw);
  };
  draw();

  let stream: MediaStream;
  try {
    stream = canvas.captureStream(24);
  } catch {
    // extremely defensive: fall back to a plain captured canvas
    stream = new MediaStream();
  }
  return {
    stream,
    stop: () => {
      running = false;
      cancelAnimationFrame(raf);
      stream.getTracks().forEach((tr) => tr.stop());
    },
  };
}

export interface VoiceSim {
  stream: MediaStream;
  setMuted: (muted: boolean) => void;
  stop: () => void;
}

/** Synthesizes a low-volume murmur that follows a speech cadence. */
export function createVoiceSim(onSpeaking: (speaking: boolean) => void): VoiceSim {
  const AC: typeof AudioContext =
    window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AC();
  void ctx.resume().catch(() => {});

  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.6;

  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 800;
  band.Q.value = 1.4;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  const mute = ctx.createGain();
  mute.gain.value = 1;
  src.connect(band);
  band.connect(gain);
  gain.connect(mute);
  mute.connect(ctx.destination); // audible locally at low volume
  const dest = ctx.createMediaStreamDestination();
  gain.connect(dest);
  src.start();

  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const schedule = () => {
    if (stopped) return;
    const talk = Math.random() < 0.55;
    const dur = talk ? 500 + Math.random() * 1500 : 700 + Math.random() * 1800;
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(talk ? 0.11 : 0, now, 0.06);
    band.frequency.setTargetAtTime(450 + Math.random() * 900, now, 0.12);
    onSpeaking(talk);
    timer = setTimeout(schedule, dur);
  };
  schedule();

  return {
    stream: dest.stream,
    setMuted: (muted: boolean) => {
      mute.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.03);
    },
    stop: () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      onSpeaking(false);
      try { src.stop(); } catch { /* already stopped */ }
      void ctx.close().catch(() => {});
    },
  };
}

/* --------------------------- mic meter ----------------------------- */

export function createMicMeter(stream: MediaStream, onLevel: (v: number) => void): () => void {
  try {
    const AC: typeof AudioContext =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    void ctx.resume().catch(() => {});
    const srcNode = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    srcNode.connect(analyser);
    const buf = new Uint8Array(analyser.fftSize);
    const interval = setInterval(() => {
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / buf.length);
      onLevel(Math.min(1, rms * 3.2));
    }, 90);
    return () => {
      clearInterval(interval);
      void ctx.close().catch(() => {});
    };
  } catch {
    onLevel(0);
    return () => {};
  }
}

/* ------------------------- face presence --------------------------- */

export type FaceStatus = "ok" | "warn" | "restrict";

/**
 * Face-presence heuristic for the local camera.
 *
 * NOTE: real detection belongs on a moderation service (privacy-safe,
 * on-device ML in production). This client-side heuristic only detects
 * "no usable image" conditions — covered lens, lights off, empty frame —
 * by measuring luminance and variance. Thresholds come from the
 * configurable FacePolicyCfg (admin-adjustable), never hardcoded bans.
 */
export function createFaceMonitor(
  video: HTMLVideoElement,
  cfg: FacePolicyCfg,
  hooks: { onStatus: (s: FaceStatus, absentSec: number) => void }
): () => void {
  if (!cfg.enabled) return () => {};
  const canvas = document.createElement("canvas");
  canvas.width = 48;
  canvas.height = 36;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  let absentSec = 0;
  let reported: FaceStatus = "ok";

  const interval = setInterval(() => {
    if (video.readyState < 2 || video.videoWidth === 0) return;
    try {
      ctx.drawImage(video, 0, 0, 48, 36);
      const { data } = ctx.getImageData(0, 0, 48, 36);
      let sum = 0, sq = 0;
      const n = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        const l = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
        sum += l;
        sq += l * l;
      }
      const mean = sum / n;
      const variance = sq / n - mean * mean;
      const absent = mean < 26 || variance < 55;
      absentSec = absent ? absentSec + cfg.checkEverySec : 0;

      let status: FaceStatus = "ok";
      if (absentSec >= cfg.restrictAfterSec) status = "restrict";
      else if (absentSec >= cfg.warnAfterSec) status = "warn";
      if (status !== reported) {
        reported = status;
        hooks.onStatus(status, absentSec);
      }
    } catch {
      /* cross-origin or draw failure — never punish the user for our errors */
    }
  }, cfg.checkEverySec * 1000);

  return () => clearInterval(interval);
}
