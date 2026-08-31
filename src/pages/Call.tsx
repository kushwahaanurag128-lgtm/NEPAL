import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  AudioLines, Ban, CameraOff, Camera, ChevronLeft, Flag, Heart, Home, MessageCircle, Mic, MicOff,
  PhoneOff, RefreshCw, Signal, SkipForward, UserX, Video as VideoIcon, Volume2, VolumeX, WifiOff, X, Sparkles,
} from "lucide-react";
import { LEVEL_LABELS, REACTIONS, countryInfo, interestLabel, reactionEmoji } from "../lib/constants";
import type { Candidate, ConnectionState, MessageRec, Mode, RTEvent } from "../lib/types";
import { cx, fmtDuration } from "../lib/utils";
import { sim } from "../server/simulator";
import { track } from "../lib/analytics";
import {
  createFaceMonitor, createMicMeter, createPeerLink, createStrangerVideo, createVoiceSim,
  getLocalMedia, stopStream, MediaError, type FaceStatus, type PeerLink, type StrangerVideo, type VoiceSim,
} from "../lib/rtc";
import { useAuth, useToast } from "../state/store";
import { Avatar, Badge, Button, IconBtn, OnlineDot } from "../components/ui";
import ChatPanel from "../components/ChatPanel";
import {
  BlockModal, FeedbackView, MatchFoundCard, NoticeOverlay, ReactionsLayer, ReportModal,
  SearchingView, type ReactionPop,
} from "../components/CallBits";
import { Sheet } from "../components/ui";

type Phase = "searching" | "matchfound" | "connecting" | "live" | "feedback" | "notice";
type NoticeKind = "peer_left" | "banned" | "blocked" | "connection_failed" | "media" | "offline" | "quiet";

interface MatchInfo {
  sessionId: string;
  candidate: Candidate;
  score: number;
  level: number;
}

const devicePref = (k: string) => localStorage.getItem(k) ?? undefined;

export default function CallPage() {
  const { mode: rawMode } = useParams();
  const mode = (["video", "audio", "text"].includes(rawMode ?? "") ? rawMode : null) as Mode | null;
  const nav = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { push } = useToast();

  const [phase, setPhase] = useState<Phase>("searching");
  const [match, setMatch] = useState<MatchInfo | null>(null);
  const [levelLabel, setLevelLabel] = useState(LEVEL_LABELS[0]);
  const [online, setOnline] = useState(sim.onlineCount());
  const [elapsed, setElapsed] = useState(0);
  const [connState, setConnState] = useState<ConnectionState>("idle");
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [messages, setMessages] = useState<MessageRec[]>([]);
  const [typing, setTyping] = useState(false);
  const [reactions, setReactions] = useState<ReactionPop[]>([]);
  const [peerSpeaking, setPeerSpeaking] = useState(false);
  const [myLevel, setMyLevel] = useState(0);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [chatOpen, setChatOpen] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [notice, setNotice] = useState<{ kind: NoticeKind; message: string } | null>(null);
  const [autoIn, setAutoIn] = useState(0);
  const [faceStatus, setFaceStatus] = useState<FaceStatus>("ok");
  const [restrictLeft, setRestrictLeft] = useState(0);
  const [lastDuration, setLastDuration] = useState(0);

  // refs survive re-renders for the async pipeline
  const res = useRef<{
    local: MediaStream | null;
    peer: PeerLink | null;
    stranger: StrangerVideo | null;
    voice: VoiceSim | null;
    stopMeter: (() => void) | null;
    stopFace: (() => void) | null;
    timers: number[];
  }>({ local: null, peer: null, stranger: null, voice: null, stopMeter: null, stopFace: null, timers: [] });
  const phaseRef = useRef<Phase>("searching");
  const matchRef = useRef<MatchInfo | null>(null);
  const ignoreEnded = useRef<Set<string>>(new Set());
  const retriedIce = useRef(false);
  const connectStart = useRef(0);
  const callStart = useRef(0);
  const searchOptsRef = useRef<{ targetId?: string; lounge?: string }>(
    (location.state as { targetId?: string; lounge?: string } | null) ?? {}
  );
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const reactionSeq = useRef(1);

  const setPhaseSafe = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  }, []);

  /* ------------------------------ helpers -------------------------- */

  const cleanupMedia = useCallback(() => {
    const r = res.current;
    for (const t of r.timers) window.clearTimeout(t);
    r.timers = [];
    r.stopMeter?.(); r.stopMeter = null;
    r.stopFace?.(); r.stopFace = null;
    r.voice?.stop(); r.voice = null;
    r.stranger?.stop(); r.stranger = null;
    r.peer?.close(); r.peer = null;
    stopStream(r.local); r.local = null;
    setRemoteStream(null);
    setLocalStream(null);
    setPeerSpeaking(false);
    setMyLevel(0);
    setConnState("idle");
    setFaceStatus("ok");
  }, []);

  const startSearch = useCallback(() => {
    if (!user || !mode) return;
    setPhaseSafe("searching");
    setLevelLabel(LEVEL_LABELS[0]);
    setElapsed(0);
    setNotice(null);
    const opts = searchOptsRef.current;
    searchOptsRef.current = {}; // direct match / lounge consumed once
    sim.startSearch(user.id, mode, opts).catch((e) => {
      setNotice({ kind: "offline", message: e instanceof Error ? e.message : "Couldn't join the queue." });
      setPhaseSafe("notice");
    });
  }, [user, mode, setPhaseSafe]);

  const resetToSearch = useCallback(() => {
    setMatch(null);
    matchRef.current = null;
    setMessages([]);
    setTyping(false);
    setReactions([]);
    setCallSeconds(0);
    setMicOn(true);
    setCamOn(true);
    setSpeakerOn(true);
    setChatOpen(false);
    retriedIce.current = false;
    setRestrictLeft(0);
    cleanupMedia();
    startSearch();
  }, [cleanupMedia, startSearch]);

  const endLocal = useCallback(
    (reason: "next" | "end") => {
      const m = matchRef.current;
      if (m) {
        ignoreEnded.current.add(m.sessionId);
        sim.endSession(user?.id ?? "", m.sessionId, reason);
      }
      if (reason === "end") {
        setLastDuration(Math.round((Date.now() - callStart.current) / 1000));
      }
      cleanupMedia();
    },
    [user, cleanupMedia]
  );

  const handlePeerEnd = useCallback(
    (reason: string) => {
      cleanupMedia();
      setTyping(false);
      if (reason === "banned") {
        setNotice({ kind: "banned", message: "Your account received a sanction during this session. The conversation was terminated." });
        setPhaseSafe("notice");
      } else if (reason === "blocked") {
        setNotice({ kind: "blocked", message: "User blocked. They can't be matched with you again." });
        setPhaseSafe("notice");
      } else if (reason === "reported") {
        setLastDuration(Math.round((Date.now() - callStart.current) / 1000));
        setPhaseSafe("feedback");
      } else {
        setNotice({ kind: "peer_left", message: "They disconnected." });
        setPhaseSafe("notice");
      }
    },
    [cleanupMedia, setPhaseSafe]
  );

  const connectionFailed = useCallback(() => {
    const m = matchRef.current;
    if (m) {
      ignoreEnded.current.add(m.sessionId);
      sim.endSession(user?.id ?? "", m.sessionId, "connection_failed");
    }
    track("call_disconnected", { reason: "connection_failed" });
    cleanupMedia();
    setNotice({ kind: "connection_failed", message: "We couldn't establish the connection." });
    setAutoIn(3);
    setPhaseSafe("notice");
  }, [user, cleanupMedia, setPhaseSafe]);

  const goLive = useCallback(() => {
    setPhaseSafe("live");
    callStart.current = Date.now();
    setCallSeconds(0);
    track("call_connected", { mode: mode ?? "text" });
    const r = res.current;
    if (r.local && r.local.getAudioTracks().length > 0) {
      r.stopMeter = createMicMeter(r.local, setMyLevel);
    }
  }, [mode, setPhaseSafe]);

  /* ------------------------- media pipeline ------------------------ */

  const beginMedia = useCallback(
    async (m: MatchInfo) => {
      try {
        const settings = sim.getSettings();
        const local = await getLocalMedia(mode as "video" | "audio", {
          cameraId: devicePref("nt:device:cam"),
          micId: devicePref("nt:device:mic"),
        });
        res.current.local = local;
        setLocalStream(local);

        let remoteTracks: MediaStream;
        if (mode === "video") {
          const stranger = createStrangerVideo(m.candidate);
          res.current.stranger = stranger;
          remoteTracks = stranger.stream;
        } else {
          const voice = createVoiceSim(setPeerSpeaking);
          res.current.voice = voice;
          remoteTracks = voice.stream;
        }

        setPhaseSafe("connecting");
        setConnState("checking");
        connectStart.current = performance.now();
        retriedIce.current = false;

        const onState = (s: ConnectionState) => {
          setConnState(s);
          if (s === "connected" && phaseRef.current === "connecting") {
            const ms = Math.round(performance.now() - connectStart.current);
            sim.markConnected(m.sessionId, ms);
            goLive();
          } else if (s === "failed" && (phaseRef.current === "connecting" || phaseRef.current === "live")) {
            if (!retriedIce.current) {
              retriedIce.current = true;
              setConnState("reconnecting");
              res.current.peer?.restartIce();
              res.current.timers.push(window.setTimeout(() => {
                if (phaseRef.current === "connecting") connectionFailed();
              }, 5000));
            } else if (phaseRef.current === "connecting") {
              connectionFailed();
            }
          }
        };

        const peer = await createPeerLink(local, remoteTracks, onState);
        res.current.peer = peer;
        setRemoteStream(peer.remoteStream);

        res.current.timers.push(
          window.setTimeout(() => {
            if (phaseRef.current === "connecting") {
              if (!retriedIce.current) {
                retriedIce.current = true;
                setConnState("reconnecting");
                peer.restartIce();
                res.current.timers.push(window.setTimeout(() => {
                  if (phaseRef.current === "connecting") connectionFailed();
                }, 4500));
              } else {
                connectionFailed();
              }
            }
          }, settings.connectTimeoutSec * 1000)
        );
      } catch (err) {
        if (err instanceof MediaError) {
          cleanupMedia();
          setNotice({ kind: "media", message: err.message });
          setPhaseSafe("notice");
        } else {
          connectionFailed();
        }
      }
    },
    [mode, cleanupMedia, connectionFailed, goLive, setPhaseSafe]
  );

  const handleMatch = useCallback(
    (e: Extract<RTEvent, { type: "MATCH_FOUND" }>) => {
      const m: MatchInfo = { sessionId: e.sessionId, candidate: e.candidate, score: e.score, level: e.level };
      setMatch(m);
      matchRef.current = m;
      setMessages(sim.getMessages(e.sessionId));
      track("match_found", { score: e.score, level: e.level, mode: mode ?? "" });
      setPhaseSafe("matchfound");
      if (mode === "text") {
        res.current.timers.push(window.setTimeout(() => {
          if (phaseRef.current !== "matchfound") return;
          sim.markConnected(e.sessionId, 700);
          goLive();
        }, 1500));
      } else {
        res.current.timers.push(window.setTimeout(() => {
          if (phaseRef.current !== "matchfound") return;
          void beginMedia(m);
        }, 1700));
      }
    },
    [mode, beginMedia, goLive, setPhaseSafe]
  );

  /* --------------------------- event bus --------------------------- */

  const handlerRef = useRef<(e: RTEvent) => void>(() => {});
  handlerRef.current = (e: RTEvent) => {
    switch (e.type) {
      case "SEARCH_LEVEL":
        setLevelLabel(e.label);
        break;
      case "SEARCH_INFO":
        setOnline(e.online);
        break;
      case "MATCH_FOUND":
        handleMatch(e);
        break;
      case "MESSAGE_RECEIVED":
        setMessages((ms) => (ms.some((x) => x.id === e.message.id) ? ms : [...ms, e.message]));
        break;
      case "MESSAGE_DELIVERED":
      case "MESSAGE_READ":
        setMessages((ms) =>
          ms.map((m) =>
            m.id === e.messageId ? { ...m, status: e.type === "MESSAGE_READ" ? "read" : "delivered" } : m
          )
        );
        break;
      case "TYPING_STARTED":
        setTyping(true);
        break;
      case "TYPING_STOPPED":
        setTyping(false);
        break;
      case "REACTION_RECEIVED":
        pushReaction(reactionEmoji(e.reaction));
        break;
      case "SESSION_ENDED":
      case "PEER_LEFT": {
        const sid = e.type === "SESSION_ENDED" ? e.sessionId : matchRef.current?.sessionId;
        if (sid && ignoreEnded.current.has(sid)) return;
        if (matchRef.current && phaseRef.current !== "feedback" && phaseRef.current !== "notice") {
          handlePeerEnd(e.reason);
        }
        break;
      }
    }
  };

  const pushReaction = (emoji: string) => {
    const id = reactionSeq.current++;
    setReactions((r) => [...r, { id, emoji }]);
    window.setTimeout(() => setReactions((r) => r.filter((x) => x.id !== id)), 2400);
  };

  /* ------------------------------ timers --------------------------- */

  useEffect(() => {
    const unsub = sim.subscribe((e) => handlerRef.current(e));
    startSearch();
    return () => {
      unsub();
      sim.cancelSearch(user?.id ?? "");
      const m = matchRef.current;
      if (m && sim.getSession(m.sessionId)?.status === "active") {
        sim.endSession(user?.id ?? "", m.sessionId, "end");
      }
      cleanupMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase !== "searching") return;
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => {
    if (phase !== "live") return;
    const t = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  // attach remote stream
  useEffect(() => {
    const v = remoteVideoRef.current;
    if (v && remoteStream) {
      v.srcObject = remoteStream;
      v.play().catch(() => {});
    }
  }, [remoteStream, phase]);

  // attach local preview
  useEffect(() => {
    const v = localVideoRef.current;
    if (v && localStream) {
      v.srcObject = localStream;
      v.play().catch(() => {});
    }
  }, [localStream, phase, camOn]);

  // mic / camera toggles
  useEffect(() => {
    localStream?.getAudioTracks().forEach((t) => (t.enabled = micOn));
  }, [micOn, localStream]);
  useEffect(() => {
    localStream?.getVideoTracks().forEach((t) => (t.enabled = camOn));
  }, [camOn, localStream]);

  // speaker mute for audio mode (voice sim); video mode uses <video muted>
  useEffect(() => {
    res.current.voice?.setMuted(!speakerOn);
  }, [speakerOn, phase]);

  // quiet-queue safety net — never leave a user searching forever
  useEffect(() => {
    if (phase === "searching" && elapsed >= 50) {
      sim.cancelSearch(user?.id ?? "");
      setNotice({
        kind: "quiet",
        message: "The queue is quiet for your exact preferences right now. Retry, or relax a preference in Settings.",
      });
      setPhaseSafe("notice");
    }
  }, [phase, elapsed, user, setPhaseSafe]);

  // face-presence monitor (video mode, live, camera on)
  useEffect(() => {
    if (mode !== "video" || phase !== "live" || !camOn) return;
    const v = localVideoRef.current;
    if (!v) return;
    const cfg = sim.getSettings().facePolicy;
    const stop = createFaceMonitor(v, cfg, {
      onStatus: (s) => {
        setFaceStatus(s);
        if (s === "restrict") {
          setRestrictLeft(cfg.restrictForSec);
          const iv = window.setInterval(() => {
            setRestrictLeft((x) => {
              if (x <= 1) {
                window.clearInterval(iv);
                setFaceStatus("ok");
                return 0;
              }
              return x - 1;
            });
          }, 1000);
        }
      },
    });
    return stop;
  }, [mode, phase, camOn]);

  // connection-failed auto re-search
  useEffect(() => {
    if (notice?.kind !== "connection_failed" || autoIn <= 0) return;
    const t = window.setTimeout(() => {
      if (autoIn <= 1) resetToSearch();
      else setAutoIn((x) => x - 1);
    }, 1000);
    return () => window.clearTimeout(t);
  }, [notice, autoIn, resetToSearch]);

  // offline during search
  useEffect(() => {
    const off = () => {
      if (phaseRef.current === "searching") {
        sim.cancelSearch(user?.id ?? "");
        setNotice({ kind: "offline", message: "You're offline. Matching is paused until your connection returns." });
        setPhaseSafe("notice");
      }
    };
    const on = () => {
      if (phaseRef.current === "notice" && notice?.kind === "offline") resetToSearch();
    };
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    return () => {
      window.removeEventListener("offline", off);
      window.removeEventListener("online", on);
    };
  }, [user, notice, resetToSearch, setPhaseSafe]);

  /* ------------------------------ actions -------------------------- */

  const onNext = () => {
    track("next_pressed", {});
    endLocal("next");
    resetToSearch();
  };

  const onEnd = () => {
    endLocal("end");
    setPhaseSafe("feedback");
  };

  const goHome = () => {
    if (matchRef.current && sim.getSession(matchRef.current.sessionId)?.status === "active") {
      ignoreEnded.current.add(matchRef.current.sessionId);
      sim.endSession(user?.id ?? "", matchRef.current.sessionId, "end");
    }
    cleanupMedia();
    nav("/home");
  };

  const submitReport = (category: string, note: string, endSession: boolean) => {
    const m = matchRef.current;
    if (!m || !user) return;
    void sim.report({
      reporterId: user.id, targetId: m.candidate.id, sessionId: m.sessionId,
      category, note, endSession,
    });
    track("report_created", { category, end: endSession });
    setReportOpen(false);
    push("success", "Report received", "Our moderation team will review it. Thank you for keeping NepoTalk safe.");
    if (endSession) {
      ignoreEnded.current.add(m.sessionId);
      setLastDuration(Math.round((Date.now() - callStart.current) / 1000));
      cleanupMedia();
      setPhaseSafe("feedback");
    }
  };

  const confirmBlock = async () => {
    const m = matchRef.current;
    setBlockOpen(false);
    if (!m || !user) return;
    ignoreEnded.current.add(m.sessionId);
    await sim.blockUser(user.id, m.candidate.id);
    track("block_created", {});
    handlePeerEnd("blocked");
  };

  const sendReaction = (id: string) => {
    const m = matchRef.current;
    if (!m || !user) return;
    pushReaction(reactionEmoji(id));
    void sim.sendReaction(user.id, m.sessionId, id);
  };

  /* ------------------------------- guards -------------------------- */

  if (!mode) return <Navigate to="/home" replace />;
  if (!user) return <Navigate to="/auth" replace />;

  const cInfo = match ? countryInfo(match.candidate.country) : null;
  const shared = match
    ? [
        ...user.interests.filter((i) => match.candidate.interests.includes(i)),
        ...user.personality.filter((p) => match.candidate.personality.includes(p)),
      ]
    : [];

  const prefsChips = (() => {
    const p = sim.getPrefs(user.id);
    const chips: string[] = [];
    const c = countryInfo(user.country);
    chips.push(`${c.flag} ${c.label}`);
    chips.push(`${p.ageMin}–${p.ageMax}`);
    for (const i of p.interests.slice(0, 3)) chips.push(interestLabel(i));
    return chips;
  })();

  const connBadge =
    connState === "connected" ? (
      <Badge tone="ok"><Signal size={11} /> Connected</Badge>
    ) : connState === "reconnecting" ? (
      <Badge tone="warn"><RefreshCw size={11} className="a-spin" /> Reconnecting</Badge>
    ) : null;

  /* ------------------------------- render -------------------------- */

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-page">
      {/* top bar */}
      <div className={cx("flex items-center justify-between border-b border-line px-3 py-2.5 sm:px-5", (phase === "live" && mode !== "text") && "bg-panel/80 backdrop-blur")}>
        <div className="flex items-center gap-2.5">
          <button onClick={goHome} aria-label="Back to home" className="rounded-lg p-1.5 text-sub transition-colors hover:bg-card hover:text-ink">
            <ChevronLeft size={20} />
          </button>
          <span className="flex items-center gap-1.5 font-display text-[15px] font-bold">
            {mode === "video" ? <VideoIcon size={16} className="text-brand" /> : mode === "audio" ? <AudioLines size={16} className="text-pulse" /> : <MessageCircle size={16} className="text-bloom" />}
            {mode === "video" ? "Video" : mode === "audio" ? "Audio" : "Text"}
          </span>
          {phase === "live" && <Badge tone="brand" className="tabular-nums">{fmtDuration(callSeconds)}</Badge>}
          {connBadge}
        </div>
        <div className="flex items-center gap-2">
          {match && phase === "live" && (
            <Badge tone="bloom" className="hidden sm:inline-flex"><Sparkles size={11} /> {match.score}% match</Badge>
          )}
          {phase === "live" && mode !== "text" && (
            <IconBtn label={chatOpen ? "Close chat" : "Open chat"} tone="brand" onClick={() => setChatOpen((o) => !o)} active={chatOpen}>
              <MessageCircle size={18} />
            </IconBtn>
          )}
        </div>
      </div>

      {/* body */}
      <div className="relative flex min-h-0 flex-1">
        {phase === "searching" && (
          <div className="flex-1 overflow-y-auto">
            <SearchingView
              mode={mode}
              chips={prefsChips}
              levelLabel={levelLabel}
              online={online}
              elapsed={elapsed}
              onCancel={goHome}
            />
          </div>
        )}

        {phase === "matchfound" && match && (
          <div className="flex-1 overflow-y-auto">
            <MatchFoundCard candidate={match.candidate} score={match.score} shared={shared} />
          </div>
        )}

        {phase === "connecting" && match && (
          <div className="flex-1 overflow-y-auto">
            <div className="flex min-h-full flex-col items-center justify-center px-6 text-center">
              <Avatar src={match.candidate.avatar} name={match.candidate.name} size={88} ring />
              <h2 className="mt-5 font-display text-xl font-bold">{match.candidate.name}</h2>
              <div className="mt-3 flex items-center gap-2 text-sm font-semibold text-sub">
                <RefreshCw size={15} className="a-spin text-brand" />
                {connState === "reconnecting" ? "Trying connection…" : "Establishing secure connection…"}
              </div>
              <p className="mt-2 max-w-xs text-[12.5px] text-sub/80">
                WebRTC handshake in progress — ICE, DTLS and media tracks.
              </p>
              <Button variant="ghost" className="mt-6" onClick={onNext}>
                <SkipForward size={15} /> Skip
              </Button>
            </div>
          </div>
        )}

        {/* ------------------------- LIVE ------------------------- */}
        {phase === "live" && match && (
          <>
            {mode === "video" && (
              <div className="relative min-w-0 flex-1 bg-black">
                <video ref={remoteVideoRef} autoPlay playsInline className="absolute inset-0 h-full w-full object-cover" muted={!speakerOn} />
                {/* face policy overlays */}
                {faceStatus === "warn" && camOn && (
                  <div className="a-fadeup absolute inset-x-3 top-3 z-20 mx-auto max-w-md rounded-xl border border-warn/40 bg-black/70 px-4 py-2.5 text-center text-[12.5px] font-semibold text-warn backdrop-blur">
                    We can't see your face clearly — check your lighting or camera angle.
                  </div>
                )}
                {restrictLeft > 0 && (
                  <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/85 px-6">
                    <div className="max-w-sm text-center">
                      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-warn/15 text-warn"><CameraOff size={26} /></span>
                      <h3 className="mt-4 font-display text-xl font-bold text-white">Video paused · {restrictLeft}s</h3>
                      <p className="mt-2 text-[13.5px] leading-relaxed text-white/70">
                        Face-presence policy: your camera appeared empty for too long. Keep your face visible to continue video chat.
                      </p>
                    </div>
                  </div>
                )}
                {/* self PiP */}
                <div className="absolute bottom-24 right-3 z-20 w-[110px] overflow-hidden rounded-xl border border-white/20 shadow-lift sm:bottom-28 sm:w-[150px]">
                  {camOn ? (
                    <video ref={localVideoRef} autoPlay playsInline muted className="aspect-[4/3] w-full -scale-x-100 object-cover" />
                  ) : (
                    <div className="flex aspect-[4/3] w-full items-center justify-center bg-card">
                      <CameraOff size={20} className="text-sub" />
                    </div>
                  )}
                  <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[9.5px] font-bold text-white">You{micOn ? "" : " · muted"}</span>
                </div>
                <ReactionsLayer feed={reactions} />
                <ControlBar
                  mode={mode}
                  micOn={micOn} camOn={camOn} speakerOn={speakerOn}
                  onMic={() => setMicOn((v) => !v)}
                  onCam={() => setCamOn((v) => !v)}
                  onSpeaker={() => setSpeakerOn((v) => !v)}
                  onChat={() => setChatOpen((o) => !o)}
                  onReport={() => setReportOpen(true)}
                  onBlock={() => setBlockOpen(true)}
                  onReaction={sendReaction}
                  onNext={onNext}
                  onEnd={onEnd}
                />
              </div>
            )}

            {mode === "audio" && (
              <div className="relative flex min-w-0 flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-8">
                <div className="text-center">
                  <div className={cx("relative mx-auto w-fit rounded-full", peerSpeaking && "a-ring")}>
                    <Avatar src={match.candidate.avatar} name={match.candidate.name} size={132} ring />
                  </div>
                  <h2 className="mt-5 font-display text-[26px] font-extrabold">
                    {match.candidate.name}, {match.candidate.age}
                  </h2>
                  <p className="mt-1 text-sm text-sub">
                    <span aria-hidden>{cInfo?.flag}</span> {cInfo?.label} · {peerSpeaking ? "speaking…" : "on the line"}
                  </p>
                  <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                    {shared.slice(0, 4).map((s) => <Badge key={s} tone="brand">{interestLabel(s)}</Badge>)}
                  </div>
                  <div className="mt-7 flex h-14 items-end justify-center gap-[3px]">
                    {Array.from({ length: 28 }).map((_, i) => (
                      <span
                        key={i}
                        className={cx("w-1 rounded-full transition-all", peerSpeaking ? "a-wave bg-brand" : "bg-line")}
                        style={{ height: peerSpeaking ? `${10 + ((i * 29) % 38)}px` : "6px", animationDelay: `${(i % 9) * 0.08}s` }}
                      />
                    ))}
                  </div>
                  <p className="mt-3 text-[12px] font-semibold text-sub">
                    Your mic {micOn ? (myLevel > 0.08 ? "· live" : "· quiet") : "· muted"}
                  </p>
                </div>
                <ReactionsLayer feed={reactions} />
                <ControlBar
                  mode={mode}
                  micOn={micOn} camOn={camOn} speakerOn={speakerOn}
                  onMic={() => setMicOn((v) => !v)}
                  onSpeaker={() => setSpeakerOn((v) => !v)}
                  onChat={() => setChatOpen((o) => !o)}
                  onReport={() => setReportOpen(true)}
                  onBlock={() => setBlockOpen(true)}
                  onReaction={sendReaction}
                  onNext={onNext}
                  onEnd={onEnd}
                />
              </div>
            )}

            {mode === "text" && (
              <div className="flex min-h-0 min-w-0 flex-1">
                <aside className="hidden w-[300px] shrink-0 flex-col border-r border-line bg-panel p-5 md:flex">
                  <div className="text-center">
                    <Avatar src={match.candidate.avatar} name={match.candidate.name} size={88} ring />
                    <h2 className="mt-3 font-display text-xl font-extrabold">{match.candidate.name}, {match.candidate.age}</h2>
                    <p className="mt-0.5 text-[13px] text-sub"><span aria-hidden>{cInfo?.flag}</span> {cInfo?.label}</p>
                    <Badge tone="bloom" className="mt-2"><Sparkles size={11} /> {match.score}% compatible</Badge>
                  </div>
                  {match.candidate.bio && <p className="mt-4 text-center text-[13px] leading-relaxed text-sub">{match.candidate.bio}</p>}
                  <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                    {match.candidate.interests.slice(0, 5).map((i) => <Badge key={i} tone="brand">{interestLabel(i)}</Badge>)}
                  </div>
                  <div className="mt-auto flex gap-2 pt-6">
                    <Button variant="outline" size="sm" full onClick={() => setReportOpen(true)}><Flag size={13} /> Report</Button>
                    <Button variant="dangerSoft" size="sm" full onClick={() => setBlockOpen(true)}><UserX size={13} /> Block</Button>
                  </div>
                  <Button variant="danger" size="sm" full className="mt-2" onClick={onEnd}><PhoneOff size={13} /> End chat</Button>
                </aside>
                <div className="flex min-w-0 flex-1 flex-col">
                  {/* mobile peer strip */}
                  <div className="flex items-center gap-3 border-b border-line bg-panel px-4 py-2.5 md:hidden">
                    <Avatar src={match.candidate.avatar} name={match.candidate.name} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-bold">{match.candidate.name}, {match.candidate.age}</p>
                      <p className="flex items-center gap-1.5 text-[11.5px] text-sub"><OnlineDot /> {cInfo?.label} · {match.score}% match</p>
                    </div>
                    <IconBtn label="Report" onClick={() => setReportOpen(true)} className="h-9 w-9"><Flag size={15} /></IconBtn>
                    <IconBtn label="Block" tone="danger" onClick={() => setBlockOpen(true)} className="h-9 w-9"><UserX size={15} /></IconBtn>
                    <IconBtn label="End chat" tone="danger" onClick={onEnd} className="h-9 w-9"><PhoneOff size={15} /></IconBtn>
                  </div>
                  <div className="min-h-0 flex-1">
                    <ChatPanel
                      meId={user.id}
                      peerName={match.candidate.name}
                      peerAvatar={match.candidate.avatar}
                      messages={messages}
                      typing={typing}
                      onSend={(t) => sim.sendMessage(user.id, match.sessionId, t).then((m) => setMessages((ms) => [...ms, m]))}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* chat side panel / sheet for video & audio */}
            {mode !== "text" && (
              <>
                <aside className={cx("hidden w-[320px] shrink-0 border-l border-line bg-panel lg:block", !chatOpen && "lg:hidden")}>
                  <ChatPanel
                    meId={user.id}
                    peerName={match.candidate.name}
                    peerAvatar={match.candidate.avatar}
                    messages={messages}
                    typing={typing}
                    onSend={(t) => sim.sendMessage(user.id, match.sessionId, t).then((m) => setMessages((ms) => [...ms, m]))}
                  />
                </aside>
                <Sheet open={chatOpen} onClose={() => setChatOpen(false)} title={`Chat with ${match.candidate.name}`}>
                  <div className="h-[56vh]">
                    <ChatPanel
                      meId={user.id}
                      peerName={match.candidate.name}
                      peerAvatar={match.candidate.avatar}
                      messages={messages}
                      typing={typing}
                      onSend={(t) => sim.sendMessage(user.id, match.sessionId, t).then((m) => setMessages((ms) => [...ms, m]))}
                    />
                  </div>
                </Sheet>
              </>
            )}
          </>
        )}

        {/* ------------------------- FEEDBACK ------------------------- */}
        {phase === "feedback" && match && (
          <div className="flex-1 overflow-y-auto">
            <FeedbackView
              peerName={match.candidate.name}
              peerAvatar={match.candidate.avatar}
              durationSec={lastDuration}
              onSubmit={(rating) => {
                void sim.feedback(user.id, match.sessionId, rating);
                track("feedback", { rating });
              }}
              onSkip={resetToSearch}
            />
          </div>
        )}

        {/* ------------------------- NOTICES ------------------------- */}
        {phase === "notice" && notice && (
          <div className="flex-1 overflow-y-auto">
            {notice.kind === "peer_left" && (
              <NoticeOverlay
                icon={<WifiOff size={26} />}
                title="They disconnected"
                desc={notice.message + " Ready when you are."}
                actions={
                  <>
                    <Button onClick={resetToSearch}><SkipForward size={15} /> Find another</Button>
                    <Button variant="outline" onClick={goHome}><Home size={15} /> Go home</Button>
                  </>
                }
              />
            )}
            {notice.kind === "connection_failed" && (
              <NoticeOverlay
                icon={<Signal size={26} />}
                title="Connection failed"
                desc={`${notice.message} Finding another person automatically in ${autoIn}s…`}
                actions={
                  <>
                    <Button onClick={resetToSearch}><RefreshCw size={15} /> Find another now</Button>
                    <Button variant="outline" onClick={goHome}><Home size={15} /> Go home</Button>
                  </>
                }
              />
            )}
            {notice.kind === "media" && (
              <NoticeOverlay
                icon={mode === "video" ? <CameraOff size={26} /> : <MicOff size={26} />}
                title={mode === "video" ? "Camera unavailable" : "Microphone unavailable"}
                desc={notice.message}
                actions={
                  <>
                    {mode === "video" && (
                      <Button onClick={() => nav("/call/audio", { replace: true })}>
                        <AudioLines size={15} /> Continue with audio
                      </Button>
                    )}
                    <Button variant={mode === "video" ? "outline" : "primary"} onClick={resetToSearch}>
                      <RefreshCw size={15} /> Try again
                    </Button>
                    <Button variant="outline" onClick={goHome}><Home size={15} /> Go home</Button>
                  </>
                }
              />
            )}
            {notice.kind === "banned" && (
              <NoticeOverlay
                icon={<Ban size={26} />}
                title="Account sanctioned"
                desc={notice.message}
                actions={<Button variant="outline" onClick={() => nav("/home")}>Go home</Button>}
              />
            )}
            {notice.kind === "blocked" && (
              <NoticeOverlay
                icon={<UserX size={26} />}
                title="User blocked"
                desc={notice.message}
                actions={
                  <>
                    <Button onClick={resetToSearch}><SkipForward size={15} /> Find another</Button>
                    <Button variant="outline" onClick={goHome}><Home size={15} /> Go home</Button>
                  </>
                }
              />
            )}
            {notice.kind === "offline" && (
              <NoticeOverlay
                icon={<WifiOff size={26} />}
                title="You're offline"
                desc={notice.message}
                actions={
                  <>
                    <Button onClick={resetToSearch}><RefreshCw size={15} /> Retry</Button>
                    <Button variant="outline" onClick={goHome}><Home size={15} /> Go home</Button>
                  </>
                }
              />
            )}
            {notice.kind === "quiet" && (
              <NoticeOverlay
                icon={<Sparkles size={26} />}
                title="Queue is quiet"
                desc={notice.message}
                actions={
                  <>
                    <Button onClick={resetToSearch}><RefreshCw size={15} /> Search again</Button>
                    <Button variant="outline" onClick={goHome}><Home size={15} /> Go home</Button>
                  </>
                }
              />
            )}
          </div>
        )}
      </div>

      {/* modals */}
      {match && (
        <>
          <ReportModal open={reportOpen} targetName={match.candidate.name} onClose={() => setReportOpen(false)} onSubmit={submitReport} />
          <BlockModal open={blockOpen} targetName={match.candidate.name} onClose={() => setBlockOpen(false)} onConfirm={() => void confirmBlock()} />
        </>
      )}
    </div>
  );
}

/* ---------------------------- control bar -------------------------- */

function ControlBar({
  mode, micOn, camOn, speakerOn,
  onMic, onCam, onSpeaker, onChat, onReport, onBlock, onReaction, onNext, onEnd,
}: {
  mode: Mode;
  micOn: boolean;
  camOn: boolean;
  speakerOn: boolean;
  onMic: () => void;
  onCam?: () => void;
  onSpeaker: () => void;
  onChat: () => void;
  onReport: () => void;
  onBlock: () => void;
  onReaction: (id: string) => void;
  onNext: () => void;
  onEnd: () => void;
}) {
  const [reactOpen, setReactOpen] = useState(false);
  const dark = mode !== "text";
  return (
    <div className={cx("absolute inset-x-0 bottom-0 z-30 pb-[max(env(safe-area-inset-bottom),14px)] pt-2", dark && "bg-gradient-to-t from-black/70 to-transparent")}>
      {/* reactions row */}
      {reactOpen && (
        <div className="a-fadeup mx-auto mb-2.5 flex w-fit gap-1 rounded-full border border-line bg-panel/95 px-2.5 py-1.5 shadow-lift backdrop-blur">
          {REACTIONS.map((r) => (
            <button
              key={r.id}
              onClick={() => { onReaction(r.id); setReactOpen(false); }}
              aria-label={r.label}
              title={r.label}
              className="rounded-full px-1.5 py-1 text-[20px] transition-transform hover:scale-125 active:scale-90"
            >
              {r.emoji}
            </button>
          ))}
        </div>
      )}
      <div className="mx-auto flex w-fit items-center gap-1.5 rounded-2xl border border-line bg-panel/95 px-2 py-2 shadow-lift backdrop-blur sm:gap-2">
        <IconBtn label={micOn ? "Mute microphone" : "Unmute microphone"} tone={micOn ? "default" : "danger"} onClick={onMic} className={dark ? "border-white/15 bg-black/40 text-white hover:bg-black/60" : ""}>
          {micOn ? <Mic size={18} /> : <MicOff size={18} />}
        </IconBtn>
        {mode === "video" && onCam && (
          <IconBtn label={camOn ? "Turn camera off" : "Turn camera on"} tone={camOn ? "default" : "danger"} onClick={onCam} className={dark ? "border-white/15 bg-black/40 text-white hover:bg-black/60" : ""}>
            {camOn ? <Camera size={18} /> : <CameraOff size={18} />}
          </IconBtn>
        )}
        <IconBtn label={speakerOn ? "Mute speaker" : "Unmute speaker"} tone={speakerOn ? "default" : "danger"} onClick={onSpeaker} className={dark ? "border-white/15 bg-black/40 text-white hover:bg-black/60" : ""}>
          {speakerOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </IconBtn>
        <IconBtn label="Send a reaction" tone="brand" onClick={() => setReactOpen((o) => !o)} className={dark ? "border-white/15 bg-black/40 text-white hover:bg-black/60" : ""}>
          <Heart size={18} />
        </IconBtn>
        <IconBtn label="Open chat" onClick={onChat} className={dark ? "border-white/15 bg-black/40 text-white hover:bg-black/60" : ""}>
          <MessageCircle size={18} />
        </IconBtn>
        <IconBtn label="Report user" onClick={onReport} className={dark ? "border-white/15 bg-black/40 text-white hover:bg-black/60" : ""}>
          <Flag size={17} />
        </IconBtn>
        <IconBtn label="Block user" tone="danger" onClick={onBlock}>
          <UserX size={17} />
        </IconBtn>
        <span className="mx-0.5 h-7 w-px bg-line" aria-hidden />
        <button
          onClick={onNext}
          className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-bloom px-4 text-[13.5px] font-extrabold text-white shadow-[0_2px_14px_rgb(244_114_182/0.4)] transition-all hover:brightness-110 active:scale-95"
        >
          <SkipForward size={16} /> Next
        </button>
        <IconBtn label="End conversation" tone="danger" onClick={onEnd}>
          <PhoneOff size={18} />
        </IconBtn>
      </div>
    </div>
  );
}
