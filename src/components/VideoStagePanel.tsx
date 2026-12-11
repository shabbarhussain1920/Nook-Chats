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
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { RoomMember, VideoSignal } from '../types/nook';
import { useSpeakingDetector } from '../utils/speaking';
import { Avatar } from './Avatar';
import { SpeakingMovingIcon, SpeakingWaveBars, VideoTileStatusOverlay } from './CallStatusOverlay';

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

const StreamVideoPlayer: React.FC<{
  stream: MediaStream;
  mirrored?: boolean;
  className?: string;
}> = ({ stream, mirrored = false, className = '' }) => {
  const ref = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.muted = true;
    void el.play().catch(() => {});
  }, [stream]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      className={`w-full h-full object-contain ${mirrored ? 'scale-x-[-1]' : ''} ${className}`}
    />
  );
};

const RemoteVideoTile: React.FC<{
  member: RoomMember;
  stream?: MediaStream;
  connStatus?: PeerConnStatus;
  speakerMuted: boolean;
  compact?: boolean;
  onEnlarge: (uid: string) => void;
  onManualReconnect: (remoteUid: string) => void;
}> = ({
  member,
  stream,
  connStatus = 'connecting',
  speakerMuted,
  compact = false,
  onEnlarge,
  onManualReconnect,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const remoteMicMuted = Boolean(member.stageMicMuted);
  const hasLiveVideoTrack = Boolean(
    stream && stream.getVideoTracks().some((t) => t.readyState === 'live')
  );
  const remoteVideoOpen = hasLiveVideoTrack && !member.stageCamOff;
  const remoteSpeaking = useSpeakingDetector(stream, remoteMicMuted);

  // Bind video stream only when the MediaStream reference or open state changes
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !stream || !remoteVideoOpen) return;
    if (videoEl.srcObject !== stream) {
      videoEl.srcObject = stream;
    }
    videoEl.muted = true; // Route audio exclusively via <audio> so toggling video/layout never drops sound
    void videoEl.play().catch(() => {});
  }, [stream, remoteVideoOpen]);

  // Bind audio stream independently so voice stays 100% uninterrupted regardless of video/enlarge state
  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl || !stream) return;
    if (audioEl.srcObject !== stream) {
      audioEl.srcObject = stream;
    }
    audioEl.muted = speakerMuted;
    void audioEl.play().catch(() => {});
  }, [stream]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = speakerMuted;
    }
  }, [speakerMuted]);

  const speakingActive = remoteSpeaking && !remoteMicMuted;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onEnlarge(member.uid)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onEnlarge(member.uid);
        }
      }}
      title={`Click to enlarge ${member.guestName}'s window`}
      className={`relative rounded-2xl overflow-hidden bg-neutral-950 border flex items-center justify-center cursor-pointer transition-all group ${
        speakingActive
          ? 'border-emerald-400 ring-2 ring-emerald-400/80 shadow-[0_0_20px_rgba(16,185,129,0.32)]'
          : 'border-[var(--nook-border)] hover:border-white/30'
      } ${
        compact
          ? 'w-36 sm:w-44 h-24 sm:h-28 shrink-0'
          : 'aspect-video w-full'
      }`}
    >
      {stream ? (
        <audio ref={audioRef} autoPlay playsInline muted={speakerMuted} className="hidden" />
      ) : null}

      {stream && remoteVideoOpen ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="flex flex-col items-center gap-2 text-white/85 px-3 text-center">
          <div className="relative">
            <div
              className={`rounded-full transition-all ${
                speakingActive
                  ? 'ring-4 ring-emerald-400/80 shadow-[0_0_18px_rgba(16,185,129,0.55)]'
                  : ''
              }`}
            >
              <Avatar
                name={member.guestName}
                themeIndex={member.themeIndex}
                photoDataUrl={member.photoDataUrl}
                size={compact ? 'sm' : 'lg'}
              />
            </div>
            {speakingActive ? (
              <span className="absolute -bottom-1 -right-1">
                <SpeakingMovingIcon size={compact ? 'sm' : 'md'} />
              </span>
            ) : null}
          </div>
          {!compact ? (
            <span className="text-xs font-medium inline-flex items-center gap-1.5 text-white/75">
              {stream ? (
                remoteMicMuted ? (
                  <>
                    <MicOff className="w-3.5 h-3.5 text-red-400" />
                    Muted · Camera closed
                  </>
                ) : speakingActive ? (
                  <>
                    <SpeakingWaveBars />
                    <span className="text-emerald-300">Speaking · Voice only</span>
                  </>
                ) : (
                  <>
                    <VideoOff className="w-3.5 h-3.5 text-white/60" />
                    Camera closed · Voice only
                  </>
                )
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
        <div className="absolute top-2 left-2 z-20 flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onManualReconnect(member.uid);
            }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/90 text-neutral-950 text-[10px] font-bold cursor-pointer hover:bg-amber-400"
            title="Reconnect peer video/audio"
          >
            <RefreshCw className={`w-2.5 h-2.5 ${connStatus === 'reconnecting' ? 'animate-spin' : ''}`} />
            <span>{connStatus === 'reconnecting' ? 'Reconnecting' : 'Retry'}</span>
          </button>
        </div>
      ) : null}

      <VideoTileStatusOverlay
        name={member.guestName}
        micMuted={remoteMicMuted}
        isSpeaking={remoteSpeaking}
        showVideoStatus={true}
        videoOpen={remoteVideoOpen}
        compact={compact}
      />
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

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [peerStatuses, setPeerStatuses] = useState<Record<string, PeerConnStatus>>({});
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [camOff, setCamOff] = useState(!initialVideoEnabled);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [streamReady, setStreamReady] = useState(false);
  const [mobileCompact, setMobileCompact] = useState(true);
  const [enlargedUid, setEnlargedUid] = useState<string | null>(null);

  const visiblePeers = stageMembers.filter(
    (m) => m.uid !== currentUid && m.isOnline && m.inVideoStage && !blockedUids.has(m.uid)
  );
  const visiblePeerIdsKey = visiblePeers.map((p) => p.uid).sort().join(',');
  const totalParticipants = 1 + visiblePeers.length;

  const localSpeaking = useSpeakingDetector(localStream, micMuted);
  const localVideoOpen = Boolean(
    localStream && localStream.getVideoTracks().some((t) => t.readyState === 'live') && !camOff && !mediaError
  );

  // Close enlarged spotlight on Escape key or if enlarged peer leaves the stage
  useEffect(() => {
    if (!enlargedUid) return;
    if (enlargedUid !== currentUid && !visiblePeers.some((p) => p.uid === enlargedUid)) {
      setEnlargedUid(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEnlargedUid(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enlargedUid, currentUid, visiblePeers]);

  const syncStageMediaFlags = (nextMicMuted: boolean, nextCamOff: boolean) => {
    void updateDoc(doc(db, 'rooms', roomId, 'members', currentUid), {
      stageMicMuted: nextMicMuted,
      stageCamOff: nextCamOff,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  };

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
        if (currentUid < remoteUid) {
          void initiateOffer(remoteUid, curPc, true);
        }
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
        let finalCamOff = !initialVideoEnabled;
        if (initialVideoEnabled) {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: {
                facingMode: 'user',
                width: { ideal: 640, max: 720 },
                height: { ideal: 480, max: 540 },
                frameRate: { ideal: 24, max: 24 },
              },
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
            });
            finalCamOff = stream.getVideoTracks().length === 0;
          } catch {
            try {
              stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
              finalCamOff = stream.getVideoTracks().length === 0;
            } catch {
              stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
              finalCamOff = true;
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
          finalCamOff = true;
        }

        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        setLocalStream(stream);
        setCamOff(finalCamOff);
        syncStageMediaFlags(false, finalCamOff);

        if (localMobileVideoRef.current && stream.getVideoTracks().length > 0 && !finalCamOff) {
          localMobileVideoRef.current.srcObject = stream;
          void localMobileVideoRef.current.play().catch(() => {});
        }
        if (localDesktopVideoRef.current && stream.getVideoTracks().length > 0 && !finalCamOff) {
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
      syncStageMediaFlags(false, false);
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
      setLocalStream(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

    Array.from(peersRef.current.keys()).forEach((remoteUid) => {
      if (!activePeerIds.has(remoteUid)) {
        closePeer(remoteUid);
      }
    });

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
      where('toUid', '==', currentUid),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
      const docsSorted = [...snap.docs].sort(
        (a, b) =>
          ((a.data() as VideoSignal).createdAt?.toMillis?.() || Date.now()) -
          ((b.data() as VideoSignal).createdAt?.toMillis?.() || Date.now())
      );

      docsSorted.forEach((d) => {
        if (handledSignalsRef.current.has(d.id)) return;
        handledSignalsRef.current.add(d.id);
        const sig = d.data() as VideoSignal;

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
                if (!isPolite) return;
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
      },
      (err) => {
        if (!auth.currentUser) return;
        console.warn('Video stage signals listener error:', err);
      }
    );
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
    syncStageMediaFlags(next, camOff);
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
      syncStageMediaFlags(micMuted, next);
      return;
    }

    // Joined audio-only -> request camera and renegotiate with active peers
    try {
      setMediaError(null);
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640, max: 720 },
          height: { ideal: 480, max: 540 },
          frameRate: { ideal: 24, max: 24 },
        },
        audio: false,
      });
      const videoTrack = camStream.getVideoTracks()[0];
      if (!videoTrack) return;
      localStreamRef.current.addTrack(videoTrack);
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      setCamOff(false);
      syncStageMediaFlags(micMuted, false);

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

  const localSpeakingActive = localSpeaking && !micMuted;

  // Enlarged Spotlight Data
  const enlargedPeer =
    enlargedUid && enlargedUid !== currentUid
      ? visiblePeers.find((p) => p.uid === enlargedUid) || null
      : null;
  const enlargedStream =
    enlargedUid === currentUid
      ? localStream
      : enlargedPeer
      ? remoteStreams[enlargedPeer.uid] || null
      : null;
  const enlargedMicMuted =
    enlargedUid === currentUid ? micMuted : Boolean(enlargedPeer?.stageMicMuted);
  const enlargedVideoOpen =
    enlargedUid === currentUid
      ? localVideoOpen
      : Boolean(
          enlargedStream &&
            enlargedStream.getVideoTracks().some((t) => t.readyState === 'live') &&
            !enlargedPeer?.stageCamOff
        );
  const enlargedSpeaking = useSpeakingDetector(
    enlargedUid ? enlargedStream : null,
    enlargedMicMuted
  );

  return (
    <section
      className={`flex flex-col bg-[var(--nook-surface)] border-b lg:border-b-0 border-[var(--nook-border)] shrink-0 lg:shrink lg:h-full lg:min-h-0 ${
        expandedVideo
          ? 'w-full flex-1'
          : 'w-full lg:w-[46%] xl:w-[50%] lg:border-r'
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

      {/* Mobile Stage View (Compact chat-friendly strip by default; expandable grid + tap-to-enlarge) */}
      <div
        className={`lg:hidden p-2.5 ${
          mobileCompact
            ? 'flex items-center gap-2 overflow-x-auto nook-scroll'
            : 'grid grid-cols-2 gap-2 max-h-72 overflow-y-auto nook-scroll'
        }`}
      >
        <div
          role="button"
          tabIndex={0}
          onClick={() => setEnlargedUid(currentUid)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setEnlargedUid(currentUid);
            }
          }}
          title="Tap to enlarge your video window"
          className={`relative rounded-2xl overflow-hidden bg-neutral-950 border flex items-center justify-center cursor-pointer transition-all ${
            localSpeakingActive
              ? 'border-emerald-400 ring-2 ring-emerald-400/80 shadow-[0_0_20px_rgba(16,185,129,0.32)]'
              : 'border-[var(--nook-primary)]'
          } ${
            mobileCompact
              ? 'w-36 sm:w-44 h-24 sm:h-28 shrink-0'
              : 'aspect-video w-full'
          }`}
        >
          {!localVideoOpen ? (
            <div className="flex flex-col items-center gap-1.5 text-white/80">
              <div className="relative">
                <div
                  className={`rounded-full transition-all ${
                    localSpeakingActive
                      ? 'ring-4 ring-emerald-400/80 shadow-[0_0_18px_rgba(16,185,129,0.55)]'
                      : ''
                  }`}
                >
                  <Avatar
                    name={currentName}
                    themeIndex={currentThemeIndex}
                    photoDataUrl={currentPhoto}
                    size={mobileCompact ? 'sm' : 'md'}
                  />
                </div>
                {localSpeakingActive ? (
                  <span className="absolute -bottom-1 -right-1">
                    <SpeakingMovingIcon size="sm" />
                  </span>
                ) : null}
              </div>
              {!mobileCompact ? (
                <span className="text-[11px] text-white/70 inline-flex items-center gap-1">
                  {micMuted ? (
                    <>
                      <MicOff className="w-3 h-3 text-red-400" />
                      Muted · Camera closed
                    </>
                  ) : localSpeakingActive ? (
                    <>
                      <SpeakingWaveBars />
                      <span className="text-emerald-300">Speaking · Voice only</span>
                    </>
                  ) : (
                    <>
                      <VideoOff className="w-3 h-3" />
                      Camera closed · Voice only
                    </>
                  )}
                </span>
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
          <VideoTileStatusOverlay
            name={`${currentName} (You)`}
            micMuted={micMuted}
            isSpeaking={localSpeaking}
            showVideoStatus={true}
            videoOpen={localVideoOpen}
            compact={mobileCompact}
          />
        </div>

        {visiblePeers.map((member) => (
          <RemoteVideoTile
            key={member.uid}
            member={member}
            stream={remoteStreams[member.uid]}
            connStatus={peerStatuses[member.uid]}
            speakerMuted={speakerMuted}
            compact={mobileCompact}
            onEnlarge={(uid) => setEnlargedUid(uid)}
            onManualReconnect={handleManualReconnect}
          />
        ))}
      </div>

      {/* Desktop Spacious Full-Height Grid */}
      <div className="hidden lg:flex flex-1 min-h-0 overflow-y-auto nook-scroll p-4 items-center justify-center">
        <div className={`grid ${desktopGridCols} gap-3 w-full max-w-5xl my-auto`}>
          <div
            role="button"
            tabIndex={0}
            onClick={() => setEnlargedUid(currentUid)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setEnlargedUid(currentUid);
              }
            }}
            title="Click to enlarge your video window"
            className={`relative aspect-video w-full rounded-2xl overflow-hidden bg-neutral-950 border-2 flex items-center justify-center cursor-pointer transition-all ${
              localSpeakingActive
                ? 'border-emerald-400 ring-2 ring-emerald-400/80 shadow-[0_0_20px_rgba(16,185,129,0.32)]'
                : 'border-[var(--nook-primary)]'
            }`}
          >
            {!localVideoOpen ? (
              <div className="flex flex-col items-center gap-2 text-white/85">
                <div className="relative">
                  <div
                    className={`rounded-full transition-all ${
                      localSpeakingActive
                        ? 'ring-4 ring-emerald-400/80 shadow-[0_0_18px_rgba(16,185,129,0.55)]'
                        : ''
                    }`}
                  >
                    <Avatar
                      name={currentName}
                      themeIndex={currentThemeIndex}
                      photoDataUrl={currentPhoto}
                      size="lg"
                    />
                  </div>
                  {localSpeakingActive ? (
                    <span className="absolute -bottom-1 -right-1">
                      <SpeakingMovingIcon size="md" />
                    </span>
                  ) : null}
                </div>
                <span className="text-xs text-white/75 inline-flex items-center gap-1.5">
                  {micMuted ? (
                    <>
                      <MicOff className="w-3.5 h-3.5 text-red-400" />
                      Muted · Camera closed
                    </>
                  ) : localSpeakingActive ? (
                    <>
                      <SpeakingWaveBars />
                      <span className="text-emerald-300">Speaking · Voice only</span>
                    </>
                  ) : (
                    <>
                      <VideoOff className="w-3.5 h-3.5" />
                      Camera closed · Voice only
                    </>
                  )}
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
            <VideoTileStatusOverlay
              name={`${currentName} (You)`}
              micMuted={micMuted}
              isSpeaking={localSpeaking}
              showVideoStatus={true}
              videoOpen={localVideoOpen}
            />
          </div>

          {visiblePeers.map((member) => (
            <RemoteVideoTile
              key={member.uid}
              member={member}
              stream={remoteStreams[member.uid]}
              connStatus={peerStatuses[member.uid]}
              speakerMuted={speakerMuted}
              onEnlarge={(uid) => setEnlargedUid(uid)}
              onManualReconnect={handleManualReconnect}
            />
          ))}
        </div>
      </div>

      {/* Click-to-Enlarge Fullscreen Spotlight Modal */}
      {enlargedUid ? (
        <div className="fixed inset-0 z-50 bg-neutral-950/95 backdrop-blur-sm flex flex-col text-white">
          <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-white/10 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-display font-bold text-sm sm:text-base truncate">
                {enlargedUid === currentUid
                  ? `${currentName} (You)`
                  : enlargedPeer?.guestName || 'Participant'}
              </span>
              {enlargedSpeaking && !enlargedMicMuted ? (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-600/90 text-xs font-semibold text-white">
                  <SpeakingMovingIcon size="sm" />
                  <SpeakingWaveBars />
                  Speaking
                </span>
              ) : null}
              <span
                className={`inline-flex items-center gap-1 text-xs font-medium ${
                  enlargedMicMuted ? 'text-red-300' : 'text-emerald-300'
                }`}
              >
                {enlargedMicMuted ? (
                  <>
                    <MicOff className="w-3.5 h-3.5" />
                    Muted
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" />
                    Mic On
                  </>
                )}
              </span>
              <span
                className={`inline-flex items-center gap-1 text-xs font-medium ${
                  enlargedVideoOpen ? 'text-sky-300' : 'text-red-300'
                }`}
              >
                {enlargedVideoOpen ? (
                  <>
                    <Video className="w-3.5 h-3.5" />
                    Video Open
                  </>
                ) : (
                  <>
                    <VideoOff className="w-3.5 h-3.5" />
                    Video Closed
                  </>
                )}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setEnlargedUid(null)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-bold cursor-pointer shrink-0"
              title="Close big view and return to group video calling"
              aria-label="Close big view and return to group video calling"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </div>

          <div
            className="flex-1 min-h-0 p-3 sm:p-6 flex items-center justify-center"
            onClick={() => setEnlargedUid(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`relative w-full h-full max-w-6xl rounded-3xl overflow-hidden bg-black border flex items-center justify-center ${
                enlargedSpeaking && !enlargedMicMuted
                  ? 'border-emerald-400 ring-2 ring-emerald-400/80'
                  : 'border-white/15'
              }`}
            >
              {enlargedStream && enlargedVideoOpen ? (
                <StreamVideoPlayer
                  stream={enlargedStream}
                  mirrored={enlargedUid === currentUid}
                />
              ) : (
                <div className="flex flex-col items-center gap-3 text-white/85 px-4 text-center">
                  <div className="relative">
                    <div
                      className={`rounded-full transition-all ${
                        enlargedSpeaking && !enlargedMicMuted
                          ? 'ring-4 ring-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.55)]'
                          : ''
                      }`}
                    >
                      <Avatar
                        name={
                          enlargedUid === currentUid
                            ? currentName
                            : enlargedPeer?.guestName || 'Guest'
                        }
                        themeIndex={
                          enlargedUid === currentUid
                            ? currentThemeIndex
                            : enlargedPeer?.themeIndex ?? 0
                        }
                        photoDataUrl={
                          enlargedUid === currentUid
                            ? currentPhoto
                            : enlargedPeer?.photoDataUrl
                        }
                        size="xl"
                      />
                    </div>
                    {enlargedSpeaking && !enlargedMicMuted ? (
                      <span className="absolute -bottom-1 -right-1">
                        <SpeakingMovingIcon size="md" />
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm font-semibold">
                    {enlargedMicMuted ? 'Microphone muted' : 'Camera closed · Voice only'}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => setEnlargedUid(null)}
                className="absolute inset-0 cursor-zoom-out"
                aria-label="Click to exit enlarged view"
                title="Click to minimize"
              />

              <VideoTileStatusOverlay
                name={
                  enlargedUid === currentUid
                    ? `${currentName} (You)`
                    : enlargedPeer?.guestName || 'Participant'
                }
                micMuted={enlargedMicMuted}
                isSpeaking={enlargedSpeaking}
                showVideoStatus={true}
                videoOpen={enlargedVideoOpen}
                enlarged={true}
              />
            </div>
          </div>

          {/* Bottom Filmstrip + Call Controls */}
          <div className="px-4 py-3 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
            {totalParticipants > 1 ? (
              <div className="flex items-center gap-2 overflow-x-auto max-w-full nook-scroll">
                <button
                  type="button"
                  onClick={() => setEnlargedUid(currentUid)}
                  className={`px-3 h-9 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border cursor-pointer shrink-0 ${
                    enlargedUid === currentUid
                      ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-transparent'
                      : 'bg-white/10 text-white border-white/15 hover:bg-white/20'
                  }`}
                >
                  {localSpeakingActive ? (
                    <SpeakingWaveBars className="text-emerald-300" />
                  ) : micMuted ? (
                    <MicOff className="w-3.5 h-3.5 text-red-300" />
                  ) : (
                    <Mic className="w-3.5 h-3.5 text-emerald-300" />
                  )}
                  <span>You</span>
                </button>
                {visiblePeers.map((peer) => {
                  const isActive = enlargedUid === peer.uid;
                  return (
                    <button
                      key={peer.uid}
                      type="button"
                      onClick={() => setEnlargedUid(peer.uid)}
                      className={`px-3 h-9 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border cursor-pointer shrink-0 ${
                        isActive
                          ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-transparent'
                          : 'bg-white/10 text-white border-white/15 hover:bg-white/20'
                      }`}
                    >
                      {peer.stageMicMuted ? (
                        <MicOff className="w-3.5 h-3.5 text-red-300" />
                      ) : (
                        <Mic className="w-3.5 h-3.5 text-emerald-300" />
                      )}
                      <span className="truncate max-w-[110px]">{peer.guestName}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleMic}
                className={`h-10 px-3.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold border cursor-pointer ${
                  micMuted
                    ? 'bg-red-600 border-red-500 text-white'
                    : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                }`}
              >
                {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{micMuted ? 'Unmute' : 'Mute'}</span>
              </button>
              <button
                type="button"
                onClick={() => void toggleCam()}
                className={`h-10 px-3.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold border cursor-pointer ${
                  camOff
                    ? 'bg-red-600 border-red-500 text-white'
                    : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                }`}
              >
                {camOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                <span>{camOff ? 'Open Video' : 'Close Video'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSpeakerMuted((m) => !m)}
                className={`w-10 h-10 rounded-xl inline-flex items-center justify-center border cursor-pointer ${
                  speakerMuted
                    ? 'bg-red-600 border-red-500 text-white'
                    : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                }`}
                title={speakerMuted ? 'Unmute call sound' : 'Mute call sound'}
              >
                {speakerMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEnlargedUid(null);
                  onLeaveStage();
                }}
                className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <PhoneOff className="w-4 h-4" />
                <span>Leave</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
};
