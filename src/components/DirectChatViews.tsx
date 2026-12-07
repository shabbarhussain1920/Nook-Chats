import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  Clock,
  Lock,
  Mail,
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import {
  arrayUnion,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  ChatMessage,
  CustomSticker,
  DirectCall,
  DirectChat,
  MessageType,
  PublicProfile,
  ReplyPayload,
  StickerKind,
  StickerPayload,
  StickerShape,
} from '../types/nook';
import { Avatar } from './Avatar';
import { MessageStream } from './MessageStream';

/* ============================
 * Direct Chats Inbox Modal
 * ============================ */
interface DirectInboxModalProps {
  isOpen: boolean;
  currentUid: string;
  chats: DirectChat[];
  blockedUids: Set<string>;
  onClose: () => void;
  onAcceptRequest: (chat: DirectChat) => Promise<void>;
  onDeclineRequest: (chat: DirectChat) => Promise<void>;
  onOpenChat: (chat: DirectChat) => void;
}

export const DirectInboxModal: React.FC<DirectInboxModalProps> = ({
  isOpen,
  currentUid,
  chats,
  blockedUids,
  onClose,
  onAcceptRequest,
  onDeclineRequest,
  onOpenChat,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!isOpen) return null;

  const visibleChats = chats.filter((c) => {
    const otherUid = c.participants.find((id) => id !== currentUid);
    return otherUid && !blockedUids.has(otherUid);
  });

  const incoming = visibleChats.filter(
    (c) => c.status === 'pending' && c.recipientUid === currentUid
  );
  const active = visibleChats.filter((c) => c.status === 'active');
  const sent = visibleChats.filter(
    (c) => c.status === 'pending' && c.requesterUid === currentUid
  );

  const getOther = (c: DirectChat) => {
    const isReq = c.requesterUid === currentUid;
    return {
      uid: isReq ? c.recipientUid : c.requesterUid,
      name: isReq ? c.recipientName : c.requesterName,
      themeIndex: isReq ? c.recipientThemeIndex : c.requesterThemeIndex,
      photo: isReq ? c.recipientPhoto : c.requesterPhoto,
    };
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
      <div className="w-full max-w-md max-h-[84dvh] flex flex-col rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--nook-border)]">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-[var(--nook-primary)]" />
            <h2 className="font-display font-bold text-base">Direct Chats Inbox</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer"
            aria-label="Close inbox"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto nook-scroll space-y-5">
          {/* Incoming Requests */}
          <section className="space-y-2">
            <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-[var(--nook-text-muted)]">
              Incoming requests ({incoming.length})
            </h3>
            {incoming.length === 0 ? (
              <p className="px-2 text-xs text-[var(--nook-text-muted)]">No pending requests.</p>
            ) : (
              incoming.map((chat) => {
                const other = getOther(chat);
                return (
                  <div
                    key={chat.id}
                    className="rounded-2xl p-3 bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        name={other.name}
                        themeIndex={other.themeIndex}
                        photoDataUrl={other.photo}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{other.name}</p>
                        <p className="text-[11px] text-[var(--nook-text-muted)]">
                          Wants a 1-to-1 private chat
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === chat.id}
                        onClick={async () => {
                          setBusyId(chat.id);
                          try {
                            await onAcceptRequest(chat);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold cursor-pointer"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={busyId === chat.id}
                        onClick={async () => {
                          setBusyId(chat.id);
                          try {
                            await onDeclineRequest(chat);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-xl border border-[var(--nook-border)] text-xs font-semibold hover:bg-red-500/10 text-red-600 dark:text-red-400 cursor-pointer"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </section>

          {/* Active Chats */}
          <section className="space-y-2">
            <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-[var(--nook-text-muted)]">
              Active 1-to-1 chats ({active.length})
            </h3>
            {active.length === 0 ? (
              <p className="px-2 text-xs text-[var(--nook-text-muted)]">
                No active private chats yet. Tap any guest’s name in a room to request one.
              </p>
            ) : (
              active.map((chat) => {
                const other = getOther(chat);
                return (
                  <button
                    key={chat.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenChat(chat);
                    }}
                    className="w-full text-left rounded-2xl p-3 bg-[var(--nook-surface-muted)] hover:opacity-90 border border-[var(--nook-border)] flex items-center gap-3 cursor-pointer"
                  >
                    <Avatar
                      name={other.name}
                      themeIndex={other.themeIndex}
                      photoDataUrl={other.photo}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">{other.name}</p>
                      <p className="text-xs text-[var(--nook-text-muted)] truncate">
                        {chat.lastMessageText || 'Private 1-to-1 room ready'}
                      </p>
                    </div>
                    <Lock className="w-3.5 h-3.5 text-[var(--nook-primary)] shrink-0" />
                  </button>
                );
              })
            )}
          </section>

          {/* Sent Requests */}
          {sent.length > 0 ? (
            <section className="space-y-2">
              <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-[var(--nook-text-muted)]">
                Sent requests ({sent.length})
              </h3>
              {sent.map((chat) => {
                const other = getOther(chat);
                return (
                  <div
                    key={chat.id}
                    className="rounded-2xl p-3 bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] flex items-center justify-between gap-3 opacity-80"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        name={other.name}
                        themeIndex={other.themeIndex}
                        photoDataUrl={other.photo}
                        size="sm"
                      />
                      <span className="text-sm font-medium truncate">{other.name}</span>
                    </div>
                    <span className="text-[11px] font-medium text-[var(--nook-text-muted)] shrink-0">
                      Pending
                    </span>
                  </div>
                );
              })}
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
};

/* ============================
 * 1-to-1 WebRTC Call Panel
 * ============================ */
const ICE_SERVERS: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

interface DirectCallPanelProps {
  chatId: string;
  call: DirectCall;
  currentUid: string;
  otherName: string;
  otherThemeIndex: number;
  otherPhoto?: string;
  onCallEnded: () => void;
}

export const DirectCallPanel: React.FC<DirectCallPanelProps> = ({
  chatId,
  call,
  currentUid,
  otherName,
  otherThemeIndex,
  otherPhoto,
  onCallEnded,
}) => {
  const isCaller = call.callerUid === currentUid;
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const addedCandidatesRef = useRef<Set<string>>(new Set());

  const [liveCall, setLiveCall] = useState<DirectCall>(call);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(call.mode === 'audio');
  const [error, setError] = useState<string | null>(null);

  const cleanup = () => {
    pcRef.current?.close();
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
  };

  useEffect(() => {
    const callRef = doc(db, 'directChats', chatId, 'calls', call.id);
    const unsub = onSnapshot(callRef, async (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as DirectCall;
      setLiveCall(data);

      if (data.status === 'ended' || data.status === 'declined') {
        cleanup();
        onCallEnded();
        return;
      }

      const pc = pcRef.current;
      if (!pc) return;

      if (isCaller && data.answer && !pc.currentRemoteDescription) {
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(JSON.parse(data.answer)));
        } catch {
          // Ignore duplicate remote desc
        }
      }

      const remoteCandidates = isCaller ? data.calleeCandidates || [] : data.callerCandidates || [];
      for (const raw of remoteCandidates) {
        if (addedCandidatesRef.current.has(raw)) continue;
        addedCandidatesRef.current.add(raw);
        try {
          await pc.addIceCandidate(new RTCIceCandidate(JSON.parse(raw)));
        } catch {
          // Ignore candidate race
        }
      }
    });

    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId, call.id]);

  // Caller sets up RTCPeerConnection + offer on mount
  useEffect(() => {
    if (!isCaller) return;
    let active = true;

    const startCaller = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: call.mode === 'video',
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current && call.mode === 'video') {
          localVideoRef.current.srcObject = stream;
        }

        const pc = new RTCPeerConnection(ICE_SERVERS);
        pcRef.current = pc;
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));

        pc.ontrack = (ev) => {
          const [remoteStream] = ev.streams;
          if (!remoteStream) return;
          if (remoteVideoRef.current && call.mode === 'video') {
            remoteVideoRef.current.srcObject = remoteStream;
          }
          if (remoteAudioRef.current) {
            remoteAudioRef.current.srcObject = remoteStream;
          }
        };

        pc.onicecandidate = (ev) => {
          if (ev.candidate) {
            void updateDoc(doc(db, 'directChats', chatId, 'calls', call.id), {
              callerCandidates: arrayUnion(JSON.stringify(ev.candidate.toJSON())),
              updatedAt: serverTimestamp(),
            });
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await setDoc(doc(db, 'directChats', chatId, 'calls', call.id), {
          ...call,
          offer: JSON.stringify(offer),
          callerCandidates: [],
          calleeCandidates: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Microphone/camera access denied.');
      }
    };

    void startCaller();
    return () => {
      active = false;
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId, call.id]);

  const handleAnswer = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: liveCall.mode === 'video',
      });
      localStreamRef.current = stream;
      if (localVideoRef.current && liveCall.mode === 'video') {
        localVideoRef.current.srcObject = stream;
      }

      const pc = new RTCPeerConnection(ICE_SERVERS);
      pcRef.current = pc;
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));

      pc.ontrack = (ev) => {
        const [remoteStream] = ev.streams;
        if (!remoteStream) return;
        if (remoteVideoRef.current && liveCall.mode === 'video') {
          remoteVideoRef.current.srcObject = remoteStream;
        }
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = remoteStream;
        }
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          void updateDoc(doc(db, 'directChats', chatId, 'calls', call.id), {
            calleeCandidates: arrayUnion(JSON.stringify(ev.candidate.toJSON())),
            updatedAt: serverTimestamp(),
          });
        }
      };

      if (liveCall.offer) {
        await pc.setRemoteDescription(new RTCSessionDescription(JSON.parse(liveCall.offer)));
      }
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      await updateDoc(doc(db, 'directChats', chatId, 'calls', call.id), {
        status: 'connected',
        answer: JSON.stringify(answer),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not answer call.');
    }
  };

  const handleEndOrDecline = async (status: 'ended' | 'declined') => {
    cleanup();
    try {
      await updateDoc(doc(db, 'directChats', chatId, 'calls', call.id), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore if already closed
    }
    onCallEnded();
  };

  const toggleMic = () => {
    const next = !micMuted;
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setMicMuted(next);
  };

  const toggleCam = () => {
    const next = !camOff;
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
    setCamOff(next);
  };

  return (
    <div className="border-b border-[var(--nook-border)] bg-[var(--nook-surface)] p-4 space-y-3">
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar name={otherName} themeIndex={otherThemeIndex} photoDataUrl={otherPhoto} size="sm" />
          <div className="min-w-0">
            <p className="font-display font-bold text-sm truncate">{otherName}</p>
            <p className="text-xs text-[var(--nook-text-muted)] flex items-center gap-1">
              {liveCall.status === 'ringing' ? (
                <>
                  <PhoneIncoming className="w-3 h-3 text-[var(--nook-primary)]" />
                  {isCaller ? `Calling (${liveCall.mode})…` : `Incoming ${liveCall.mode} call`}
                </>
              ) : (
                `Connected · ${liveCall.mode === 'video' ? 'Video' : 'Voice'} Call`
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isCaller && liveCall.status === 'ringing' ? (
            <>
              <button
                type="button"
                onClick={() => void handleAnswer()}
                className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Answer
              </button>
              <button
                type="button"
                onClick={() => void handleEndOrDecline('declined')}
                className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                Decline
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={toggleMic}
                className={`w-9 h-9 rounded-xl flex items-center justify-center border cursor-pointer ${
                  micMuted
                    ? 'bg-red-500/15 border-red-500/30 text-red-600 dark:text-red-300'
                    : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)]'
                }`}
                aria-label={micMuted ? 'Unmute' : 'Mute'}
              >
                {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              {liveCall.mode === 'video' ? (
                <button
                  type="button"
                  onClick={toggleCam}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center border cursor-pointer ${
                    camOff
                      ? 'bg-red-500/15 border-red-500/30 text-red-600 dark:text-red-300'
                      : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)]'
                  }`}
                  aria-label={camOff ? 'Turn camera on' : 'Turn camera off'}
                >
                  {camOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void handleEndOrDecline('ended')}
                className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                End
              </button>
            </>
          )}
        </div>
      </div>

      {error ? (
        <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
      ) : null}

      {liveCall.mode === 'video' && (liveCall.status === 'connected' || isCaller) ? (
        <div className="grid grid-cols-2 gap-2.5">
          <div className="relative aspect-video rounded-2xl overflow-hidden bg-neutral-900">
            <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
            <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px]">
              {otherName}
            </span>
          </div>
          <div className="relative aspect-video rounded-2xl overflow-hidden bg-neutral-900">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover scale-x-[-1]"
            />
            <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px]">
              You
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
};

/* ============================
 * 1-to-1 Direct Chat View
 * ============================ */
interface DirectChatViewProps {
  chat: DirectChat;
  profile: PublicProfile;
  messages: ChatMessage[];
  activeCall: DirectCall | null;
  blockedUids: Set<string>;
  customStickers: CustomSticker[];
  onBackToRooms: () => void;
  onBlockUser: (person: { uid: string; guestName: string }) => void;
  onStartCall: (mode: 'audio' | 'video') => void;
  onClearCall: () => void;
  onSendMessage: (payload: {
    type: MessageType;
    text?: string;
    mediaUrl?: string;
    mediaDurationSec?: number;
    gifId?: string;
    sticker?: StickerPayload;
    replyTo?: ReplyPayload;
  }) => Promise<void>;
  onToggleReaction: (message: ChatMessage, emoji: string) => Promise<void>;
  onDeleteMessage: (message: ChatMessage) => Promise<void>;
  onCreateCustomSticker: (data: {
    kind: StickerKind;
    shape: StickerShape;
    label: string;
    colorHex: string;
    imageDataUrl?: string;
  }) => Promise<void>;
  onDeleteCustomSticker: (id: string) => Promise<void>;
}

export const DirectChatView: React.FC<DirectChatViewProps> = ({
  chat,
  profile,
  messages,
  activeCall,
  blockedUids,
  customStickers,
  onBackToRooms,
  onBlockUser,
  onStartCall,
  onClearCall,
  onSendMessage,
  onToggleReaction,
  onDeleteMessage,
  onCreateCustomSticker,
  onDeleteCustomSticker,
}) => {
  const isReq = chat.requesterUid === profile.uid;
  const other = {
    uid: isReq ? chat.recipientUid : chat.requesterUid,
    guestName: isReq ? chat.recipientName : chat.requesterName,
    themeIndex: isReq ? chat.recipientThemeIndex : chat.requesterThemeIndex,
    photoDataUrl: isReq ? chat.recipientPhoto : chat.requesterPhoto,
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 bg-[var(--nook-bg)]">
      {/* Header */}
      <div className="border-b border-[var(--nook-border)] bg-[var(--nook-surface)] px-3 sm:px-6 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3 shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 basis-[200px]">
          <button
            type="button"
            onClick={onBackToRooms}
            className="h-8 px-2.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold inline-flex items-center gap-1 hover:opacity-85 cursor-pointer shrink-0"
            title="Back to Rooms"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Back to Rooms</span>
            <span className="sm:hidden">Rooms</span>
          </button>

          <Avatar
            name={other.guestName}
            themeIndex={other.themeIndex}
            photoDataUrl={other.photoDataUrl}
            size="sm"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display font-bold text-sm sm:text-base truncate">
                {other.guestName}
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--nook-primary-soft)] text-[var(--nook-primary)] text-[10px] font-semibold shrink-0">
                <Lock className="w-2.5 h-2.5" />
                Private 1-to-1
              </span>
            </div>
            <p className="text-[11px] text-[var(--nook-text-muted)] flex items-center gap-1 truncate">
              <Clock className="w-3 h-3 shrink-0" />
              Messages auto-delete after 24h
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={Boolean(activeCall)}
            onClick={() => onStartCall('audio')}
            className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-85 disabled:opacity-50 cursor-pointer"
            title="Voice Call"
          >
            <Phone className="w-3.5 h-3.5 text-[var(--nook-primary)]" />
            <span className="hidden sm:inline">Voice</span>
          </button>
          <button
            type="button"
            disabled={Boolean(activeCall)}
            onClick={() => onStartCall('video')}
            className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-85 disabled:opacity-50 cursor-pointer"
            title="Video Call"
          >
            <Video className="w-3.5 h-3.5 text-[var(--nook-primary)]" />
            <span className="hidden sm:inline">Video</span>
          </button>
          <button
            type="button"
            onClick={() => onBlockUser({ uid: other.uid, guestName: other.guestName })}
            className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl bg-red-500/10 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1 hover:bg-red-500/15 cursor-pointer"
            title="Block User"
          >
            <Ban className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Block</span>
          </button>
        </div>
      </div>

      {activeCall ? (
        <DirectCallPanel
          chatId={chat.id}
          call={activeCall}
          currentUid={profile.uid}
          otherName={other.guestName}
          otherThemeIndex={other.themeIndex}
          otherPhoto={other.photoDataUrl}
          onCallEnded={onClearCall}
        />
      ) : null}

      <MessageStream
        messages={messages}
        currentUid={profile.uid}
        currentUserIsRegistered={profile.isRegistered}
        isRoomMode={false}
        isGlobalAdmin={false}
        blockedUids={blockedUids}
        customStickers={customStickers}
        onSendMessage={onSendMessage}
        onToggleReaction={onToggleReaction}
        onDeleteMessage={onDeleteMessage}
        onCreateCustomSticker={onCreateCustomSticker}
        onDeleteCustomSticker={onDeleteCustomSticker}
      />
    </div>
  );
};
