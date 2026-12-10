import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Camera,
  Check,
  CheckCheck,
  CornerUpLeft,
  Flag,
  ImagePlus,
  Mic,
  MoreHorizontal,
  Paperclip,
  Pause,
  Play,
  Send,
  Shield,
  Smile,
  Trash2,
  UserMinus,
  UserPlus,
  VolumeX,
  X,
} from 'lucide-react';
import { BUILTIN_GIFS } from '../constants/rooms';
import { GLOBAL_ADMIN_EMAIL, QUICK_REACTIONS } from '../constants/themes';
import {
  ChatMessage,
  CustomSticker,
  MessageType,
  ReplyPayload,
  RoomMute,
  StickerKind,
  StickerPayload,
  StickerShape,
} from '../types/nook';
import {
  compressImageFile,
  formatAudioClock,
  pickSupportedAudioMimeType,
  prepareAudioBlobForChat,
  prepareVideoFileForChat,
} from '../utils/media';
import { formatRemainingTime } from '../utils/names';
import { Avatar } from './Avatar';
import { CameraCaptureModal } from './CameraCaptureModal';
import { ImageLightboxModal, VideoPlayerModal } from './MessageModals';
import { StickerGraphic, StickersGifsModal } from './StickersGifsModal';
import { VoiceMessageBubble } from './VoiceMessageBubble';

interface MessageStreamProps {
  messages: ChatMessage[];
  currentUid: string;
  currentUserIsRegistered: boolean;
  isRoomMode: boolean;
  roomHostUid?: string;
  isGlobalAdmin: boolean;
  blockedUids: Set<string>;
  searchQuery?: string;
  showSystemNotices?: boolean;
  icebreakers?: [string, string, string];
  activeMute?: RoomMute | null;
  customStickers: CustomSticker[];
  onSendMessage: (payload: {
    type: MessageType;
    text?: string;
    mediaUrl?: string;
    mediaDurationSec?: number;
    gifId?: string;
    sticker?: StickerPayload;
    replyTo?: ReplyPayload;
  }) => Promise<void>;
  onTypingChange?: (isTyping: boolean) => void;
  onToggleReaction: (message: ChatMessage, emoji: string) => Promise<void>;
  onDeleteMessage: (message: ChatMessage) => Promise<void>;
  onSelectPerson?: (person: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
    isRegistered: boolean;
  }) => void;
  onRequestDirectChat?: (person: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
  }) => Promise<void>;
  onFriendAction?: (person: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
    isRegistered: boolean;
  }) => Promise<void>;
  onUpgradeGoogle?: () => void;
  onReportMessage?: (message: ChatMessage) => void;
  onBlockUser?: (person: { uid: string; guestName: string }) => void;
  onMuteUser?: (person: { uid: string; guestName: string }) => void;
  onCreateCustomSticker: (data: {
    kind: StickerKind;
    shape: StickerShape;
    label: string;
    colorHex: string;
    imageDataUrl?: string;
  }) => Promise<void>;
  onDeleteCustomSticker: (id: string) => Promise<void>;
}

function formatDayLabel(date: Date): string {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfMsg = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfMsg) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function highlightText(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={idx} className="bg-amber-300/70 text-neutral-900 rounded px-0.5">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

export const MessageStream: React.FC<MessageStreamProps> = ({
  messages,
  currentUid,
  currentUserIsRegistered,
  isRoomMode,
  roomHostUid,
  isGlobalAdmin,
  blockedUids,
  searchQuery = '',
  showSystemNotices = true,
  icebreakers,
  activeMute,
  customStickers,
  onSendMessage,
  onTypingChange,
  onToggleReaction,
  onDeleteMessage,
  onSelectPerson,
  onRequestDirectChat,
  onFriendAction,
  onUpgradeGoogle,
  onReportMessage,
  onBlockUser,
  onMuteUser,
  onCreateCustomSticker,
  onDeleteCustomSticker,
}) => {
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ReplyPayload | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  const [stickersOpen, setStickersOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [videoModal, setVideoModal] = useState<{ url: string; senderName: string } | null>(null);
  const [imageModal, setImageModal] = useState<{
    url: string;
    senderName: string;
    caption?: string;
  } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Voice Note Recording State (WhatsApp-style)
  const [recordingState, setRecordingState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [recordingSec, setRecordingSec] = useState(0);
  const [meterBars, setMeterBars] = useState<number[]>(() => Array(16).fill(22));
  const [canPauseAudio, setCanPauseAudio] = useState(false);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const openMenuRef = useRef<HTMLDivElement | null>(null);
  const attachMenuRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const hasScrolledInitiallyRef = useRef(false);
  const typingTimeoutRef = useRef<number | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const recordChunksRef = useRef<BlobPart[]>([]);
  const recordBytesRef = useRef(0);
  const recordMimeRef = useRef('');
  const recordActionRef = useRef<'send' | 'cancel'>('send');
  const recordElapsedMsRef = useRef(0);
  const recordLastTickRef = useRef(0);
  const recordTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const micPressStartRef = useRef<number>(0);
  const micHoldingRef = useRef<boolean>(false);
  const replyToRef = useRef<ReplyPayload | null>(null);
  replyToRef.current = replyTo;

  const canModerate = isGlobalAdmin || (Boolean(roomHostUid) && roomHostUid === currentUid);

  // Live countdown tick when muted
  useEffect(() => {
    if (!activeMute) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeMute]);

  const muteUntilMs = activeMute?.mutedUntil?.toMillis ? activeMute.mutedUntil.toMillis() : 0;
  const isCurrentlyMuted = Boolean(activeMute && muteUntilMs > nowMs);

  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return messages.filter((msg) => {
      if (msg.type === 'system' && !showSystemNotices) return false;
      if (blockedUids.has(msg.senderUid)) return false;
      if (msg.expiresAt && msg.expiresAt.toMillis() < nowMs) return false;
      if (!q) return true;
      const inText = (msg.text || '').toLowerCase().includes(q);
      const inSender = msg.senderName.toLowerCase().includes(q);
      const inSticker = (msg.sticker?.label || '').toLowerCase().includes(q);
      return inText || inSender || inSticker;
    });
  }, [messages, blockedUids, searchQuery, showSystemNotices, nowMs]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      const behavior: ScrollBehavior = hasScrolledInitiallyRef.current ? 'smooth' : 'auto';
      bottomRef.current?.scrollIntoView({ behavior });
      if (visibleMessages.length > 0) {
        hasScrolledInitiallyRef.current = true;
      }
    }
  }, [visibleMessages.length, searchQuery]);

  // Keep opened message actions popover visible below the message and dismiss on Escape or outside click
  useEffect(() => {
    if (!openMenuId) return;
    const rafId = window.requestAnimationFrame(() => {
      openMenuRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (openMenuRef.current?.contains(target)) return;
      if (target?.closest('[data-message-menu-trigger="true"]')) return;
      setOpenMenuId(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [openMenuId]);

  // Dismiss WhatsApp attachment tray on Escape or outside click
  useEffect(() => {
    if (!attachMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAttachMenuOpen(false);
    };
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (attachMenuRef.current?.contains(target)) return;
      if (target?.closest('[data-attach-trigger="true"]')) return;
      setAttachMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [attachMenuOpen]);

  // Auto-size textarea smoothly up to ~4 lines
  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [draft]);

  const cleanupAudioRecordingResources = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (analyserRafRef.current) {
      window.cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (recordStreamRef.current) {
      recordStreamRef.current.getTracks().forEach((t) => t.stop());
      recordStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    recordChunksRef.current = [];
    recordBytesRef.current = 0;
    recordElapsedMsRef.current = 0;
    micHoldingRef.current = false;
    setRecordingState('idle');
    setRecordingSec(0);
    setMeterBars(Array(16).fill(22));
  };

  // Handle hold-to-record release even after composer switches into active recording bar
  useEffect(() => {
    const handleWindowPointerUp = () => {
      if (!micHoldingRef.current) return;
      micHoldingRef.current = false;
      const heldMs = Date.now() - micPressStartRef.current;
      if (heldMs >= 650 && mediaRecorderRef.current?.state === 'recording') {
        finishVoiceRecording('send');
      }
    };
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', handleWindowPointerUp);
    return () => {
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cleanup active recording if user leaves the chat
  useEffect(() => {
    return () => {
      recordActionRef.current = 'cancel';
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore stop error on unmount
        }
      }
      cleanupAudioRecordingResources();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finishVoiceRecording = (action: 'send' | 'cancel') => {
    recordActionRef.current = action;
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state === 'inactive') {
      cleanupAudioRecordingResources();
      return;
    }
    if (rec.state === 'recording') {
      recordElapsedMsRef.current += Date.now() - recordLastTickRef.current;
    }
    try {
      rec.stop();
    } catch {
      cleanupAudioRecordingResources();
    }
  };

  const startVoiceRecording = async () => {
    if (recordingState !== 'idle' || sending || isCurrentlyMuted) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setComposerError('Voice recording is not supported in this browser.');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setComposerError('Audio recording is not supported in this browser.');
      return;
    }

    setComposerError(null);
    setAttachMenuOpen(false);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      const mimeType = pickSupportedAudioMimeType();
      const options: MediaRecorderOptions = { audioBitsPerSecond: 24_000 };
      if (mimeType) options.mimeType = mimeType;

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, options);
      } catch {
        recorder = new MediaRecorder(stream);
      }

      recordStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      recordChunksRef.current = [];
      recordBytesRef.current = 0;
      recordMimeRef.current = recorder.mimeType || mimeType || 'audio/webm';
      recordActionRef.current = 'send';
      recordElapsedMsRef.current = 0;
      recordLastTickRef.current = Date.now();
      setCanPauseAudio(typeof recorder.pause === 'function' && typeof recorder.resume === 'function');
      setRecordingSec(0);
      setRecordingState('recording');

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordChunksRef.current.push(ev.data);
          recordBytesRef.current += ev.data.size;
          // Auto-stop safely before exceeding Firestore's base64 document ceiling (~490KB raw)
          if (recordBytesRef.current >= 490_000 && recorder.state !== 'inactive') {
            finishVoiceRecording('send');
          }
        }
      };

      recorder.onstop = async () => {
        const shouldSend = recordActionRef.current === 'send';
        const chunks = [...recordChunksRef.current];
        const mime = recordMimeRef.current || 'audio/webm';
        const elapsedSec = Math.max(1, Math.round(recordElapsedMsRef.current / 1000));
        cleanupAudioRecordingResources();

        if (!shouldSend || chunks.length === 0) return;
        setSending(true);
        setComposerError(null);
        try {
          const blob = new Blob(chunks, { type: mime.split(';')[0] || 'audio/webm' });
          const { dataUrl, durationSec } = await prepareAudioBlobForChat(blob, elapsedSec, 720000);
          await onSendMessage({
            type: 'audio',
            mediaUrl: dataUrl,
            mediaDurationSec: durationSec,
            replyTo: replyToRef.current || undefined,
          });
          setReplyTo(null);
        } catch (err) {
          setComposerError(err instanceof Error ? err.message : 'Could not send voice message.');
        } finally {
          setSending(false);
        }
      };

      recorder.onerror = () => {
        cleanupAudioRecordingResources();
        setComposerError('Audio recording stopped unexpectedly. Please try again.');
      };

      recorder.start(250);

      // Live timer tick (max 120s)
      recordTimerRef.current = window.setInterval(() => {
        const rec = mediaRecorderRef.current;
        if (!rec || rec.state !== 'recording') return;
        const totalMs = recordElapsedMsRef.current + (Date.now() - recordLastTickRef.current);
        const sec = Math.floor(totalMs / 1000);
        setRecordingSec(sec);
        if (sec >= 120) {
          finishVoiceRecording('send');
        }
      }, 250);

      // Live microphone waveform meter
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          let lastSample = 0;

          const sampleLoop = (ts: number) => {
            if (!audioCtxRef.current) return;
            if (ts - lastSample >= 75) {
              lastSample = ts;
              const rec = mediaRecorderRef.current;
              if (rec && rec.state === 'recording') {
                analyser.getByteFrequencyData(dataArray);
                let sum = 0;
                for (let i = 0; i < dataArray.length; i += 1) sum += dataArray[i];
                const avg = sum / Math.max(1, dataArray.length);
                const level = Math.min(100, Math.max(18, Math.round((avg / 140) * 100)));
                setMeterBars((prev) => [...prev.slice(1), level]);
              }
            }
            analyserRafRef.current = window.requestAnimationFrame(sampleLoop);
          };
          analyserRafRef.current = window.requestAnimationFrame(sampleLoop);
        }
      } catch {
        // AudioContext meter is optional; recording still works without it
      }
    } catch (err) {
      cleanupAudioRecordingResources();
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('notallowed')) {
        setComposerError('Microphone access was denied. Please allow mic access to send voice notes.');
      } else {
        setComposerError('Could not access microphone. Please check your device settings.');
      }
    }
  };

  const togglePauseVoiceRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording' && typeof rec.pause === 'function') {
      recordElapsedMsRef.current += Date.now() - recordLastTickRef.current;
      rec.pause();
      setRecordingState('paused');
    } else if (rec.state === 'paused' && typeof rec.resume === 'function') {
      recordLastTickRef.current = Date.now();
      rec.resume();
      setRecordingState('recording');
    }
  };

  const triggerTyping = (val: string) => {
    if (!onTypingChange) return;
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    if (val.trim().length > 0) {
      onTypingChange(true);
      typingTimeoutRef.current = window.setTimeout(() => {
        onTypingChange(false);
      }, 2400);
    } else {
      onTypingChange(false);
    }
  };

  const handleSendText = async (overrideText?: string) => {
    const rawDraft = overrideText !== undefined ? overrideText : draft;
    const content = rawDraft.trim();
    if (!content || content.length > 500 || isCurrentlyMuted) return;
    const savedReply = replyTo;
    setComposerError(null);
    if (overrideText === undefined) setDraft('');
    setReplyTo(null);
    if (onTypingChange) onTypingChange(false);
    composerRef.current?.focus();
    try {
      await onSendMessage({
        type: 'text',
        text: content,
        replyTo: savedReply || undefined,
      });
    } catch (err) {
      if (overrideText === undefined) {
        setDraft((cur) => (cur ? cur : rawDraft));
      }
      if (savedReply) setReplyTo((cur) => cur || savedReply);
      setComposerError(err instanceof Error ? err.message : 'Failed to send message.');
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isCurrentlyMuted) return;
    setComposerError(null);
    setSending(true);
    try {
      if (file.type.startsWith('video/')) {
        const { dataUrl, durationSec } = await prepareVideoFileForChat(file, 700000);
        await onSendMessage({
          type: 'video',
          mediaUrl: dataUrl,
          mediaDurationSec: durationSec,
          replyTo: replyTo || undefined,
        });
      } else {
        const compressed = await compressImageFile(file, 720, 0.78, 350000);
        await onSendMessage({
          type: 'photo',
          mediaUrl: compressed,
          replyTo: replyTo || undefined,
        });
      }
      setReplyTo(null);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Failed to upload media.');
    } finally {
      setSending(false);
    }
  };

  const renderMessageContent = (msg: ChatMessage, isSelf: boolean) => {
    if (msg.type === 'photo' && msg.mediaUrl) {
      return (
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() =>
              setImageModal({
                url: msg.mediaUrl!,
                senderName: msg.senderName,
                caption: msg.text,
              })
            }
            className="block rounded-2xl overflow-hidden border border-black/10 cursor-zoom-in group"
            title="Click to view full size"
          >
            <img
              src={msg.mediaUrl}
              alt="Shared photo"
              referrerPolicy="no-referrer"
              className="w-full max-w-[280px] sm:max-w-[400px] lg:max-w-[440px] max-h-[360px] object-cover group-hover:opacity-95 transition-opacity"
            />
          </button>
          {msg.text ? <p className="text-[15px] leading-relaxed">{highlightText(msg.text, searchQuery)}</p> : null}
        </div>
      );
    }

    if (msg.type === 'video' && msg.mediaUrl) {
      return (
        <button
          type="button"
          onClick={() => setVideoModal({ url: msg.mediaUrl!, senderName: msg.senderName })}
          className="relative group rounded-2xl overflow-hidden w-[250px] sm:w-[340px] lg:w-[380px] aspect-video bg-black flex items-center justify-center border border-black/15 cursor-pointer"
        >
          <video
            src={msg.mediaUrl}
            preload="metadata"
            className="w-full h-full object-cover opacity-80"
            muted
            playsInline
          />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-12 h-12 rounded-full bg-white/90 text-neutral-900 flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
              <Play className="w-5 h-5 fill-current ml-0.5" />
            </div>
          </div>
          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/70 text-white text-[11px] font-mono-tabular font-semibold">
            {msg.mediaDurationSec || 5}s video
          </span>
        </button>
      );
    }

    if (msg.type === 'audio' && msg.mediaUrl) {
      return (
        <VoiceMessageBubble
          messageId={msg.id}
          audioUrl={msg.mediaUrl}
          durationSec={msg.mediaDurationSec}
          isSelf={isSelf}
        />
      );
    }

    if (msg.type === 'gif' && msg.gifId) {
      const gif = BUILTIN_GIFS.find((g) => g.id === msg.gifId) || BUILTIN_GIFS[0];
      return (
        <div
          className="rounded-2xl p-4 w-[180px] text-white shadow-xs"
          style={{ background: `linear-gradient(135deg, ${gif.bgFrom}, ${gif.bgTo})` }}
        >
          <div className="flex items-center justify-between mb-2">
            <span
              className={`text-3xl inline-block ${
                gif.animation === 'wave'
                  ? 'animate-gif-wave'
                  : gif.animation === 'float'
                  ? 'animate-gif-float'
                  : 'animate-pulse'
              }`}
            >
              {gif.emoji}
            </span>
            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-black/25">GIF</span>
          </div>
          <p className="font-display font-bold text-sm">{gif.caption}</p>
        </div>
      );
    }

    if (msg.type === 'sticker' && msg.sticker) {
      return <StickerGraphic sticker={msg.sticker} />;
    }

    return (
      <p
        className={`text-[15px] leading-relaxed whitespace-pre-wrap break-words ${
          isSelf ? 'text-[var(--nook-primary-fg)]' : 'text-[var(--nook-text)]'
        }`}
      >
        {highlightText(msg.text || '', searchQuery)}
      </p>
    );
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0">
      {/* Scrollable Stream */}
      <div
        className="flex-1 overflow-y-auto nook-scroll px-3 sm:px-6 lg:px-8 py-4 sm:py-5"
        onClick={() => {
          if (openMenuId) setOpenMenuId(null);
        }}
      >
        <div className="max-w-5xl mx-auto w-full min-h-full flex flex-col justify-end space-y-2.5">
        {visibleMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-10 space-y-4">
            <div className="space-y-1">
              <p className="font-display font-bold text-base">
                {searchQuery.trim() ? 'No matching messages found' : 'Break the ice'}
              </p>
              <p className="text-xs text-[var(--nook-text-muted)]">
                {searchQuery.trim()
                  ? `Nothing matched "${searchQuery}".`
                  : 'Messages in this space disappear automatically after 24 hours.'}
              </p>
            </div>
            {!searchQuery.trim() && icebreakers && !isCurrentlyMuted ? (
              <div className="flex flex-col gap-2 w-full">
                {icebreakers.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void handleSendText(prompt)}
                    className="px-4 py-2.5 rounded-2xl bg-[var(--nook-surface)] border border-[var(--nook-border)] text-xs font-medium text-left hover:bg-[var(--nook-surface-muted)] transition-colors cursor-pointer"
                  >
                    “{prompt}”
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          visibleMessages.map((msg, idx) => {
            const isSelf = msg.senderUid === currentUid;
            const prev = visibleMessages[idx - 1];
            const msgDate = msg.createdAt?.toDate ? msg.createdAt.toDate() : new Date();
            const prevDate = prev?.createdAt?.toDate ? prev.createdAt.toDate() : null;
            const dayLabel = formatDayLabel(msgDate);
            const prevDayLabel = prevDate ? formatDayLabel(prevDate) : null;
            const showDaySep = dayLabel !== prevDayLabel;
            const sameSenderAsPrev =
              !showDaySep &&
              prev &&
              prev.type !== 'system' &&
              prev.senderUid === msg.senderUid &&
              msgDate.getTime() - (prevDate?.getTime() || 0) < 180000;

            if (msg.type === 'system') {
              const rawText = (msg.text || '').trim();
              const isLeaveNotice = rawText.toLowerCase().includes('left');
              const suffix = rawText.toLowerCase().startsWith(msg.senderName.toLowerCase())
                ? rawText.slice(msg.senderName.length).trim()
                : isLeaveNotice
                ? 'left the group'
                : 'joined the group';

              return (
                <React.Fragment key={msg.id}>
                  {showDaySep ? (
                    <div className="flex justify-center py-2">
                      <span className="px-3 py-1 rounded-full bg-[var(--nook-surface)] border border-[var(--nook-border)] text-[11px] font-medium text-[var(--nook-text-muted)]">
                        {dayLabel}
                      </span>
                    </div>
                  ) : null}

                  <div className="flex justify-center py-1">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--nook-surface-muted)]/90 border border-[var(--nook-border)] text-[11px] text-[var(--nook-text-muted)] max-w-[92%]">
                      {isLeaveNotice ? (
                        <UserMinus className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                      ) : (
                        <UserPlus className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      )}
                      <span className="truncate">
                        {!isSelf && onSelectPerson ? (
                          <button
                            type="button"
                            onClick={() =>
                              onSelectPerson({
                                uid: msg.senderUid,
                                guestName: msg.senderName,
                                themeIndex: msg.senderThemeIndex,
                                photoDataUrl: msg.senderPhoto,
                                isRegistered: msg.senderIsRegistered,
                              })
                            }
                            className="font-semibold text-[var(--nook-text)] hover:underline cursor-pointer"
                          >
                            {highlightText(msg.senderName, searchQuery)}
                          </button>
                        ) : (
                          <span className="font-semibold text-[var(--nook-text)]">
                            {highlightText(msg.senderName, searchQuery)}
                          </span>
                        )}{' '}
                        <span>{highlightText(suffix, searchQuery)}</span>
                      </span>
                      <span className="text-[10px] font-mono-tabular opacity-75 shrink-0">
                        · {msgDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>
                </React.Fragment>
              );
            }

            const seenNames = Object.entries(msg.seenBy || {})
              .filter(([uid]) => uid !== currentUid && !blockedUids.has(uid))
              .map(([, name]) => name);

            const reactionEntries = Object.entries(msg.reactions || {}).filter(
              ([, uids]) => Array.isArray(uids) && uids.length > 0
            );

            const menuOpen = openMenuId === msg.id;

            return (
              <React.Fragment key={msg.id}>
                {showDaySep ? (
                  <div className="flex justify-center py-2">
                    <span className="px-3 py-1 rounded-full bg-[var(--nook-surface)] border border-[var(--nook-border)] text-[11px] font-medium text-[var(--nook-text-muted)]">
                      {dayLabel}
                    </span>
                  </div>
                ) : null}

                <div className={`flex gap-2.5 ${isSelf ? 'justify-end' : 'justify-start'} group`}>
                  {!isSelf ? (
                    <div className="w-8 shrink-0">
                      {!sameSenderAsPrev ? (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectPerson?.({
                              uid: msg.senderUid,
                              guestName: msg.senderName,
                              themeIndex: msg.senderThemeIndex,
                              photoDataUrl: msg.senderPhoto,
                              isRegistered: msg.senderIsRegistered,
                            })
                          }
                          className="cursor-pointer rounded-full"
                          title={`View ${msg.senderName}`}
                        >
                          <Avatar
                            name={msg.senderName}
                            themeIndex={msg.senderThemeIndex}
                            photoDataUrl={msg.senderPhoto}
                            size="sm"
                          />
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  <div className={`max-w-[86%] sm:max-w-[74%] lg:max-w-[68%] flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}>
                    {!sameSenderAsPrev && !isSelf ? (
                      <div className="flex items-center gap-1.5 mb-1 px-1 flex-wrap">
                        <button
                          type="button"
                          onClick={() =>
                            onSelectPerson?.({
                              uid: msg.senderUid,
                              guestName: msg.senderName,
                              themeIndex: msg.senderThemeIndex,
                              photoDataUrl: msg.senderPhoto,
                              isRegistered: msg.senderIsRegistered,
                            })
                          }
                          className="text-xs font-bold hover:underline cursor-pointer"
                        >
                          {msg.senderName}
                        </button>
                        {msg.senderIsHost ? (
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 inline-flex items-center gap-0.5">
                            <Shield className="w-2.5 h-2.5" />
                            Host
                          </span>
                        ) : null}
                        {msg.senderIsRegistered ? (
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-[var(--nook-primary-soft)] text-[var(--nook-primary)]">
                            Registered
                          </span>
                        ) : null}
                      </div>
                    ) : null}

                    <div className={`relative flex items-end gap-1.5 ${menuOpen ? 'z-40' : ''}`}>
                      {isSelf ? (
                        <button
                          type="button"
                          data-message-menu-trigger="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId(menuOpen ? null : msg.id);
                          }}
                          className={`w-7 h-7 rounded-full flex items-center justify-center transition-opacity cursor-pointer ${
                            menuOpen
                              ? 'opacity-100 bg-[var(--nook-surface-muted)] text-[var(--nook-text)]'
                              : 'text-[var(--nook-text-muted)] hover:bg-[var(--nook-surface-muted)] opacity-70 sm:opacity-0 sm:group-hover:opacity-100'
                          }`}
                          aria-label="Message actions"
                          aria-expanded={menuOpen}
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      ) : null}

                      <div
                        className={`rounded-2xl border transition-shadow ${
                          menuOpen ? 'ring-2 ring-[var(--nook-primary)]/40' : ''
                        } ${
                          msg.type === 'sticker' || msg.type === 'gif'
                            ? 'bg-transparent border-transparent p-0'
                            : msg.type === 'photo' || msg.type === 'video'
                            ? isSelf
                              ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-transparent p-1.5'
                              : 'bg-[var(--nook-surface)] text-[var(--nook-text)] border-[var(--nook-border)] p-1.5'
                            : isSelf
                            ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-transparent px-4 py-2.5 rounded-br-md'
                            : 'bg-[var(--nook-surface)] text-[var(--nook-text)] border-[var(--nook-border)] px-4 py-2.5 rounded-bl-md'
                        }`}
                      >
                        {msg.replyTo ? (
                          <div
                            className={`mb-2 px-2.5 py-1.5 rounded-xl text-xs border ${
                              isSelf
                                ? 'bg-black/15 border-white/15 text-white/90'
                                : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)] text-[var(--nook-text-muted)]'
                            }`}
                          >
                            <p className="font-semibold text-[11px]">{msg.replyTo.senderName}</p>
                            <p className="truncate max-w-[220px]">
                              {msg.replyTo.text ||
                                (msg.replyTo.type === 'audio'
                                  ? 'Voice message'
                                  : msg.replyTo.type === 'photo'
                                  ? 'Photo'
                                  : msg.replyTo.type === 'video'
                                  ? 'Video'
                                  : `[${msg.replyTo.type}]`)}
                            </p>
                          </div>
                        ) : null}

                        {renderMessageContent(msg, isSelf)}

                        <div
                          className={`mt-1 flex items-center gap-1.5 text-[10px] font-mono-tabular ${
                            msg.type === 'sticker' || msg.type === 'gif'
                              ? 'text-[var(--nook-text-muted)] px-1'
                              : isSelf
                              ? 'opacity-80 justify-end'
                              : 'text-[var(--nook-text-muted)]'
                          }`}
                        >
                          <span>
                            {msgDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {isSelf ? (
                            seenNames.length > 0 ? (
                              <span className="inline-flex items-center gap-0.5" title={`Seen by ${seenNames.join(', ')}`}>
                                <CheckCheck className="w-3 h-3" />
                                Seen by {seenNames.slice(0, 2).join(', ')}
                                {seenNames.length > 2 ? ` +${seenNames.length - 2}` : ''}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5">
                                <Check className="w-3 h-3" />
                                Sent
                              </span>
                            )
                          ) : null}
                        </div>
                      </div>

                      {!isSelf ? (
                        <button
                          type="button"
                          data-message-menu-trigger="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId(menuOpen ? null : msg.id);
                          }}
                          className={`w-7 h-7 rounded-full flex items-center justify-center transition-opacity cursor-pointer ${
                            menuOpen
                              ? 'opacity-100 bg-[var(--nook-surface-muted)] text-[var(--nook-text)]'
                              : 'text-[var(--nook-text-muted)] hover:bg-[var(--nook-surface-muted)] opacity-70 sm:opacity-0 sm:group-hover:opacity-100'
                          }`}
                          aria-label="Message actions"
                          aria-expanded={menuOpen}
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      ) : null}

                      {/* Compact Message Actions Popover (opens directly below the message like WhatsApp) */}
                      {menuOpen ? (
                        <div
                          ref={openMenuRef}
                          onClick={(e) => e.stopPropagation()}
                          className={`absolute z-50 top-full pt-1 pb-2 w-max max-w-[232px] ${
                            isSelf ? 'right-0' : 'left-0'
                          }`}
                        >
                          <div className="rounded-xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl p-1.5 space-y-1">
                            <div className="flex items-center justify-between gap-0.5 px-0.5 py-0.5 bg-[var(--nook-surface-muted)] rounded-lg">
                              {QUICK_REACTIONS.map((emoji) => {
                                const hasReacted = (msg.reactions?.[emoji] || []).includes(currentUid);
                                return (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => {
                                      void onToggleReaction(msg, emoji);
                                      setOpenMenuId(null);
                                    }}
                                    className={`w-7 h-7 rounded-md flex items-center justify-center text-sm transition-transform hover:scale-120 cursor-pointer ${
                                      hasReacted
                                        ? 'bg-[var(--nook-primary-soft)] ring-1 ring-[var(--nook-primary)]/40'
                                        : 'hover:bg-[var(--nook-surface)]'
                                    }`}
                                    aria-label={`React with ${emoji}`}
                                  >
                                    {emoji}
                                  </button>
                                );
                              })}
                            </div>

                            <div className="flex flex-wrap items-center gap-1 pt-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyTo({
                                    id: msg.id,
                                    senderName: msg.senderName,
                                    text: (
                                      msg.text ||
                                      (msg.type === 'audio'
                                        ? `Voice message (${formatAudioClock(msg.mediaDurationSec || 1)})`
                                        : msg.type === 'photo'
                                        ? 'Photo'
                                        : msg.type === 'video'
                                        ? 'Video'
                                        : `[${msg.type}]`)
                                    ).slice(0, 150),
                                    type: msg.type,
                                  });
                                  setOpenMenuId(null);
                                }}
                                title="Reply"
                                className="flex-1 min-w-fit px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap bg-[var(--nook-surface-muted)]/60 hover:bg-[var(--nook-surface-muted)] cursor-pointer"
                              >
                                <CornerUpLeft className="w-3 h-3 shrink-0" />
                                Reply
                              </button>

                              {(isSelf || (isRoomMode && canModerate)) ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    void onDeleteMessage(msg);
                                  }}
                                  title="Delete message"
                                  className="flex-1 min-w-fit px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap bg-red-500/5 hover:bg-red-500/15 text-red-600 dark:text-red-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3 shrink-0" />
                                  Delete
                                </button>
                              ) : null}

                              {!isSelf && isRoomMode && onReportMessage ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onReportMessage(msg);
                                  }}
                                  title="Report message"
                                  className="flex-1 min-w-fit px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap bg-amber-500/5 hover:bg-amber-500/15 text-amber-600 dark:text-amber-400 cursor-pointer"
                                >
                                  <Flag className="w-3 h-3 shrink-0" />
                                  Report
                                </button>
                              ) : null}

                              {!isSelf && onBlockUser ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onBlockUser({ uid: msg.senderUid, guestName: msg.senderName });
                                  }}
                                  title="Block user"
                                  className="flex-1 min-w-fit px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap bg-red-500/5 hover:bg-red-500/15 text-red-600 dark:text-red-400 cursor-pointer"
                                >
                                  <Ban className="w-3 h-3 shrink-0" />
                                  Block
                                </button>
                              ) : null}

                              {!isSelf && isRoomMode && canModerate && onMuteUser ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onMuteUser({ uid: msg.senderUid, guestName: msg.senderName });
                                  }}
                                  title="Temporarily mute"
                                  className="flex-1 min-w-fit px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap bg-amber-500/5 hover:bg-amber-500/15 text-amber-600 dark:text-amber-400 cursor-pointer"
                                >
                                  <VolumeX className="w-3 h-3 shrink-0" />
                                  Mute
                                </button>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      ) : null}
                    </div>

                    {/* Reaction pills */}
                    {reactionEntries.length > 0 ? (
                      <div className="flex flex-wrap gap-1 mt-1 px-1">
                        {reactionEntries.map(([emoji, uids]) => {
                          const reacted = uids.includes(currentUid);
                          return (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => void onToggleReaction(msg, emoji)}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border cursor-pointer transition-colors ${
                                reacted
                                  ? 'bg-[var(--nook-primary-soft)] border-[var(--nook-primary)] text-[var(--nook-text)]'
                                  : 'bg-[var(--nook-surface)] border-[var(--nook-border)] text-[var(--nook-text-muted)]'
                              }`}
                            >
                              <span>{emoji}</span>
                              <span className="font-mono-tabular text-[11px] font-semibold">{uids.length}</span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}
        <div ref={bottomRef} />
        </div>
      </div>

      {/* Fixed WhatsApp-Style Bottom Composer Bar */}
      <div className="relative border-t border-[var(--nook-border)] bg-[var(--nook-surface)] px-2 sm:px-5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shrink-0">
        <div className="max-w-5xl mx-auto w-full relative">
        {isCurrentlyMuted ? (
          <div className="rounded-2xl p-3.5 bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <VolumeX className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <div className="text-xs">
                <p className="font-semibold text-[var(--nook-text)]">
                  You are temporarily muted in this room
                </p>
                {activeMute?.reason ? (
                  <p className="text-[var(--nook-text-muted)]">Reason: {activeMute.reason}</p>
                ) : null}
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-200 text-xs font-mono-tabular font-bold shrink-0">
              {formatRemainingTime(muteUntilMs, nowMs)}
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            {/* WhatsApp-Style Floating Attachment Options Sheet (anchored directly above bottom bar) */}
            {attachMenuOpen ? (
              <div
                ref={attachMenuRef}
                className="absolute bottom-full left-0 right-0 sm:left-auto sm:right-12 sm:w-[340px] mb-2.5 z-40 rounded-2xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl p-3"
              >
                <div className="grid grid-cols-4 gap-2">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => {
                      setAttachMenuOpen(false);
                      galleryInputRef.current?.click();
                    }}
                    className="flex flex-col items-center gap-1.5 py-2 px-1 rounded-xl hover:bg-[var(--nook-surface-muted)] transition-colors cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                      <ImagePlus className="w-5 h-5" />
                    </span>
                    <span className="text-[11px] font-medium text-[var(--nook-text)] whitespace-nowrap">
                      Gallery
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => {
                      setAttachMenuOpen(false);
                      setCameraOpen(true);
                    }}
                    className="flex flex-col items-center gap-1.5 py-2 px-1 rounded-xl hover:bg-[var(--nook-surface-muted)] transition-colors cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                      <Camera className="w-5 h-5" />
                    </span>
                    <span className="text-[11px] font-medium text-[var(--nook-text)] whitespace-nowrap">
                      Camera
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => {
                      setAttachMenuOpen(false);
                      setStickersOpen(true);
                    }}
                    className="flex flex-col items-center gap-1.5 py-2 px-1 rounded-xl hover:bg-[var(--nook-surface-muted)] transition-colors cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                      <Smile className="w-5 h-5" />
                    </span>
                    <span className="text-[11px] font-medium text-[var(--nook-text)] whitespace-nowrap">
                      Stickers
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => {
                      setAttachMenuOpen(false);
                      void startVoiceRecording();
                    }}
                    className="flex flex-col items-center gap-1.5 py-2 px-1 rounded-xl hover:bg-[var(--nook-surface-muted)] transition-colors cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <Mic className="w-5 h-5" />
                    </span>
                    <span className="text-[11px] font-medium text-[var(--nook-text)] whitespace-nowrap">
                      Audio
                    </span>
                  </button>
                </div>
              </div>
            ) : null}

            {replyTo ? (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--nook-primary)]">
                    Replying to {replyTo.senderName}
                  </p>
                  <p className="text-[var(--nook-text-muted)] truncate">
                    {replyTo.text || `[${replyTo.type}]`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/10 cursor-pointer shrink-0"
                  aria-label="Cancel reply"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : null}

            {composerError ? (
              <div className="flex items-center justify-between gap-2 text-xs text-red-600 dark:text-red-400 px-1">
                <span>{composerError}</span>
                <button
                  type="button"
                  onClick={() => setComposerError(null)}
                  className="p-0.5 hover:opacity-75 cursor-pointer shrink-0"
                  aria-label="Dismiss error"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : null}

            {/* Active Voice Note Recording Bar (WhatsApp-style) OR Standard WhatsApp Input Row */}
            {recordingState !== 'idle' ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => finishVoiceRecording('cancel')}
                  className="w-11 h-11 rounded-full flex items-center justify-center text-red-600 dark:text-red-400 bg-red-500/10 hover:bg-red-500/20 transition-colors cursor-pointer shrink-0"
                  title="Discard voice recording"
                  aria-label="Discard voice recording"
                >
                  <Trash2 className="w-5 h-5" />
                </button>

                <div className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-[26px] bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] flex items-center gap-2.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      recordingState === 'recording'
                        ? 'bg-red-500 animate-pulse'
                        : 'bg-amber-500'
                    }`}
                  />
                  <span className="font-mono-tabular text-sm font-semibold text-[var(--nook-text)] shrink-0">
                    {formatAudioClock(recordingSec)}
                  </span>

                  {/* Live Microphone Level Waveform */}
                  <div className="flex-1 h-6 flex items-center gap-[3px] overflow-hidden" aria-hidden="true">
                    {meterBars.map((level, idx) => (
                      <span
                        key={idx}
                        className={`flex-1 rounded-full transition-all duration-100 ${
                          recordingState === 'recording'
                            ? 'bg-[var(--nook-primary)]'
                            : 'bg-[var(--nook-text-muted)]/45'
                        }`}
                        style={{ height: `${level}%` }}
                      />
                    ))}
                  </div>

                  {canPauseAudio ? (
                    <button
                      type="button"
                      onClick={togglePauseVoiceRecording}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--nook-text)] hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                      title={recordingState === 'recording' ? 'Pause recording' : 'Resume recording'}
                      aria-label={recordingState === 'recording' ? 'Pause recording' : 'Resume recording'}
                    >
                      {recordingState === 'recording' ? (
                        <Pause className="w-4 h-4" />
                      ) : (
                        <Mic className="w-4 h-4 text-red-500" />
                      )}
                    </button>
                  ) : null}
                </div>

                <button
                  type="button"
                  disabled={sending}
                  onClick={() => finishVoiceRecording('send')}
                  className="w-11 h-11 rounded-full bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] flex items-center justify-center shadow-xs hover:opacity-95 active:scale-95 transition-transform disabled:opacity-50 cursor-pointer shrink-0"
                  title="Send voice message"
                  aria-label="Send voice message"
                >
                  <Send className="w-[18px] h-[18px] ml-0.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-end gap-1.5 sm:gap-2">
                {/* Unified WhatsApp-Style Rounded Input Pill with Built-in Options */}
                <div className="flex-1 min-w-0 flex items-end gap-0.5 sm:gap-1 rounded-[26px] bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] px-1.5 py-1 min-h-[44px] focus-within:ring-2 focus-within:ring-[var(--nook-primary)]/40 focus-within:border-[var(--nook-primary)]/50 transition-shadow">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => {
                      setAttachMenuOpen(false);
                      setStickersOpen(true);
                    }}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--nook-text-muted)] hover:text-[var(--nook-primary)] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer shrink-0"
                    title="Stickers & GIFs"
                    aria-label="Stickers and GIFs"
                  >
                    <Smile className="w-5 h-5" />
                  </button>

                  <div className="flex-1 relative min-w-0 flex items-center">
                    <textarea
                      ref={composerRef}
                      rows={1}
                      maxLength={500}
                      value={draft}
                      onChange={(e) => {
                        setDraft(e.target.value);
                        triggerTyping(e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSendText();
                        }
                      }}
                      placeholder={sending ? 'Sending…' : 'Message'}
                      className="block w-full max-h-28 px-1.5 py-1.5 bg-transparent text-[15px] leading-snug text-[var(--nook-text)] placeholder:text-[var(--nook-text-muted)] focus:outline-none resize-none"
                    />
                    {draft.length >= 400 ? (
                      <span className="absolute right-1 bottom-0.5 text-[10px] font-mono-tabular text-[var(--nook-text-muted)]">
                        {draft.length}/500
                      </span>
                    ) : null}
                  </div>

                  {/* Attachment Paperclip Button (opens WhatsApp-style tray) */}
                  <button
                    type="button"
                    data-attach-trigger="true"
                    disabled={sending}
                    onClick={() => setAttachMenuOpen((o) => !o)}
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      attachMenuOpen
                        ? 'text-[var(--nook-primary)] bg-[var(--nook-primary-soft)]'
                        : 'text-[var(--nook-text-muted)] hover:text-[var(--nook-primary)] hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                    title="Attach photo, video, sticker, or audio"
                    aria-label="Attach media"
                    aria-expanded={attachMenuOpen}
                  >
                    <Paperclip className="w-[19px] h-[19px]" />
                  </button>

                  {/* Quick Camera Icon inside pill when message input is empty (just like WhatsApp) */}
                  {!draft.trim() ? (
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => {
                        setAttachMenuOpen(false);
                        setCameraOpen(true);
                      }}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--nook-text-muted)] hover:text-[var(--nook-primary)] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer shrink-0"
                      title="Take photo with camera"
                      aria-label="Take photo with camera"
                    >
                      <Camera className="w-5 h-5" />
                    </button>
                  ) : null}
                </div>

                {/* Right Circular WhatsApp Action Button: Send when typing, Mic when empty */}
                {draft.trim() ? (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handleSendText()}
                    className="w-11 h-11 rounded-full bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] flex items-center justify-center shadow-xs hover:opacity-95 active:scale-95 transition-transform disabled:opacity-45 cursor-pointer shrink-0"
                    title="Send message"
                    aria-label="Send message"
                  >
                    <Send className="w-[18px] h-[18px] ml-0.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={sending}
                    onPointerDown={(e) => {
                      if (e.button !== 0 && e.pointerType === 'mouse') return;
                      micPressStartRef.current = Date.now();
                      micHoldingRef.current = true;
                      void startVoiceRecording();
                    }}
                    onPointerUp={() => {
                      if (!micHoldingRef.current) return;
                      micHoldingRef.current = false;
                      const heldMs = Date.now() - micPressStartRef.current;
                      // Hold-to-record (>= 650ms) sends on release; quick tap keeps recording hands-free!
                      if (heldMs >= 650 && mediaRecorderRef.current?.state === 'recording') {
                        finishVoiceRecording('send');
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        void startVoiceRecording();
                      }
                    }}
                    className="w-11 h-11 rounded-full bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] flex items-center justify-center shadow-xs hover:opacity-95 active:scale-95 transition-transform disabled:opacity-45 cursor-pointer shrink-0 select-none touch-none"
                    title="Tap or hold to record voice message"
                    aria-label="Record voice message"
                  >
                    <Mic className="w-5 h-5" />
                  </button>
                )}

                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => void handleGalleryUpload(e)}
                />
              </div>
            )}
          </div>
        )}
        </div>
      </div>

      <StickersGifsModal
        isOpen={stickersOpen}
        customStickers={customStickers}
        onClose={() => setStickersOpen(false)}
        onSendGif={(gifId) => {
          void onSendMessage({
            type: 'gif',
            gifId,
            replyTo: replyTo || undefined,
          });
          setReplyTo(null);
        }}
        onSendSticker={(sticker) => {
          void onSendMessage({
            type: 'sticker',
            sticker,
            replyTo: replyTo || undefined,
          });
          setReplyTo(null);
        }}
        onCreateCustomSticker={onCreateCustomSticker}
        onDeleteCustomSticker={onDeleteCustomSticker}
      />

      <CameraCaptureModal
        isOpen={cameraOpen}
        mode="photo"
        onClose={() => setCameraOpen(false)}
        onCapturePhoto={(dataUrl) => {
          void onSendMessage({
            type: 'photo',
            mediaUrl: dataUrl,
            replyTo: replyTo || undefined,
          });
          setReplyTo(null);
        }}
      />

      <VideoPlayerModal
        videoUrl={videoModal?.url || null}
        senderName={videoModal?.senderName}
        onClose={() => setVideoModal(null)}
      />

      <ImageLightboxModal
        imageUrl={imageModal?.url || null}
        senderName={imageModal?.senderName}
        caption={imageModal?.caption}
        onClose={() => setImageModal(null)}
      />
    </div>
  );
};

// Reference check helper
export { GLOBAL_ADMIN_EMAIL };
