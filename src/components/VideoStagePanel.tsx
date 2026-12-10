import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  RefreshCw,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { RoomMember, VideoSignal } from '../types/nook';
import { Avatar } from './Avatar';

interface VideoStagePanelProps {
  roomId: string;
  currentUid: string;
  currentName: string;
  currentThemeIndex: number;
  currentPhoto?: string;
  stageMembers: RoomMember[];
  blockedUids: Set<string>;
  initialVideoEnabled?: boolean;
  expandedVideo: boolean;
  onToggleExpandVideo: () => void;
  onLeaveStage: () => void;
}

const ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
  ],
  iceCandidatePoolSize: 6,
  bundlePolicy: 'max-bundle',
  rtcpMuxPolicy: 'require',
};

type PeerConnStatus = 'connecting' | 'connected' | 'reconnecting' | 'failed';

const RemoteVideoTile: React.FC<{
  member: RoomMember;
  stream?: MediaStream;
  connStatus?: PeerConnStatus;
  speakerMuted: boolean;
  compact?: boolean;
  onManualReconnect: (remoteUid: string) => void;
}> = ({ member, stream, connStatus = 'connecting', speakerMuted, compact = false, onManualReconnect }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const hasVideoTrack = Boolean(
    stream && stream.getVideoTracks().some((t) => t.readyState === 'live')
  );

  // Bind video stream only when the MediaStream reference actually changes (prevents decoder stutter/freeze)
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !stream || !hasVideoTrack) return;
    if (videoEl.srcObject !== stream) {
      videoEl.srcObject = stream;
    }
    videoEl.muted = true; // Route audio exclusively via <audio> so toggling video/layout never drops sound
    void videoEl.play().catch(() => {});
  }, [stream, hasVideoTrack]);

  // Bind audio stream independently so voice stays 100% uninterrupted regardless of video track state
  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl || !stream) return;
    if (audioEl.srcObject !== stream) {
      audioEl.srcObject = stream;
    }
    audioEl.muted = speakerMuted;
    void audioEl.play().catch(() => {});
  }, [stream]);

  // Update speaker mute without resetting srcObject
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = speakerMuted;
    }
  }, [speakerMuted]);

  return (
    <div
      className={`relative rounded-2xl overflow-hidden bg-neutral-900 border border-[var(--nook-border)] flex items-center justify-center ${
        compact
          ? 'w-40 sm:w-48 h-24 sm:h-28 shrink-0'
          : 'aspect-video w-full min-h-[160px] lg:min-h-[200px]'
      }`}
    >
      {stream ? (
        <audio ref={audioRef} autoPlay playsInline muted={speakerMuted} className="hidden" />
      ) : null}

      {stream && hasVideoTrack ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="flex flex-col items-center gap-1.5 text-white/85 px-2 text-center">
          <Avatar
            name={member.guestName}
            themeIndex={member.themeIndex}
            photoDataUrl={member.photoDataUrl}
            size={compact ? 'sm' : 'lg'}
          />
          {!compact ? (
            <span className="text-xs font-medium inline-flex items-center gap-1 text-white/75">
              {stream ? (
                <>
                  <Phone className="w-3 h-3 text-emerald-400" />
                  Voice only
                </>
              ) : connStatus === 'reconnecting' ? (
                'Reconnecting…'
              ) : connStatus === 'failed' ? (
                'Connection lost'
              ) : (
                'Connecting…'
              )}
            </span>
          ) : null}
        </div>
      )}

      {connStatus === 'reconnecting' || connStatus === 'failed' ? (
        <div className="absolute top-2 right-2 flex items-center gap-1">
          <button
            type="button"
            onClick={() => onManualReconnect(member.uid)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/90 text-neutral-950 text-[10px] font-bold cursor-pointer hover:bg-amber-400"
            title="Reconnect peer video/audio"
          >
            <RefreshCw className={`w-2.5 h-2.5 ${connStatus === 'reconnecting' ? 'animate-spin' : ''}`} />
            <span>{connStatus === 'reconnecting' ? 'Reconnecting' : 'Retry'}</span>
          </button>
        </div>
      ) : null}

      <div className="absolute bottom-2 left-2 px-2.5 py-0.5 rounded-full bg-black/65 text-white text-[11px] font-medium max-w-[85%] truncate">
        {member.guestName}
      </div>
    </div>
  );
};

async function applyGroupVideoBitrateCap(pc: RTCPeerConnection, maxBitrateBps = 500_000): Promise<void> {
  try {
    const senders = pc.getSenders();
    for (const sender of senders) {
      if (sender.track?.kind !== 'video') continue;
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      params.encodings[0].maxBitrate = maxBitrateBps;
      params.encodings[0].maxFramerate = 24;
      await sender.setParameters(params).catch(() => {});
    }
  } catch {
    // Ignore on browsers that don't support setParameters
  }
}

export const VideoStagePanel: React.FC<VideoStagePanelProps> = ({
  roomId,
  currentUid,
  currentName,
  currentThemeIndex,
  currentPhoto,
  stageMembers,
  blockedUids,
  initialVideoEnabled = true,
  expandedVideo,
  onToggleExpandVideo,
  onLeaveStage,
}) => {
  const localMobileVideoRef = useRef<HTMLVideoElement | null>(null);
  const localDesktopVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const reconnectTimersRef = useRef<Map<string, number>>(new Map());
  const handledSignalsRef = useRef<Set<string>>(new Set());
  const sessionStartedMsRef = useRef<number>(Date.now());
  const makingOfferRef = useRef<Set<string>>(new Set());

  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [peerStatuses, setPeerStatuses] = useState<Record<string, PeerConnStatus>>({});
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [camOff, setCamOff] = useState(!initialVideoEnabled);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [streamReady, setStreamReady] = useState(false);
  const [mobileCompact, setMobileCompact] = useState(true);

  const visiblePeers = stageMembers.filter(
    (m) => m.uid !== currentUid && m.isOnline && m.inVideoStage && !blockedUids.has(m.uid)
  );
  const visiblePeerIdsKey = visiblePeers.map((p) => p.uid).sort().join(',');
  const totalParticipants = 1 + visiblePeers.length;

  // Keep mobile screen awake while in a live group call so OS sleep doesn't drop WebRTC sockets
  useEffect(() => {
    let wakeLock: { release: () => Promise<void> } | null = null;
    const navWithWake = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    const acquireLock = async () => {
      try {
        if (document.visibilityState === 'visible' && navWithWake.wakeLock) {
          wakeLock = await navWithWake.wakeLock.request('screen');
        }
      } catch {
        // Ignore unsupported or denied wake lock
      }
    };
    void acquireLock();
    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        void acquireLock();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      void wakeLock?.release().catch(() => {});
    };
  }, []);

  const clearReconnectTimer = (remoteUid: string) => {
    const t = reconnectTimersRef.current.get(remoteUid);
    if (t) {
      window.clearTimeout(t);
      reconnectTimersRef.current.delete(remoteUid);
    }
  };

  const closePeer = (remoteUid: string) => {
    clearReconnectTimer(remoteUid);
    makingOfferRef.current.delete(remoteUid);
    pendingIceRef.current.delete(remoteUid);
    const pc = peersRef.current.get(remoteUid);
    if (pc) {
      pc.ontrack = null;
      pc.onicecandidate = null;
      pc.oniceconnectionstatechange = null;
      pc.onconnectionstatechange = null;
      pc.close();
      peersRef.current.delete(remoteUid);
    }
    if (remoteStreamsRef.current.has(remoteUid)) {
      remoteStreamsRef.current.delete(remoteUid);
      setRemoteStreams((prev) => {
        const next = { ...prev };
        delete next[remoteUid];
        return next;
      });
    }
    setPeerStatuses((prev) => {
      if (!(remoteUid in prev)) return prev;
      const next = { ...prev };
      delete next[remoteUid];
      return next;
    });
  };

  const sendSignal = async (toUid: string, kind: 'offer' | 'answer' | 'ice', payload: string) => {
    const sigId = `${currentUid}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    try {
      await setDoc(doc(db, 'rooms', roomId, 'videoSignals', sigId), {
        id: sigId,
        roomId,
        fromUid: currentUid,
        toUid,
        kind,
        payload,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Ignore transient signaling error
    }
  };

  const flushPendingIce = async (remoteUid: string, pc: RTCPeerConnection) => {
    const queued = pendingIceRef.current.get(remoteUid);
    if (!queued || queued.length === 0) return;
    pendingIceRef.current.delete(remoteUid);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale candidate
      }
    }
  };

  const initiateOffer = async (remoteUid: string, pc: RTCPeerConnection, iceRestart = false) => {
    if (makingOfferRef.current.has(remoteUid)) return;
    makingOfferRef.current.add(remoteUid);
    try {
      const offer = await pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
      if (pc.signalingState === 'closed') return;
      await pc.setLocalDescription(offer);
      await applyGroupVideoBitrateCap(pc, 500_000);
      await sendSignal(remoteUid, 'offer', JSON.stringify(offer));
    } catch {
      // Ignore transient offer race
    } finally {
      makingOfferRef.current.delete(remoteUid);
    }
  };

  const getOrCreatePeer = (remoteUid: string): RTCPeerConnection => {
    const existing = peersRef.current.get(remoteUid);
    if (existing && existing.signalingState !== 'closed') return existing;

    const pc = new RTCPeerConnection(ICE_CONFIG);
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current!);
      });
      void applyGroupVideoBitrateCap(pc, 500_000);
    }

    setPeerStatuses((prev) => ({ ...prev, [remoteUid]: 'connecting' }));

    pc.ontrack = (event) => {
      const existingStream = remoteStreamsRef.current.get(remoteUid);
      const incomingStream = event.streams[0];

      if (incomingStream) {
        // Reuse stable stream instance unless tracks actually changed
        const prevTracks = existingStream?.getTracks().map((t) => t.id).sort().join(',') || '';
        const nextTracks = incomingStream.getTracks().map((t) => t.id).sort().join(',');
        if (existingStream && prevTracks === nextTracks) return;
        const stableStream = new MediaStream(incomingStream.getTracks());
        remoteStreamsRef.current.set(remoteUid, stableStream);
        setRemoteStreams((prev) => ({ ...prev, [remoteUid]: stableStream }));
      } else {
        const nextStream = existingStream
          ? new MediaStream(existingStream.getTracks())
          : new MediaStream();
        if (!nextStream.getTracks().some((t) => t.id === event.track.id)) {
          nextStream.addTrack(event.track);
          remoteStreamsRef.current.set(remoteUid, nextStream);
          setRemoteStreams((prev) => ({ ...prev, [remoteUid]: nextStream }));
        }
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        void sendSignal(remoteUid, 'ice', JSON.stringify(event.candidate.toJSON()));
      }
    };

    const scheduleRecovery = (immediate: boolean) => {
      clearReconnectTimer(remoteUid);
      setPeerStatuses((prev) => ({ ...prev, [remoteUid]: 'reconnecting' }));

      const delayMs = immediate ? 300 : 3500;
      const timerId = window.setTimeout(() => {
        reconnectTimersRef.current.delete(remoteUid);
        const curPc = peersRef.current.get(remoteUid);
        if (!curPc || curPc.signalingState === 'closed') return;
        const state = curPc.iceConnectionState;
        if (state === 'connected' || state === 'completed') {
          setPeerStatuses((prev) => ({ ...prev, [remoteUid]: 'connected' }));
          return;
        }
        // Deterministic initiator triggers ICE restart to avoid offer glare
        if (currentUid < remoteUid) {
          void initiateOffer(remoteUid, curPc, true);
        }
        // If still failing after 9 seconds, mark failed so user can retry or trigger fresh peer
        const fallbackTimer = window.setTimeout(() => {
          reconnectTimersRef.current.delete(remoteUid);
          const checkPc = peersRef.current.get(remoteUid);
          if (!checkPc || checkPc.signalingState === 'closed') return;
          if (checkPc.iceConnectionState !== 'connected' && checkPc.iceConnectionState !== 'completed') {
            if (currentUid < remoteUid) {
              closePeer(remoteUid);
              const freshPc = getOrCreatePeer(remoteUid);
              void initiateOffer(remoteUid, freshPc, false);
            } else {
              setPeerStatuses((prev) => ({ ...prev, [remoteUid]: 'failed' }));
            }
          }
        }, 9000);
        reconnectTimersRef.current.set(remoteUid, fallbackTimer);
      }, delayMs);
      reconnectTimersRef.current.set(remoteUid, timerId);
    };

    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      if (state === 'connected' || state === 'completed') {
        clearReconnectTimer(remoteUid);
        setPeerStatuses((prev) => ({ ...prev, [remoteUid]: 'connected' }));
      } else if (state === 'disconnected') {
        scheduleRecovery(false);
      } else if (state === 'failed') {
        scheduleRecovery(true);
      }
    };

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === 'connected') {
        clearReconnectTimer(remoteUid);
        setPeerStatuses((prev) => ({ ...prev, [remoteUid]: 'connected' }));
      } else if (state === 'failed') {
        scheduleRecovery(true);
      }
    };

    peersRef.current.set(remoteUid, pc);
    return pc;
  };

  const handleManualReconnect = (remoteUid: string) => {
    closePeer(remoteUid);
    const freshPc = getOrCreatePeer(remoteUid);
    void initiateOffer(remoteUid, freshPc, false);
  };

  // Acquire local audio/video stream with group-friendly resolution & frame rate cap
  useEffect(() => {
    let active = true;
    sessionStartedMsRef.current = Date.now();

    const initLocalMedia = async () => {
      try {
        let stream: MediaStream;
        if (initialVideoEnabled) {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: {
                facingMode: 'user',
                width: { ideal: 640, max: 720 },
                height: { ideal: 360, max: 480 },
                frameRate: { ideal: 24, max: 24 },
              },
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
            });
          } catch {
            try {
              stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
            } catch {
              stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
              if (active) setCamOff(true);
            }
          }
        } else {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: false,
          });
          if (active) setCamOff(true);
        }

        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localMobileVideoRef.current && stream.getVideoTracks().length > 0) {
          localMobileVideoRef.current.srcObject = stream;
          void localMobileVideoRef.current.play().catch(() => {});
        }
        if (localDesktopVideoRef.current && stream.getVideoTracks().length > 0) {
          localDesktopVideoRef.current.srcObject = stream;
          void localDesktopVideoRef.current.play().catch(() => {});
        }
        setStreamReady(true);
      } catch (err) {
        setMediaError(
          err instanceof Error
            ? err.message
            : 'Microphone or camera permission is required to join the live call.'
        );
      }
    };
    void initLocalMedia();

    return () => {
      active = false;
      reconnectTimersRef.current.forEach((t) => window.clearTimeout(t));
      reconnectTimersRef.current.clear();
      peersRef.current.forEach((pc) => pc.close());
      peersRef.current.clear();
      remoteStreamsRef.current.clear();
      pendingIceRef.current.clear();
      makingOfferRef.current.clear();
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
    };
  }, [roomId, initialVideoEnabled]);

  useEffect(() => {
    if (!localStreamRef.current || camOff) return;
    if (localStreamRef.current.getVideoTracks().length === 0) return;
    if (localMobileVideoRef.current && localMobileVideoRef.current.srcObject !== localStreamRef.current) {
      localMobileVideoRef.current.srcObject = localStreamRef.current;
      void localMobileVideoRef.current.play().catch(() => {});
    }
    if (localDesktopVideoRef.current && localDesktopVideoRef.current.srcObject !== localStreamRef.current) {
      localDesktopVideoRef.current.srcObject = localStreamRef.current;
      void localDesktopVideoRef.current.play().catch(() => {});
    }
  }, [camOff, mobileCompact, expandedVideo, streamReady]);

  // Sync peer connections with live visiblePeers: tear down departed peers and connect new ones
  useEffect(() => {
    if (!streamReady) return;
    const activePeerIds = new Set(visiblePeers.map((p) => p.uid));

    // Close & clean up peers who left the video stage or went offline
    Array.from(peersRef.current.keys()).forEach((remoteUid) => {
      if (!activePeerIds.has(remoteUid)) {
        closePeer(remoteUid);
      }
    });

    // Initiate offers to newly joined peers (deterministic initiator avoids glare)
    visiblePeers.forEach((peer) => {
      if (currentUid < peer.uid && !peersRef.current.has(peer.uid)) {
        const pc = getOrCreatePeer(peer.uid);
        void initiateOffer(peer.uid, pc, false);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streamReady, visiblePeerIdsKey]);

  // Listen for live WebRTC signals, ignoring stale historical docs and cleaning up consumed signals
  useEffect(() => {
    if (!streamReady) return;
    const q = query(
      collection(db, 'rooms', roomId, 'videoSignals'),
      where('roomId', '==', roomId),
      where('toUid', '==', currentUid)
    );
    const unsub = onSnapshot(q, (snap) => {
      const docsSorted = [...snap.docs].sort(
        (a, b) =>
          ((a.data() as VideoSignal).createdAt?.toMillis?.() || Date.now()) -
          ((b.data() as VideoSignal).createdAt?.toMillis?.() || Date.now())
      );

      docsSorted.forEach((d) => {
        if (handledSignalsRef.current.has(d.id)) return;
        handledSignalsRef.current.add(d.id);
        const sig = d.data() as VideoSignal;

        // Clean up consumed signal doc in Firestore so old offers/ICE never pile up or replay
        const createdMs = sig.createdAt?.toMillis?.();
        if (createdMs && createdMs < sessionStartedMsRef.current - 15_000) {
          void deleteDoc(d.ref).catch(() => {});
          return;
        }

        if (blockedUids.has(sig.fromUid)) {
          void deleteDoc(d.ref).catch(() => {});
          return;
        }

        const pc = getOrCreatePeer(sig.fromUid);
        const isPolite = currentUid > sig.fromUid;

        const processSignal = async () => {
          try {
            const parsed = JSON.parse(sig.payload);
            if (sig.kind === 'offer') {
              const offerCollision =
                makingOfferRef.current.has(sig.fromUid) || pc.signalingState !== 'stable';
              if (offerCollision) {
                if (!isPolite) {
                  // Impolite peer ignores colliding offer
                  return;
                }
                await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
              }
              await pc.setRemoteDescription(new RTCSessionDescription(parsed));
              await flushPendingIce(sig.fromUid, pc);
              const ans = await pc.createAnswer();
              await pc.setLocalDescription(ans);
              await applyGroupVideoBitrateCap(pc, 500_000);
              await sendSignal(sig.fromUid, 'answer', JSON.stringify(ans));
            } else if (sig.kind === 'answer') {
              if (pc.signalingState === 'have-local-offer') {
                await pc.setRemoteDescription(new RTCSessionDescription(parsed));
                await flushPendingIce(sig.fromUid, pc);
              }
            } else if (sig.kind === 'ice') {
              if (pc.remoteDescription) {
                await pc.addIceCandidate(new RTCIceCandidate(parsed)).catch(() => {});
              } else {
                const list = pendingIceRef.current.get(sig.fromUid) || [];
                list.push(parsed);
                pendingIceRef.current.set(sig.fromUid, list);
              }
            }
          } catch {
            // Ignore transient signaling error
          } finally {
            void deleteDoc(d.ref).catch(() => {});
          }
        };

        void processSignal();
      });
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, currentUid, streamReady]);

  const toggleMic = () => {
    if (!localStreamRef.current) return;
    const next = !micMuted;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setMicMuted(next);
  };

  const toggleCam = async () => {
    if (!localStreamRef.current) return;
    const existingVideoTracks = localStreamRef.current.getVideoTracks();
    if (existingVideoTracks.length > 0) {
      const next = !camOff;
      existingVideoTracks.forEach((t) => {
        t.enabled = !next;
      });
      setCamOff(next);
      return;
    }

    // Joined audio-only -> request camera and renegotiate with active peers
    try {
      setMediaError(null);
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640, max: 720 },
          height: { ideal: 360, max: 480 },
          frameRate: { ideal: 24, max: 24 },
        },
        audio: false,
      });
      const videoTrack = camStream.getVideoTracks()[0];
      if (!videoTrack) return;
      localStreamRef.current.addTrack(videoTrack);
      setCamOff(false);

      peersRef.current.forEach((pc, remoteUid) => {
        pc.addTrack(videoTrack, localStreamRef.current!);
        void initiateOffer(remoteUid, pc, false);
      });
    } catch {
      setMediaError('Camera access was denied. Continuing with audio only.');
    }
  };

  const desktopGridCols =
    totalParticipants === 1
      ? 'grid-cols-1'
      : totalParticipants <= 2
      ? expandedVideo
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1'
      : totalParticipants <= 4
      ? 'grid-cols-2'
      : expandedVideo
      ? 'grid-cols-2 md:grid-cols-3'
      : 'grid-cols-2';

  return (
    <section
      className={`flex flex-col bg-[var(--nook-surface)] border-b lg:border-b-0 border-[var(--nook-border)] shrink-0 lg:shrink lg:h-full lg:min-h-0 ${
        expandedVideo
          ? 'w-full flex-1'
          : 'w-full lg:w-[48%] xl:w-[54%] lg:border-r'
      }`}
    >
      {/* Stage Controls Header */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-[var(--nook-border)] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {camOff ? (
            <Phone className="w-4 h-4 text-emerald-500 shrink-0" />
          ) : (
            <Video className="w-4 h-4 text-emerald-500 shrink-0" />
          )}
          <span className="font-display font-bold text-xs sm:text-sm truncate">
            {camOff ? 'Live Voice Stage' : 'Live Video Stage'}
          </span>
          <span className="text-xs font-mono-tabular text-[var(--nook-text-muted)] shrink-0">
            · {totalParticipants} {totalParticipants === 1 ? 'person' : 'people'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleMic}
            className={`w-9 h-9 rounded-xl flex items-center justify-center border cursor-pointer ${
              micMuted
                ? 'bg-red-500/15 border-red-500/30 text-red-600 dark:text-red-300'
                : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)]'
            }`}
            title={micMuted ? 'Unmute microphone' : 'Mute microphone'}
            aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
          >
            {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => void toggleCam()}
            className={`w-9 h-9 rounded-xl flex items-center justify-center border cursor-pointer ${
              camOff
                ? 'bg-red-500/15 border-red-500/30 text-red-600 dark:text-red-300'
                : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)]'
            }`}
            title={camOff ? 'Turn camera on' : 'Turn camera off (audio only)'}
            aria-label={camOff ? 'Turn camera on' : 'Turn camera off (audio only)'}
          >
            {camOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setSpeakerMuted((m) => !m)}
            className={`w-9 h-9 rounded-xl flex items-center justify-center border cursor-pointer ${
              speakerMuted
                ? 'bg-red-500/15 border-red-500/30 text-red-600 dark:text-red-300'
                : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)]'
            }`}
            title={speakerMuted ? 'Unmute call sound' : 'Mute call sound'}
            aria-label={speakerMuted ? 'Unmute call sound' : 'Mute call sound'}
          >
            {speakerMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {/* Mobile compact/expand toggle */}
          <button
            type="button"
            onClick={() => setMobileCompact((c) => !c)}
            className="lg:hidden w-9 h-9 rounded-xl flex items-center justify-center bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] cursor-pointer"
            title={mobileCompact ? 'Expand stage grid' : 'Minimize stage strip'}
            aria-label={mobileCompact ? 'Expand stage grid' : 'Minimize stage strip'}
          >
            {mobileCompact ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>

          {/* Desktop split / focus toggle */}
          <button
            type="button"
            onClick={onToggleExpandVideo}
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 h-9 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold hover:opacity-85 cursor-pointer"
            title={expandedVideo ? 'Show chat beside stage' : 'Expand stage'}
          >
            {expandedVideo ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Show Chat</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Expand</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onLeaveStage}
            className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Leave</span>
          </button>
        </div>
      </div>

      {mediaError ? (
        <div className="mx-3 mt-2.5 rounded-xl p-3 bg-red-500/10 border border-red-500/20 text-xs text-red-700 dark:text-red-300 shrink-0">
          {mediaError}
        </div>
      ) : null}

      {/* Mobile Compact Horizontal Strip (keeps chat completely visible below!) */}
      <div
        className={`lg:hidden p-2.5 ${
          mobileCompact
            ? 'flex items-center gap-2.5 overflow-x-auto nook-scroll'
            : 'grid grid-cols-2 gap-2.5 max-h-[44dvh] overflow-y-auto nook-scroll'
        }`}
      >
        <div
          className={`relative rounded-2xl overflow-hidden bg-neutral-900 border border-[var(--nook-primary)] flex items-center justify-center ${
            mobileCompact ? 'w-40 sm:w-48 h-24 sm:h-28 shrink-0' : 'aspect-video w-full'
          }`}
        >
          {camOff || mediaError ? (
            <div className="flex flex-col items-center gap-1 text-white/80">
              <Avatar
                name={currentName}
                themeIndex={currentThemeIndex}
                photoDataUrl={currentPhoto}
                size={mobileCompact ? 'sm' : 'lg'}
              />
              {!mobileCompact ? (
                <span className="text-[11px] text-white/70">Camera off · Voice only</span>
              ) : null}
            </div>
          ) : (
            <video
              ref={localMobileVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover scale-x-[-1]"
            />
          )}
          <div className="absolute bottom-2 left-2 px-2.5 py-0.5 rounded-full bg-black/65 text-white text-[11px] font-medium max-w-[85%] truncate">
            {currentName} (You)
          </div>
        </div>

        {visiblePeers.map((member) => (
          <RemoteVideoTile
            key={member.uid}
            member={member}
            stream={remoteStreams[member.uid]}
            connStatus={peerStatuses[member.uid]}
            speakerMuted={speakerMuted}
            compact={mobileCompact}
            onManualReconnect={handleManualReconnect}
          />
        ))}
      </div>

      {/* Desktop Spacious Full-Height Grid */}
      <div className="hidden lg:flex flex-1 min-h-0 overflow-y-auto nook-scroll p-4 items-center justify-center">
        <div className={`grid ${desktopGridCols} gap-3 w-full max-w-5xl my-auto`}>
          <div className="relative aspect-video w-full min-h-[200px] rounded-2xl overflow-hidden bg-neutral-900 border-2 border-[var(--nook-primary)] flex items-center justify-center">
            {camOff || mediaError ? (
              <div className="flex flex-col items-center gap-2 text-white/85">
                <Avatar
                  name={currentName}
                  themeIndex={currentThemeIndex}
                  photoDataUrl={currentPhoto}
                  size="lg"
                />
                <span className="text-xs text-white/70 inline-flex items-center gap-1">
                  <VideoOff className="w-3.5 h-3.5" />
                  Camera off · Voice only
                </span>
              </div>
            ) : (
              <video
                ref={localDesktopVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover scale-x-[-1]"
              />
            )}
            <div className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-black/65 text-white text-xs font-medium">
              {currentName} (You)
            </div>
          </div>

          {visiblePeers.map((member) => (
            <RemoteVideoTile
              key={member.uid}
              member={member}
              stream={remoteStreams[member.uid]}
              connStatus={peerStatuses[member.uid]}
              speakerMuted={speakerMuted}
              onManualReconnect={handleManualReconnect}
            />
          ))}
        </div>
      </div>
    </section>
  );
};
