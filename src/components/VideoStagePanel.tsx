import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Video, VideoOff } from 'lucide-react';
import {
  collection,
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
  onLeaveStage: () => void;
}

const ICE_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

const RemoteVideoTile: React.FC<{
  member: RoomMember;
  stream?: MediaStream;
}> = ({ member, stream }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <div className="relative aspect-video rounded-2xl overflow-hidden bg-neutral-900 border border-[var(--nook-border)] flex items-center justify-center">
      {stream ? (
        <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
      ) : (
        <div className="flex flex-col items-center gap-2 text-white/80">
          <Avatar
            name={member.guestName}
            themeIndex={member.themeIndex}
            photoDataUrl={member.photoDataUrl}
            size="lg"
          />
          <span className="text-xs font-medium">Connecting video…</span>
        </div>
      )}
      <div className="absolute bottom-2 left-2 px-2.5 py-1 rounded-full bg-black/60 text-white text-xs font-medium">
        {member.guestName}
      </div>
    </div>
  );
};

export const VideoStagePanel: React.FC<VideoStagePanelProps> = ({
  roomId,
  currentUid,
  currentName,
  currentThemeIndex,
  currentPhoto,
  stageMembers,
  blockedUids,
  onLeaveStage,
}) => {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const handledSignalsRef = useRef<Set<string>>(new Set());

  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [streamReady, setStreamReady] = useState(false);

  const visiblePeers = stageMembers.filter(
    (m) => m.uid !== currentUid && m.inVideoStage && !blockedUids.has(m.uid)
  );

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

  const getOrCreatePeer = (remoteUid: string): RTCPeerConnection => {
    const existing = peersRef.current.get(remoteUid);
    if (existing) return existing;

    const pc = new RTCPeerConnection(ICE_CONFIG);
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current!);
      });
    }

    pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream) {
        setRemoteStreams((prev) => ({ ...prev, [remoteUid]: stream }));
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        void sendSignal(remoteUid, 'ice', JSON.stringify(event.candidate.toJSON()));
      }
    };

    peersRef.current.set(remoteUid, pc);
    return pc;
  };

  useEffect(() => {
    let active = true;
    const initLocalMedia = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 360 } },
          audio: true,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
        setStreamReady(true);
      } catch (err) {
        setMediaError(
          err instanceof Error
            ? err.message
            : 'Camera or microphone permission is required for the Video Stage.'
        );
      }
    };
    void initLocalMedia();

    return () => {
      active = false;
      peersRef.current.forEach((pc) => pc.close());
      peersRef.current.clear();
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
    };
  }, [roomId]);

  useEffect(() => {
    if (!streamReady) return;
    // Initiate offers deterministically where currentUid < peer.uid
    visiblePeers.forEach((peer) => {
      if (currentUid < peer.uid && !peersRef.current.has(peer.uid)) {
        const pc = getOrCreatePeer(peer.uid);
        void pc
          .createOffer()
          .then((offer) => pc.setLocalDescription(offer).then(() => offer))
          .then((offer) => sendSignal(peer.uid, 'offer', JSON.stringify(offer)));
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streamReady, visiblePeers.map((p) => p.uid).join(',')]);

  useEffect(() => {
    if (!streamReady) return;
    const q = query(
      collection(db, 'rooms', roomId, 'videoSignals'),
      where('roomId', '==', roomId),
      where('toUid', '==', currentUid)
    );
    const unsub = onSnapshot(q, (snap) => {
      snap.docs.forEach((d) => {
        if (handledSignalsRef.current.has(d.id)) return;
        handledSignalsRef.current.add(d.id);
        const sig = d.data() as VideoSignal;
        if (blockedUids.has(sig.fromUid)) return;
        const pc = getOrCreatePeer(sig.fromUid);
        try {
          const parsed = JSON.parse(sig.payload);
          if (sig.kind === 'offer') {
            void pc
              .setRemoteDescription(new RTCSessionDescription(parsed))
              .then(() => pc.createAnswer())
              .then((ans) => pc.setLocalDescription(ans).then(() => ans))
              .then((ans) => sendSignal(sig.fromUid, 'answer', JSON.stringify(ans)));
          } else if (sig.kind === 'answer') {
            if (!pc.currentRemoteDescription) {
              void pc.setRemoteDescription(new RTCSessionDescription(parsed));
            }
          } else if (sig.kind === 'ice') {
            void pc.addIceCandidate(new RTCIceCandidate(parsed));
          }
        } catch {
          // Ignore malformed signaling chunk
        }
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

  const toggleCam = () => {
    if (!localStreamRef.current) return;
    const next = !camOff;
    localStreamRef.current.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
    setCamOff(next);
  };

  return (
    <div className="border-b border-[var(--nook-border)] bg-[var(--nook-surface)] px-4 py-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
            <Video className="w-3.5 h-3.5" />
            Live Video Stage ({1 + visiblePeers.length})
          </span>
        </div>

        <div className="flex items-center gap-2">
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
            onClick={toggleCam}
            className={`w-9 h-9 rounded-xl flex items-center justify-center border cursor-pointer ${
              camOff
                ? 'bg-red-500/15 border-red-500/30 text-red-600 dark:text-red-300'
                : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)]'
            }`}
            title={camOff ? 'Turn camera on' : 'Turn camera off'}
            aria-label={camOff ? 'Turn camera on' : 'Turn camera off'}
          >
            {camOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onLeaveStage}
            className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            Leave Stage
          </button>
        </div>
      </div>

      {mediaError ? (
        <div className="rounded-xl p-3 bg-red-500/10 border border-red-500/20 text-xs text-red-700 dark:text-red-300">
          {mediaError}
        </div>
      ) : null}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 max-h-60 overflow-y-auto nook-scroll">
        {/* Local tile */}
        <div className="relative aspect-video rounded-2xl overflow-hidden bg-neutral-900 border border-[var(--nook-primary)] flex items-center justify-center">
          {camOff || mediaError ? (
            <Avatar
              name={currentName}
              themeIndex={currentThemeIndex}
              photoDataUrl={currentPhoto}
              size="lg"
            />
          ) : (
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover scale-x-[-1]"
            />
          )}
          <div className="absolute bottom-2 left-2 px-2.5 py-0.5 rounded-full bg-black/65 text-white text-[11px] font-medium">
            {currentName} (You)
          </div>
        </div>

        {/* Remote tiles */}
        {visiblePeers.map((member) => (
          <RemoteVideoTile
            key={member.uid}
            member={member}
            stream={remoteStreams[member.uid]}
          />
        ))}
      </div>
    </div>
  );
};
