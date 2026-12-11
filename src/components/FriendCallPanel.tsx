import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  RefreshCw,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  arrayUnion,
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
import { FriendCall, FriendCallParticipant, FriendCallSignal, PublicProfile } from '../types/nook';
import { useSpeakingDetector } from '../utils/speaking';
import { Avatar } from './Avatar';
import { SpeakingMovingIcon, SpeakingWaveBars, VideoTileStatusOverlay } from './CallStatusOverlay';
import type { FriendSummary } from './DirectChatViews';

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

const MAX_FRIEND_CALL_PARTICIPANTS = 8;

async function applyFriendCallBitrateCap(pc: RTCPeerConnection, maxBitrateBps = 500_000): Promise<void> {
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
    // Ignore on browsers without setParameters support
  }
}

/* ============================
 * Add Friends to Call Modal (Strictly Accepted Friends Only)
 * ============================ */
interface AddFriendsToCallModalProps {
  open: boolean;
  friends: FriendSummary[];
  existingUids: string[];
  busy?: boolean;
  onClose: () => void;
  onInvite: (friendUids: string[]) => Promise<void> | void;
}

export const AddFriendsToCallModal: React.FC<AddFriendsToCallModalProps> = ({
  open,
  friends,
  existingUids,
  busy = false,
  onClose,
  onInvite,
}) => {
  const [selected, setSelected] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!open) {
      setSelected(new Set());
    }
  }, [open]);

  if (!open) return null;

  const existingSet = new Set(existingUids);
  const availableFriends = friends.filter((f) => !existingSet.has(f.uid));
  const remainingSlots = Math.max(0, MAX_FRIEND_CALL_PARTICIPANTS - existingSet.size);

  const toggleSelect = (uid: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) {
        next.delete(uid);
      } else if (next.size < remainingSlots) {
        next.add(uid);
      }
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Add Friends to Call"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-2xl overflow-hidden flex flex-col max-h-[82dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-[var(--nook-border)]">
          <div className="flex items-center gap-2 min-w-0">
            <UserPlus className="w-4 h-4 text-[var(--nook-primary)] shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display font-bold text-sm sm:text-base truncate">
                Add Friends to Call
              </h3>
              <p className="text-[11px] text-[var(--nook-text-muted)] truncate">
                Only your accepted Nook friends can be added (up to {MAX_FRIEND_CALL_PARTICIPANTS} total)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--nook-surface-muted)] hover:opacity-80 cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto nook-scroll p-3 space-y-1.5">
          {remainingSlots <= 0 ? (
            <div className="p-6 text-center text-xs text-[var(--nook-text-muted)]">
              This friend call has reached the maximum of {MAX_FRIEND_CALL_PARTICIPANTS} participants.
            </div>
          ) : availableFriends.length === 0 ? (
            <div className="p-6 text-center space-y-1.5">
              <Users className="w-7 h-7 mx-auto text-[var(--nook-text-muted)] opacity-60" />
              <p className="text-sm font-semibold">No other friends available</p>
              <p className="text-xs text-[var(--nook-text-muted)]">
                Add more registered friends on Nook to invite them into your personal calls.
              </p>
            </div>
          ) : (
            availableFriends.map((friend) => {
              const isChecked = selected.has(friend.uid);
              const disabled = !isChecked && selected.size >= remainingSlots;
              return (
                <button
                  key={friend.uid}
                  type="button"
                  disabled={disabled || busy}
                  onClick={() => toggleSelect(friend.uid)}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-2xl border text-left transition-all cursor-pointer disabled:opacity-50 ${
                    isChecked
                      ? 'bg-[var(--nook-primary-soft)] border-[var(--nook-primary)]'
                      : 'bg-[var(--nook-surface-muted)]/60 border-[var(--nook-border)] hover:bg-[var(--nook-surface-muted)]'
                  }`}
                >
                  <div className="relative shrink-0">
                    <Avatar
                      name={friend.guestName}
                      themeIndex={friend.themeIndex}
                      photoDataUrl={friend.photoDataUrl}
                      size="sm"
                    />
                    {friend.isOnline ? (
                      <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-[var(--nook-surface)]" />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{friend.guestName}</p>
                    <p className="text-[11px] text-[var(--nook-text-muted)]">
                      {friend.isOnline ? 'Online · Ready to join' : 'Offline · Will ring when online'}
                    </p>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center border shrink-0 ${
                      isChecked
                        ? 'bg-[var(--nook-primary)] border-[var(--nook-primary)] text-[var(--nook-primary-fg)]'
                        : 'border-[var(--nook-border)] bg-[var(--nook-surface)]'
                    }`}
                  >
                    {isChecked ? <Check className="w-3.5 h-3.5" /> : null}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-3 border-t border-[var(--nook-border)] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={selected.size === 0 || busy}
            onClick={() => void onInvite(Array.from(selected))}
            className="h-9 px-4 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>
              {busy
                ? 'Inviting…'
                : selected.size > 0
                ? `Invite to Call (${selected.size})`
                : 'Invite to Call'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============================
 * Helper Video Player
 * ============================ */
const FriendStreamVideo: React.FC<{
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

/* ============================
 * Remote Friend Tile (with persistent audio, speaking detector, & tap-to-enlarge)
 * ============================ */
const RemoteFriendTile: React.FC<{
  participant: FriendCallParticipant;
  stream?: MediaStream;
  connStatus?: PeerConnStatus;
  speakerMuted: boolean;
  onEnlarge: (uid: string) => void;
  onManualReconnect: (remoteUid: string) => void;
}> = ({
  participant,
  stream,
  connStatus = 'connecting',
  speakerMuted,
  onEnlarge,
  onManualReconnect,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const remoteMicMuted = Boolean(participant.micMuted);
  const hasLiveVideoTrack = Boolean(
    stream && stream.getVideoTracks().some((t) => t.readyState === 'live')
  );
  const remoteVideoOpen = hasLiveVideoTrack && !participant.camOff;
  const remoteSpeaking = useSpeakingDetector(stream, remoteMicMuted);
  const speakingActive = remoteSpeaking && !remoteMicMuted;

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !stream || !remoteVideoOpen) return;
    if (videoEl.srcObject !== stream) {
      videoEl.srcObject = stream;
    }
    videoEl.muted = true;
    void videoEl.play().catch(() => {});
  }, [stream, remoteVideoOpen]);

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

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onEnlarge(participant.uid)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onEnlarge(participant.uid);
        }
      }}
      title={`Tap to enlarge ${participant.guestName}'s video window`}
      className={`relative aspect-[4/3] sm:aspect-video w-full min-h-[210px] sm:min-h-[240px] rounded-2xl overflow-hidden bg-neutral-950 border flex items-center justify-center cursor-pointer transition-all ${
        speakingActive
          ? 'border-emerald-400 ring-2 ring-emerald-400/85 shadow-[0_0_20px_rgba(16,185,129,0.34)]'
          : 'border-white/15 hover:border-white/35'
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
          className="w-full h-full object-contain"
        />
      ) : (
        <div className="flex flex-col items-center gap-2 text-white/85 px-3 text-center">
          <div className="relative">
            <div
              className={`rounded-full transition-all ${
                speakingActive
                  ? 'ring-4 ring-emerald-400/85 shadow-[0_0_18px_rgba(16,185,129,0.55)]'
                  : ''
              }`}
            >
              <Avatar
                name={participant.guestName}
                themeIndex={participant.themeIndex}
                photoDataUrl={participant.photoDataUrl}
                size="lg"
              />
            </div>
            {speakingActive ? (
              <span className="absolute -bottom-1 -right-1">
                <SpeakingMovingIcon size="md" />
              </span>
            ) : null}
          </div>
          <span className="text-xs text-white/75 inline-flex items-center gap-1.5">
            {stream ? (
              remoteMicMuted ? (
                <>
                  <MicOff className="w-3.5 h-3.5 text-red-400" />
                  Muted · Camera closed
                </>
              ) : speakingActive ? (
                <>
                  <SpeakingWaveBars className="text-emerald-400" />
                  <span className="text-emerald-300 font-medium">Speaking · Voice only</span>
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
        </div>
      )}

      {connStatus === 'reconnecting' || connStatus === 'failed' ? (
        <div className="absolute top-2 left-2 z-20 flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onManualReconnect(participant.uid);
            }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/90 text-neutral-950 text-[10px] font-bold cursor-pointer hover:bg-amber-400"
          >
            <RefreshCw className={`w-2.5 h-2.5 ${connStatus === 'reconnecting' ? 'animate-spin' : ''}`} />
            <span>{connStatus === 'reconnecting' ? 'Reconnecting' : 'Retry'}</span>
          </button>
        </div>
      ) : null}

      <VideoTileStatusOverlay
        name={participant.guestName}
        micMuted={remoteMicMuted}
        isSpeaking={remoteSpeaking}
        showVideoStatus={true}
        videoOpen={remoteVideoOpen}
      />
    </div>
  );
};

/* ============================
 * Multi-Friend Call Panel (Spacious Friends-Only Video/Voice Call Layout)
 * ============================ */
interface FriendCallPanelProps {
  call: FriendCall;
  currentUid: string;
  currentName: string;
  currentThemeIndex: number;
  currentPhoto?: string;
  initialVideoEnabled: boolean;
  friends: FriendSummary[];
  profilesByUid: Map<string, PublicProfile>;
  onLeave: () => void;
  onToast?: (msg: string) => void;
}

export const FriendCallPanel: React.FC<FriendCallPanelProps> = ({
  call,
  currentUid,
  currentName,
  currentThemeIndex,
  currentPhoto,
  initialVideoEnabled,
  friends,
  profilesByUid,
  onLeave,
  onToast,
}) => {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const reconnectTimersRef = useRef<Map<string, number>>(new Map());
  const handledSignalsRef = useRef<Set<string>>(new Set());
  const makingOfferRef = useRef<Set<string>>(new Set());
  const sessionStartedMsRef = useRef<number>(Date.now());
  const onLeaveRef = useRef(onLeave);
  onLeaveRef.current = onLeave;

  const [liveCall, setLiveCall] = useState<FriendCall>(call);
  const [participants, setParticipants] = useState<FriendCallParticipant[]>([]);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [peerStatuses, setPeerStatuses] = useState<Record<string, PeerConnStatus>>({});
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [camOff, setCamOff] = useState(!initialVideoEnabled);
  const [streamReady, setStreamReady] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [minimized, setMinimized] = useState(false);
  const [enlargedUid, setEnlargedUid] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [inviting, setInviting] = useState(false);

  const activeRemoteParticipants = participants.filter(
    (p) => p.uid !== currentUid && p.inCall
  );
  const activePeerIdsKey = activeRemoteParticipants.map((p) => p.uid).sort().join(',');

  // Pending invited friends who haven't joined or declined yet
  const participantByUid = new Map(participants.map((p) => [p.uid, p]));
  const pendingInvitedUids = (liveCall.invitedUids || []).filter((uid) => {
    if (uid === currentUid) return false;
    const p = participantByUid.get(uid);
    if (!p) return true;
    return !p.inCall && !p.declined;
  });

  const localSpeaking = useSpeakingDetector(localStream, micMuted);
  const localSpeakingActive = localSpeaking && !micMuted;
  const localVideoOpen = Boolean(
    localStream && localStream.getVideoTracks().some((t) => t.readyState === 'live') && !camOff && !mediaError
  );

  // Subscribe to FriendCall document
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'friendCalls', call.id),
      (snap) => {
        if (!snap.exists()) {
          onLeaveRef.current();
          return;
        }
        const data = snap.data() as FriendCall;
        setLiveCall(data);
        if (data.status === 'ended') {
          onLeaveRef.current();
        }
      },
      (err) => {
        if (!auth.currentUser) return;
        console.warn('Friend call doc listener error:', err);
        if ((err as { code?: string })?.code === 'permission-denied') {
          onLeaveRef.current();
        }
      }
    );
    return () => unsub();
  }, [call.id]);

  // Subscribe to participants subcollection
  useEffect(() => {
    const q = query(
      collection(db, 'friendCalls', call.id, 'participants'),
      where('callId', '==', call.id),
      limit(20)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setParticipants(snap.docs.map((d) => d.data() as FriendCallParticipant));
      },
      (err) => {
        if (!auth.currentUser) return;
        console.warn('Friend call participants listener error:', err);
      }
    );
    return () => unsub();
  }, [call.id]);

  // Escape closes enlarged view
  useEffect(() => {
    if (!enlargedUid) return;
    if (
      enlargedUid !== currentUid &&
      !activeRemoteParticipants.some((p) => p.uid === enlargedUid)
    ) {
      setEnlargedUid(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEnlargedUid(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enlargedUid, currentUid, activeRemoteParticipants]);

  // Screen wake lock during live call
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
        // Ignore unsupported wake lock
      }
    };
    void acquireLock();
    const onVisChange = () => {
      if (document.visibilityState === 'visible') void acquireLock();
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      void wakeLock?.release().catch(() => {});
    };
  }, [call.id]);

  const syncParticipantDoc = (inCall: boolean, nextMicMuted: boolean, nextCamOff: boolean) => {
    void setDoc(
      doc(db, 'friendCalls', call.id, 'participants', currentUid),
      {
        uid: currentUid,
        callId: call.id,
        guestName: currentName,
        themeIndex: currentThemeIndex,
        ...(currentPhoto ? { photoDataUrl: currentPhoto } : {}),
        inCall,
        micMuted: nextMicMuted,
        camOff: nextCamOff,
        declined: false,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    ).catch(() => {});
  };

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
      await setDoc(doc(db, 'friendCalls', call.id, 'signals', sigId), {
        id: sigId,
        callId: call.id,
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
      await applyFriendCallBitrateCap(pc, 500_000);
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
      void applyFriendCallBitrateCap(pc, 500_000);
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
        if (curPc.iceConnectionState === 'connected' || curPc.iceConnectionState === 'completed') {
          setPeerStatuses((prev) => ({ ...prev, [remoteUid]: 'connected' }));
          return;
        }
        if (currentUid < remoteUid) {
          void initiateOffer(remoteUid, curPc, true);
        }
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

  // Acquire local audio/video stream on mount
  useEffect(() => {
    let active = true;
    sessionStartedMsRef.current = Date.now();

    const initLocal = async () => {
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
        syncParticipantDoc(true, false, finalCamOff);
        setStreamReady(true);
      } catch (err) {
        setMediaError(
          err instanceof Error
            ? err.message
            : 'Microphone or camera permission is required to join the call.'
        );
      }
    };

    void initLocal();

    return () => {
      active = false;
      syncParticipantDoc(false, false, true);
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
  }, [call.id, initialVideoEnabled]);

  // Bind local video element cleanly
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el || !localStream || !localVideoOpen) return;
    if (el.srcObject !== localStream) {
      el.srcObject = localStream;
    }
    el.muted = true;
    void el.play().catch(() => {});
  }, [localStream, localVideoOpen, minimized]);

  // Sync peer connections with live activeRemoteParticipants
  useEffect(() => {
    if (!streamReady) return;
    const activeIds = new Set(activeRemoteParticipants.map((p) => p.uid));

    Array.from(peersRef.current.keys()).forEach((remoteUid) => {
      if (!activeIds.has(remoteUid)) {
        closePeer(remoteUid);
      }
    });

    activeRemoteParticipants.forEach((peer) => {
      if (currentUid < peer.uid && !peersRef.current.has(peer.uid)) {
        const pc = getOrCreatePeer(peer.uid);
        void initiateOffer(peer.uid, pc, false);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streamReady, activePeerIdsKey]);

  // Listen for live WebRTC signals
  useEffect(() => {
    if (!streamReady) return;
    const q = query(
      collection(db, 'friendCalls', call.id, 'signals'),
      where('callId', '==', call.id),
      where('toUid', '==', currentUid),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
      const docsSorted = [...snap.docs].sort(
        (a, b) =>
          ((a.data() as FriendCallSignal).createdAt?.toMillis?.() || Date.now()) -
          ((b.data() as FriendCallSignal).createdAt?.toMillis?.() || Date.now())
      );

      docsSorted.forEach((d) => {
        if (handledSignalsRef.current.has(d.id)) return;
        handledSignalsRef.current.add(d.id);
        const sig = d.data() as FriendCallSignal;

        const createdMs = sig.createdAt?.toMillis?.();
        if (createdMs && createdMs < sessionStartedMsRef.current - 15_000) {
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
              await applyFriendCallBitrateCap(pc, 500_000);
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
        console.warn('Friend call signals listener error:', err);
      }
    );

    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call.id, currentUid, streamReady]);

  const toggleMic = () => {
    if (!localStreamRef.current) return;
    const next = !micMuted;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setMicMuted(next);
    syncParticipantDoc(true, next, camOff);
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
      syncParticipantDoc(true, micMuted, next);
      return;
    }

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
      syncParticipantDoc(true, micMuted, false);

      peersRef.current.forEach((pc, remoteUid) => {
        pc.addTrack(videoTrack, localStreamRef.current!);
        void initiateOffer(remoteUid, pc, false);
      });
    } catch {
      setMediaError('Camera access was denied. Continuing with audio only.');
    }
  };

  const handleLeaveClick = async () => {
    syncParticipantDoc(false, micMuted, camOff);
    // If no other participant is actively in the call, close the friendCall session cleanly
    if (activeRemoteParticipants.length === 0) {
      await updateDoc(doc(db, 'friendCalls', call.id), {
        status: 'ended',
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    onLeave();
  };

  const handleInviteMoreFriends = async (friendUids: string[]) => {
    if (friendUids.length === 0) return;
    setInviting(true);
    try {
      await updateDoc(doc(db, 'friendCalls', call.id), {
        invitedUids: arrayUnion(...friendUids),
        updatedAt: serverTimestamp(),
      });
      setAddModalOpen(false);
      onToast?.(
        friendUids.length === 1
          ? 'Invited your friend to join the call.'
          : `Invited ${friendUids.length} friends to join the call.`
      );
    } catch {
      setMediaError('Could not invite friends right now. Please try again.');
    } finally {
      setInviting(false);
    }
  };

  const handleManualReconnect = (remoteUid: string) => {
    closePeer(remoteUid);
    const freshPc = getOrCreatePeer(remoteUid);
    void initiateOffer(remoteUid, freshPc, false);
  };

  const totalTiles = 1 + activeRemoteParticipants.length + pendingInvitedUids.length;
  const gridCols =
    totalTiles <= 1
      ? 'grid-cols-1 max-w-2xl'
      : totalTiles === 2
      ? 'grid-cols-1 sm:grid-cols-2 max-w-5xl'
      : totalTiles <= 4
      ? 'grid-cols-1 sm:grid-cols-2 max-w-5xl'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-w-6xl';

  // Enlarged Spotlight Data
  const enlargedPeer =
    enlargedUid && enlargedUid !== currentUid
      ? activeRemoteParticipants.find((p) => p.uid === enlargedUid) || null
      : null;
  const enlargedStream =
    enlargedUid === currentUid
      ? localStream
      : enlargedPeer
      ? remoteStreams[enlargedPeer.uid] || null
      : null;
  const enlargedMicMuted =
    enlargedUid === currentUid ? micMuted : Boolean(enlargedPeer?.micMuted);
  const enlargedVideoOpen =
    enlargedUid === currentUid
      ? localVideoOpen
      : Boolean(
          enlargedStream &&
            enlargedStream.getVideoTracks().some((t) => t.readyState === 'live') &&
            !enlargedPeer?.camOff
        );
  const enlargedSpeaking = useSpeakingDetector(
    enlargedUid ? enlargedStream : null,
    enlargedMicMuted
  );

  return (
    <>
      {/* Minimized Floating Bar (keeps audio + peer connections alive while chatting) */}
      {minimized ? (
        <div className="fixed bottom-4 right-4 z-[65] rounded-2xl bg-neutral-950/95 text-white border border-white/15 shadow-2xl px-3.5 py-2.5 flex items-center gap-2.5 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <div className="text-left">
              <p className="text-xs font-bold leading-tight">Friends Call</p>
              <p className="text-[10px] text-white/70">
                {1 + activeRemoteParticipants.length} in call
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleMic}
            className={`w-8 h-8 rounded-xl flex items-center justify-center border cursor-pointer ${
              micMuted ? 'bg-red-600 border-red-500' : 'bg-white/10 border-white/15'
            }`}
            title={micMuted ? 'Unmute mic' : 'Mute mic'}
          >
            {micMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="w-8 h-8 rounded-xl flex items-center justify-center bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] cursor-pointer"
            title="Add friends to call"
          >
            <UserPlus className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="h-8 px-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Open</span>
          </button>

          <button
            type="button"
            onClick={() => void handleLeaveClick()}
            className="w-8 h-8 rounded-xl bg-red-600 hover:bg-red-700 flex items-center justify-center cursor-pointer"
            title="Leave call"
          >
            <PhoneOff className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : null}

      {/* Main Friends Call Stage (hidden visually when minimized so audio tags stay mounted) */}
      <div
        className={`fixed inset-0 z-[60] bg-neutral-950/95 backdrop-blur-md text-white flex flex-col ${
          minimized ? 'pointer-events-none opacity-0 invisible' : ''
        }`}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              {liveCall.mode === 'video' ? (
                <Video className="w-4 h-4" />
              ) : (
                <Phone className="w-4 h-4" />
              )}
            </span>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-sm sm:text-base truncate">
                Friends {liveCall.mode === 'video' ? 'Video Call' : 'Voice Call'}
              </h2>
              <p className="text-[11px] text-white/65 truncate">
                {1 + activeRemoteParticipants.length} connected
                {pendingInvitedUids.length > 0 ? ` · ${pendingInvitedUids.length} ringing…` : ''}
                {' · '}Tap any window to enlarge
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="h-9 px-3 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
              title="Add more friends to this call"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Friends</span>
            </button>

            <button
              type="button"
              onClick={() => setMinimized(true)}
              className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              title="Minimize call to keep chatting"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Chat</span>
            </button>
          </div>
        </div>

        {mediaError ? (
          <div className="mx-4 mt-3 rounded-xl px-3.5 py-2.5 bg-red-500/20 border border-red-500/35 text-xs text-red-200 shrink-0">
            {mediaError}
          </div>
        ) : null}

        {/* Spacious Friends Video Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto nook-scroll p-3 sm:p-6 flex items-center justify-center">
          <div className={`grid ${gridCols} gap-3 w-full my-auto`}>
            {/* Local Friend Tile */}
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
              className={`relative aspect-[4/3] sm:aspect-video w-full min-h-[210px] sm:min-h-[240px] rounded-2xl overflow-hidden bg-neutral-950 border-2 flex items-center justify-center cursor-pointer transition-all ${
                localSpeakingActive
                  ? 'border-emerald-400 ring-2 ring-emerald-400/85 shadow-[0_0_20px_rgba(16,185,129,0.34)]'
                  : 'border-[var(--nook-primary)]'
              }`}
            >
              {localVideoOpen ? (
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-contain scale-x-[-1]"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-white/85 px-3 text-center">
                  <div className="relative">
                    <div
                      className={`rounded-full transition-all ${
                        localSpeakingActive
                          ? 'ring-4 ring-emerald-400/85 shadow-[0_0_18px_rgba(16,185,129,0.55)]'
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
                        <SpeakingWaveBars className="text-emerald-400" />
                        <span className="text-emerald-300 font-medium">Speaking · Voice only</span>
                      </>
                    ) : (
                      <>
                        <VideoOff className="w-3.5 h-3.5 text-white/60" />
                        Camera closed · Voice only
                      </>
                    )}
                  </span>
                </div>
              )}

              <VideoTileStatusOverlay
                name={`${currentName} (You)`}
                micMuted={micMuted}
                isSpeaking={localSpeaking}
                showVideoStatus={true}
                videoOpen={localVideoOpen}
              />
            </div>

            {/* Active Remote Friends */}
            {activeRemoteParticipants.map((p) => (
              <RemoteFriendTile
                key={p.uid}
                participant={p}
                stream={remoteStreams[p.uid]}
                connStatus={peerStatuses[p.uid]}
                speakerMuted={speakerMuted}
                onEnlarge={(uid) => setEnlargedUid(uid)}
                onManualReconnect={handleManualReconnect}
              />
            ))}

            {/* Ringing / Invited Friends */}
            {pendingInvitedUids.map((uid) => {
              const prof = profilesByUid.get(uid);
              const friendMatch = friends.find((f) => f.uid === uid);
              const name = prof?.guestName || friendMatch?.guestName || 'Friend';
              const themeIdx = prof?.themeIndex ?? friendMatch?.themeIndex ?? 0;
              const photo = prof?.photoDataUrl ?? friendMatch?.photoDataUrl;
              return (
                <div
                  key={uid}
                  className="relative aspect-[4/3] sm:aspect-video w-full min-h-[210px] sm:min-h-[240px] rounded-2xl overflow-hidden bg-neutral-900/90 border border-dashed border-white/20 flex flex-col items-center justify-center gap-2.5 text-white/80 px-3 text-center"
                >
                  <div className="relative">
                    <span className="absolute -inset-1.5 rounded-full bg-emerald-400/20 animate-ping" />
                    <Avatar name={name} themeIndex={themeIdx} photoDataUrl={photo} size="lg" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">{name}</p>
                    <p className="text-xs text-emerald-300 font-medium">Ringing friend…</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Call Controls */}
        <div className="px-4 py-3.5 border-t border-white/10 flex items-center justify-center gap-2.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={toggleMic}
            className={`h-11 px-4 rounded-2xl inline-flex items-center gap-2 text-xs font-bold border cursor-pointer ${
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
            className={`h-11 px-4 rounded-2xl inline-flex items-center gap-2 text-xs font-bold border cursor-pointer ${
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
            className={`w-11 h-11 rounded-2xl inline-flex items-center justify-center border cursor-pointer ${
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
            onClick={() => setAddModalOpen(true)}
            className="h-11 px-4 rounded-2xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-bold inline-flex items-center gap-2 hover:opacity-90 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Friends</span>
          </button>

          <button
            type="button"
            onClick={() => void handleLeaveClick()}
            className="h-11 px-5 rounded-2xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" />
            <span>Leave Call</span>
          </button>
        </div>
      </div>

      {/* Tap-to-Enlarge Fullscreen Spotlight Modal */}
      {enlargedUid && !minimized ? (
        <div className="fixed inset-0 z-[70] bg-neutral-950/98 backdrop-blur-md flex flex-col text-white">
          <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-white/10 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
              <span className="font-display font-bold text-sm sm:text-base truncate">
                {enlargedUid === currentUid
                  ? `${currentName} (You)`
                  : enlargedPeer?.guestName || 'Friend'}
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
              title="Close big view and return to friend call"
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
                  ? 'border-emerald-400 ring-2 ring-emerald-400/85'
                  : 'border-white/15'
              }`}
            >
              {enlargedStream && enlargedVideoOpen ? (
                <FriendStreamVideo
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
                            : enlargedPeer?.guestName || 'Friend'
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
                aria-label="Close big view"
              />

              <VideoTileStatusOverlay
                name={
                  enlargedUid === currentUid
                    ? `${currentName} (You)`
                    : enlargedPeer?.guestName || 'Friend'
                }
                micMuted={enlargedMicMuted}
                isSpeaking={enlargedSpeaking}
                showVideoStatus={true}
                videoOpen={enlargedVideoOpen}
                enlarged={true}
              />
            </div>
          </div>
        </div>
      ) : null}

      <AddFriendsToCallModal
        open={addModalOpen}
        friends={friends}
        existingUids={liveCall.invitedUids || [currentUid]}
        busy={inviting}
        onClose={() => setAddModalOpen(false)}
        onInvite={handleInviteMoreFriends}
      />
    </>
  );
};
