import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Lock,
  Mail,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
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
import { ProfilePhotoViewerModal } from './MessageModals';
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
  expandedCall: boolean;
  onToggleExpandCall: () => void;
  onCallEnded: () => void;
}

export const DirectCallPanel: React.FC<DirectCallPanelProps> = ({
  chatId,
  call,
  currentUid,
  otherName,
  otherThemeIndex,
  otherPhoto,
  expandedCall,
  onToggleExpandCall,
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
  const [mobileCompact, setMobileCompact] = useState(true);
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

  const isVideoActive = liveCall.mode === 'video' && (liveCall.status === 'connected' || isCaller);

  return (
    <section
      className={`flex flex-col bg-[var(--nook-surface)] border-b border-[var(--nook-border)] shrink-0 ${
        isVideoActive
          ? expandedCall
            ? 'w-full flex-1 lg:border-b-0'
            : 'w-full lg:w-[48%] xl:w-[54%] lg:h-full lg:border-b-0 lg:border-r'
          : 'w-full'
      }`}
    >
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-[var(--nook-border)] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Avatar name={otherName} themeIndex={otherThemeIndex} photoDataUrl={otherPhoto} size="sm" />
          <div className="min-w-0">
            <p className="font-display font-bold text-sm truncate">{otherName}</p>
            <p className="text-xs text-[var(--nook-text-muted)] flex items-center gap-1 truncate">
              {liveCall.status === 'ringing' ? (
                <>
                  <PhoneIncoming className="w-3 h-3 text-[var(--nook-primary)] shrink-0" />
                  {isCaller ? `Calling (${liveCall.mode})…` : `Incoming ${liveCall.mode} call`}
                </>
              ) : (
                `Connected · ${liveCall.mode === 'video' ? 'Video' : 'Voice'} Call`
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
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
                <>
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
                  <button
                    type="button"
                    onClick={() => setMobileCompact((c) => !c)}
                    className="lg:hidden w-9 h-9 rounded-xl flex items-center justify-center bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] cursor-pointer"
                    title={mobileCompact ? 'Expand video' : 'Minimize video'}
                  >
                    {mobileCompact ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={onToggleExpandCall}
                    className="hidden lg:inline-flex items-center gap-1.5 px-2.5 h-9 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold hover:opacity-85 cursor-pointer"
                  >
                    {expandedCall ? (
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
                </>
              ) : null}
              <button
                type="button"
                onClick={() => void handleEndOrDecline('ended')}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">End</span>
              </button>
            </>
          )}
        </div>
      </div>

      {error ? (
        <p className="px-4 pt-2 text-xs text-red-600 dark:text-red-400">{error}</p>
      ) : null}

      {isVideoActive ? (
        <div
          className={`p-3 lg:flex-1 lg:min-h-0 lg:flex lg:items-center lg:justify-center ${
            mobileCompact ? 'max-h-36 lg:max-h-none' : ''
          }`}
        >
          <div
            className={`grid gap-2.5 w-full ${
              expandedCall
                ? 'grid-cols-1 sm:grid-cols-2 max-w-5xl'
                : mobileCompact
                ? 'grid-cols-2 lg:grid-cols-1'
                : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-1'
            }`}
          >
            <div
              className={`relative rounded-2xl overflow-hidden bg-neutral-900 border border-[var(--nook-border)] ${
                mobileCompact ? 'h-28 lg:h-auto lg:aspect-video' : 'aspect-video'
              }`}
            >
              <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
              <span className="absolute bottom-2 left-2 px-2.5 py-0.5 rounded-full bg-black/65 text-white text-[11px] font-medium">
                {otherName}
              </span>
            </div>
            <div
              className={`relative rounded-2xl overflow-hidden bg-neutral-900 border border-[var(--nook-primary)] ${
                mobileCompact ? 'h-28 lg:h-auto lg:aspect-video' : 'aspect-video'
              }`}
            >
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover scale-x-[-1]"
              />
              <span className="absolute bottom-2 left-2 px-2.5 py-0.5 rounded-full bg-black/65 text-white text-[11px] font-medium">
                You
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </section>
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
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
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
  sidebarCollapsed,
  onToggleSidebar,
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
  const [expandedCall, setExpandedCall] = useState(false);
  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);
  const isReq = chat.requesterUid === profile.uid;
  const other = {
    uid: isReq ? chat.recipientUid : chat.requesterUid,
    guestName: isReq ? chat.recipientName : chat.requesterName,
    themeIndex: isReq ? chat.recipientThemeIndex : chat.requesterThemeIndex,
    photoDataUrl: isReq ? chat.recipientPhoto : chat.requesterPhoto,
  };

  const isVideoCall = activeCall?.mode === 'video';

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 bg-[var(--nook-bg)]">
      {/* Sleek Responsive WhatsApp-Style Header */}
      <div className="border-b border-[var(--nook-border)] bg-[var(--nook-surface)] px-2.5 sm:px-5 py-2 sm:py-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="hidden lg:inline-flex w-9 h-9 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] items-center justify-center hover:opacity-85 cursor-pointer shrink-0"
            title={sidebarCollapsed ? 'Show rooms sidebar' : 'Expand chat window'}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onBackToRooms}
            className="w-8 h-8 sm:w-9 sm:h-9 lg:w-auto lg:px-2.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold inline-flex items-center justify-center gap-1 hover:opacity-85 cursor-pointer shrink-0"
            title="Back to Rooms"
          >
            <ArrowLeft className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
            <span className="hidden lg:inline">Rooms</span>
          </button>

          <button
            type="button"
            onClick={() => setPhotoViewerOpen(true)}
            className="rounded-full cursor-pointer shrink-0 focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
            title={`View ${other.guestName}'s photo`}
            aria-label={`View ${other.guestName}'s photo`}
          >
            <Avatar
              name={other.guestName}
              themeIndex={other.themeIndex}
              photoDataUrl={other.photoDataUrl}
              size="sm"
            />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="font-display font-bold text-sm sm:text-base truncate leading-tight">
                {other.guestName}
              </h2>
              <span className="hidden sm:inline-flex items-center gap-1 text-xs text-[var(--nook-primary)] shrink-0">
                <Lock className="w-3 h-3" />
                Private
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-[var(--nook-text-muted)] flex items-center gap-1 truncate">
              <Clock className="w-3 h-3 shrink-0" />
              24h auto-delete
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            disabled={Boolean(activeCall)}
            onClick={() => onStartCall('audio')}
            className="w-8 h-8 sm:w-auto sm:h-9 sm:px-3 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-85 disabled:opacity-50 cursor-pointer"
            title="Voice Call"
            aria-label="Voice Call"
          >
            <Phone className="w-4 h-4 text-[var(--nook-primary)]" />
            <span className="hidden sm:inline">Voice</span>
          </button>
          <button
            type="button"
            disabled={Boolean(activeCall)}
            onClick={() => onStartCall('video')}
            className="w-8 h-8 sm:w-auto sm:h-9 sm:px-3 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-85 disabled:opacity-50 cursor-pointer"
            title="Video Call"
            aria-label="Video Call"
          >
            <Video className="w-4 h-4 text-[var(--nook-primary)]" />
            <span className="hidden sm:inline">Video</span>
          </button>
          <button
            type="button"
            onClick={() => onBlockUser({ uid: other.uid, guestName: other.guestName })}
            className="w-8 h-8 sm:w-auto sm:h-9 sm:px-3 rounded-xl bg-red-500/10 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center justify-center gap-1 hover:bg-red-500/15 cursor-pointer"
            title="Block User"
            aria-label="Block User"
          >
            <Ban className="w-4 h-4" />
            <span className="hidden sm:inline">Block</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace: Side-by-Side on Desktop during Video Call */}
      <div
        className={`flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden ${
          isVideoCall ? 'lg:flex-row' : ''
        }`}
      >
        {activeCall ? (
          <DirectCallPanel
            chatId={chat.id}
            call={activeCall}
            currentUid={profile.uid}
            otherName={other.guestName}
            otherThemeIndex={other.themeIndex}
            otherPhoto={other.photoDataUrl}
            expandedCall={expandedCall}
            onToggleExpandCall={() => setExpandedCall((v) => !v)}
            onCallEnded={() => {
              setExpandedCall(false);
              onClearCall();
            }}
          />
        ) : null}

        <div
          className={`flex-1 flex flex-col min-h-0 min-w-0 ${
            isVideoCall && expandedCall ? 'lg:hidden' : ''
          }`}
        >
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
      </div>

      <ProfilePhotoViewerModal
        isOpen={photoViewerOpen}
        guestName={other.guestName}
        themeIndex={other.themeIndex}
        photoDataUrl={other.photoDataUrl}
        onClose={() => setPhotoViewerOpen(false)}
      />
    </div>
  );
};
