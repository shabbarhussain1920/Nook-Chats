import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  User,
  deleteUser,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInAnonymously,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { Plus, X } from 'lucide-react';
import { CreateRoomModal } from './components/CreateRoomModal';
import {
  DirectChatView,
  DirectInboxModal,
  FriendSummary,
  FriendsChatsList,
} from './components/DirectChatViews';
import { FriendCallPanel } from './components/FriendCallPanel';
import { IncomingCallAlert, IncomingCallModal } from './components/IncomingCallModal';
import { JoinConfirmModal, JoinConfirmPayload } from './components/JoinConfirmModal';
import { ComplianceAgreementModal, LegalCenterModal } from './components/LegalModals';
import {
  ConfirmDialog,
  MuteUserModal,
  PersonActionModal,
  ReportMessageModal,
} from './components/MessageModals';
import { ModerationModal } from './components/ModerationModal';
import { ProfileModal } from './components/ProfileModal';
import { RoomChatView } from './components/RoomChatView';
import { RoomsDirectoryList } from './components/RoomsDirectoryList';
import { HubTopBar, RoomsLandingPane } from './components/RoomsHub';
import { WelcomeScreen } from './components/WelcomeScreen';
import { FEATURED_ROOMS } from './constants/rooms';
import {
  GLOBAL_ADMIN_EMAIL,
  POLICY_VERSION,
  applyAppTheme,
} from './constants/themes';
import {
  FIRESTORE_UPGRADE_URL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isQuotaExceededError,
} from './lib/firebase';
import { startIncomingRingtone, unlockRingtoneAudio } from './utils/ringtone';
import {
  BlockedUser,
  ChatMessage,
  ContentReport,
  CustomSticker,
  DirectCall,
  DirectChat,
  FriendCall,
  FriendRequest,
  GuestSession,
  MessageType,
  PrivateAccount,
  PublicProfile,
  ReplyPayload,
  ReportReason,
  Room,
  RoomIconType,
  RoomMember,
  RoomMute,
  StickerKind,
  StickerPayload,
  StickerShape,
} from './types/nook';
import {
  generateGuestSessionToken,
  hashEmailKey,
  hashUsernameKey,
  isValidGuestSessionToken,
  isValidNookId,
  sanitizeGuestName,
  sanitizeNookId,
  suggestNookId,
} from './utils/names';

type ActiveView =
  | { kind: 'hub' }
  | { kind: 'room'; roomId: string }
  | { kind: 'direct'; chatId: string };

type JoinConfirmState =
  | {
      mode: 'guest';
      initialName: string;
      initialPhotoDataUrl: string;
      themeIndex: number;
      startInEditMode: boolean;
    }
  | {
      mode: 'registered';
      user: User;
      isNewProfile: boolean;
      existingProfile: PublicProfile | null;
      initialName: string;
      initialEmail: string;
      initialNookId: string;
      initialPhotoDataUrl: string;
      googlePhotoUrl: string;
      initialStatusText: string;
      themeIndex: number;
      startInEditMode: boolean;
    };

type LeaveRoomPromptState = {
  roomId: string;
  roomName: string;
  nextAction:
    | { kind: 'hub' }
    | { kind: 'room'; roomId: string; notifyOverride?: boolean };
};

function pairId(a: string, b: string): string {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

const GUEST_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

function makeExpires24h(): Timestamp {
  return Timestamp.fromMillis(Date.now() + GUEST_SESSION_TTL_MS);
}

function guestExpiryStorageKey(uid: string): string {
  return `nook_guest_expires_${uid}`;
}

function guestSessionStorageKey(uid: string): string {
  return `nook_guest_session_${uid}`;
}

function getGuestExpiryMs(
  prof: { isRegistered?: boolean; expiresAt?: Timestamp; createdAt?: Timestamp } | null | undefined,
  uid?: string
): number | null {
  if (!prof || prof.isRegistered) return null;
  const explicit = prof.expiresAt?.toMillis?.();
  if (typeof explicit === 'number' && explicit > 0) return explicit;
  const created = prof.createdAt?.toMillis?.();
  if (typeof created === 'number' && created > 0) return created + GUEST_SESSION_TTL_MS;
  if (uid) {
    const stored = Number(localStorage.getItem(guestExpiryStorageKey(uid)));
    if (Number.isFinite(stored) && stored > 0) return stored;
  }
  return null;
}

function getMessageSortTime(msg: ChatMessage): number {
  if (msg.createdAt?.toMillis) return msg.createdAt.toMillis();
  const match = /^msg_(\d+)_/.exec(msg.id);
  return match ? Number(match[1]) : Date.now();
}

export default function App() {
  // Appearance & Welcome Identity State
  const [themeIndex, setThemeIndex] = useState<number>(() => {
    const saved = Number(localStorage.getItem('nook_theme'));
    return Number.isInteger(saved) && saved >= 0 && saved <= 5 ? saved : 0;
  });
  const [previewThemeIndex, setPreviewThemeIndex] = useState<number | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() => localStorage.getItem('nook_dark') !== 'false');
  const [welcomeGuestName, setWelcomeGuestName] = useState<string>('');
  const [welcomePhoto, setWelcomePhoto] = useState<string>('');
  const [consentChecked, setConsentChecked] = useState<boolean>(false);

  // Auth & Profile State
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [accountEmail, setAccountEmail] = useState<string>('');
  const [needsMandatoryCompliance, setNeedsMandatoryCompliance] = useState(false);
  const [authLoading, setAuthLoading] = useState<'guest' | 'google' | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const seenWrittenIdsRef = useRef<Set<string>>(new Set());

  // Pending consent & join confirmation flow from Welcome Screen
  const [pendingJoinAction, setPendingJoinAction] = useState<'guest' | 'google' | null>(null);
  const [joinConfirm, setJoinConfirm] = useState<JoinConfirmState | null>(null);
  const [joinConfirmSubmitting, setJoinConfirmSubmitting] = useState(false);
  const [joinConfirmError, setJoinConfirmError] = useState<string | null>(null);
  const justConsentedOnWelcomeRef = useRef(false);
  const awaitingGoogleConfirmRef = useRef(false);
  const awaitingGuestConfirmRef = useRef(false);
  const purgingGuestUidRef = useRef<string | null>(null);

  // App Navigation, Persistent Joined Group & Modals
  const [activeView, setActiveView] = useState<ActiveView>({ kind: 'hub' });
  const [joinedRoomId, setJoinedRoomId] = useState<string | null>(null);
  const [leaveRoomPrompt, setLeaveRoomPrompt] = useState<LeaveRoomPromptState | null>(null);
  const [showJoinLeaveAlerts, setShowJoinLeaveAlerts] = useState<boolean>(
    () => localStorage.getItem('nook_join_leave_alerts') !== 'false'
  );
  const [roomsDrawerOpen, setRoomsDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [createRoomOpen, setCreateRoomOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [profileModalState, setProfileModalState] = useState<{
    open: boolean;
    tab: 'profile' | 'friends' | 'blocked';
  }>({ open: false, tab: 'profile' });
  const [moderationOpen, setModerationOpen] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);

  // Contextual Dialogs
  const [selectedPerson, setSelectedPerson] = useState<{
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
    isRegistered: boolean;
  } | null>(null);
  const [reportTarget, setReportTarget] = useState<ChatMessage | null>(null);
  const [muteTarget, setMuteTarget] = useState<{ uid: string; guestName: string } | null>(null);
  const [blockConfirmTarget, setBlockConfirmTarget] = useState<{
    uid: string;
    guestName: string;
    isBlocked: boolean;
  } | null>(null);
  const [deleteRoomTarget, setDeleteRoomTarget] = useState<Room | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Live Firestore Data
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomsLoaded, setRoomsLoaded] = useState(false);
  const [roomMessagesMap, setRoomMessagesMap] = useState<Record<string, ChatMessage[]>>({});
  const [roomMembersMap, setRoomMembersMap] = useState<Record<string, RoomMember[]>>({});
  const [readCursors, setReadCursors] = useState<Record<string, number>>({});
  const [activeRoomMutes, setActiveRoomMutes] = useState<RoomMute[]>([]);
  const [inVideoStage, setInVideoStage] = useState(false);

  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [customStickers, setCustomStickers] = useState<CustomSticker[]>([]);
  const [directChats, setDirectChats] = useState<DirectChat[]>([]);
  const [directMessages, setDirectMessages] = useState<ChatMessage[]>([]);
  const [activeDirectCall, setActiveDirectCall] = useState<DirectCall | null>(null);
  const [friendCalls, setFriendCalls] = useState<FriendCall[]>([]);
  const [activeFriendCallId, setActiveFriendCallId] = useState<string | null>(null);
  const [activeFriendCallFallback, setActiveFriendCallFallback] = useState<FriendCall | null>(null);
  const [activeFriendCallVideo, setActiveFriendCallVideo] = useState<boolean>(true);
  const [autoAnswerCall, setAutoAnswerCall] = useState<{ callId: string; withVideo: boolean } | null>(null);
  const [ringtoneMuted, setRingtoneMuted] = useState(false);
  const [dismissedCallIds, setDismissedCallIds] = useState<Set<string>>(() => new Set());
  const localPendingCallIdRef = useRef<string | null>(null);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [directChatsLoaded, setDirectChatsLoaded] = useState(false);
  const [friendRequestsLoaded, setFriendRequestsLoaded] = useState(false);
  const [publicProfiles, setPublicProfiles] = useState<PublicProfile[]>([]);
  const [reports, setReports] = useState<ContentReport[]>([]);

  // Unlock Web Audio API on first user interaction so incoming call ringtones always play cleanly
  useEffect(() => {
    const unlock = () => unlockRingtoneAudio();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  // Apply dynamic app theme + dark mode
  const effectiveThemeIndex = previewThemeIndex !== null ? previewThemeIndex : profile?.themeIndex ?? themeIndex;
  useEffect(() => {
    applyAppTheme(effectiveThemeIndex, isDark);
    localStorage.setItem('nook_theme', String(themeIndex));
    localStorage.setItem('nook_dark', String(isDark));
  }, [effectiveThemeIndex, themeIndex, isDark]);

  // Refs for fresh state during room join/leave transitions & mobile-app Back handling
  const activeViewRef = useRef<ActiveView>(activeView);
  activeViewRef.current = activeView;
  const joinedRoomIdRef = useRef<string | null>(joinedRoomId);
  joinedRoomIdRef.current = joinedRoomId;
  const leaveRoomPromptRef = useRef<LeaveRoomPromptState | null>(leaveRoomPrompt);
  leaveRoomPromptRef.current = leaveRoomPrompt;
  const roomsRef = useRef<Room[]>(rooms);
  roomsRef.current = rooms;
  const directChatsRef = useRef<DirectChat[]>(directChats);
  directChatsRef.current = directChats;
  const publicProfilesRef = useRef<PublicProfile[]>(publicProfiles);
  publicProfilesRef.current = publicProfiles;
  const profileRef = useRef<PublicProfile | null>(profile);
  profileRef.current = profile;
  const firebaseUserRef = useRef<User | null>(firebaseUser);
  firebaseUserRef.current = firebaseUser;
  const showJoinLeaveAlertsRef = useRef<boolean>(showJoinLeaveAlerts);
  showJoinLeaveAlertsRef.current = showJoinLeaveAlerts;
  const activeRoomMutesRef = useRef<RoomMute[]>(activeRoomMutes);
  activeRoomMutesRef.current = activeRoomMutes;
  const lastRoomNoticeRef = useRef<{ key: string; ts: number }>({ key: '', ts: 0 });
  const recentlyCreatedRoomRef = useRef<{ room: Room; createdAtMs: number } | null>(null);
  const inboxOpenRef = useRef(inboxOpen);
  inboxOpenRef.current = inboxOpen;
  const roomsDrawerOpenRef = useRef(roomsDrawerOpen);
  roomsDrawerOpenRef.current = roomsDrawerOpen;
  const createRoomOpenRef = useRef(createRoomOpen);
  createRoomOpenRef.current = createRoomOpen;
  const profileModalOpenRef = useRef(profileModalState.open);
  profileModalOpenRef.current = profileModalState.open;
  const moderationOpenRef = useRef(moderationOpen);
  moderationOpenRef.current = moderationOpen;
  const legalModalOpenRef = useRef(legalModalOpen);
  legalModalOpenRef.current = legalModalOpen;
  const selectedPersonRef = useRef(selectedPerson);
  selectedPersonRef.current = selectedPerson;
  const reportTargetRef = useRef(reportTarget);
  reportTargetRef.current = reportTarget;
  const muteTargetRef = useRef(muteTarget);
  muteTargetRef.current = muteTarget;
  const blockConfirmTargetRef = useRef(blockConfirmTarget);
  blockConfirmTargetRef.current = blockConfirmTarget;
  const deleteRoomTargetRef = useRef(deleteRoomTarget);
  deleteRoomTargetRef.current = deleteRoomTarget;
  const activeDirectCallRef = useRef(activeDirectCall);
  activeDirectCallRef.current = activeDirectCall;
  const activeFriendCallIdRef = useRef(activeFriendCallId);
  activeFriendCallIdRef.current = activeFriendCallId;

  useEffect(() => {
    localStorage.setItem('nook_join_leave_alerts', String(showJoinLeaveAlerts));
  }, [showJoinLeaveAlerts]);

  // Unique Guest Name mapped to unique session token (Guests only, strict 24h TTL), Nook ID & Email Registry Helpers
  const claimUniqueGuestName = useCallback(
    async (
      uid: string,
      desiredName: string,
      options: {
        sessionToken: string;
        expiresAt: Timestamp;
        previousName?: string;
      }
    ): Promise<{ usernameHash: string; sessionToken: string }> => {
      const normalized = sanitizeGuestName(desiredName);
      if (normalized.length < 2 || normalized.length > 24) {
        throw new Error('Guest Name must be between 2 and 24 characters.');
      }
      if (!isValidGuestSessionToken(options.sessionToken)) {
        throw new Error('Invalid guest session token.');
      }
      const hash = await hashUsernameKey(normalized);
      const claimRef = doc(db, 'usernames', hash);
      const snap = await getDoc(claimRef);
      if (snap.exists()) {
        const data = snap.data() as {
          uid?: string;
          sessionToken?: string;
          expiresAt?: Timestamp;
          createdAt?: Timestamp;
        };
        const expMs =
          data.expiresAt?.toMillis?.() ??
          (data.createdAt?.toMillis?.() ? data.createdAt.toMillis() + GUEST_SESSION_TTL_MS : 0);
        const isExpired = expMs > 0 && expMs <= Date.now();
        if (!isExpired) {
          if (data.uid && data.uid !== uid) {
            throw new Error(
              `Guest Name "${normalized}" is already taken by another guest. Please choose a different Guest Name.`
            );
          }
          // Already owned by this active guest session
          return { usernameHash: hash, sessionToken: data.sessionToken || options.sessionToken };
        }
      }
      try {
        await setDoc(claimRef, {
          usernameHash: hash,
          uid,
          sessionToken: options.sessionToken,
          expiresAt: options.expiresAt,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        if (isQuotaExceededError(err)) {
          throw err;
        }
        throw new Error(
          `Guest Name "${normalized}" is already taken by another guest. Please choose a different Guest Name.`
        );
      }

      if (options.previousName) {
        const prevClean = sanitizeGuestName(options.previousName);
        if (prevClean.length >= 2 && prevClean.toLowerCase() !== normalized.toLowerCase()) {
          const oldHash = await hashUsernameKey(prevClean);
          void deleteDoc(doc(db, 'usernames', oldHash)).catch(() => {});
        }
      }
      return { usernameHash: hash, sessionToken: options.sessionToken };
    },
    []
  );

  const claimUniqueNookId = useCallback(
    async (uid: string, desiredNookId: string, previousNookId?: string): Promise<string> => {
      const clean = sanitizeNookId(desiredNookId);
      if (!isValidNookId(clean)) {
        throw new Error(
          'Nook ID must be 3–20 characters using lowercase letters, numbers, or underscores.'
        );
      }
      const prevClean = previousNookId ? sanitizeNookId(previousNookId) : '';
      const claimRef = doc(db, 'nookIds', clean);
      const snap = await getDoc(claimRef);
      if (snap.exists()) {
        const ownerUid = (snap.data() as { uid?: string }).uid;
        if (ownerUid && ownerUid !== uid) {
          throw new Error(
            `Nook ID @${clean} is already taken. Please choose a different unique Nook ID.`
          );
        }
      } else {
        try {
          await setDoc(claimRef, {
            nookId: clean,
            uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          throw new Error(
            `Nook ID @${clean} is already taken. Please choose a different unique Nook ID.`
          );
        }
      }

      if (prevClean && prevClean !== clean && isValidNookId(prevClean)) {
        void deleteDoc(doc(db, 'nookIds', prevClean)).catch(() => {});
      }
      return clean;
    },
    []
  );

  const claimAutoNookId = useCallback(
    async (uid: string, name: string, email?: string | null): Promise<string> => {
      const base = suggestNookId(name, email);
      for (let attempt = 0; attempt < 6; attempt++) {
        const candidate =
          attempt === 0
            ? base
            : `${base.slice(0, 15)}_${Math.floor(100 + Math.random() * 900)}`.slice(0, 20);
        try {
          return await claimUniqueNookId(uid, candidate);
        } catch {
          // Try another suffix
        }
      }
      const fallback = `nook_${uid.slice(0, 8).toLowerCase().replace(/[^a-z0-9]/g, 'x')}`;
      return claimUniqueNookId(uid, fallback);
    },
    [claimUniqueNookId]
  );

  const claimUniqueEmail = useCallback(
    async (uid: string, emailValue: string | null | undefined): Promise<void> => {
      const normalized = (emailValue || '').trim().toLowerCase();
      if (!normalized) return;
      const hash = await hashEmailKey(normalized);
      const claimRef = doc(db, 'emailClaims', hash);
      const snap = await getDoc(claimRef);
      if (snap.exists()) {
        const ownerUid = (snap.data() as { uid?: string }).uid;
        if (ownerUid && ownerUid !== uid) {
          throw new Error(
            'This email address is already registered to another account and cannot be reused.'
          );
        }
        return;
      }
      try {
        await setDoc(claimRef, {
          emailHash: hash,
          uid,
          createdAt: serverTimestamp(),
        });
      } catch {
        throw new Error(
          'This email address is already registered to another account and cannot be reused.'
        );
      }
    },
    []
  );

  // Purge all guest session data immediately on logout, manual delete, or 24-hour TTL expiration
  const purgeGuestSessionData = useCallback(
    async (
      user: User,
      guestProfile?: PublicProfile | null,
      reason: 'expired' | 'logout' | 'manual' = 'expired'
    ) => {
      const uid = user.uid;
      if (purgingGuestUidRef.current === uid) return;
      purgingGuestUidRef.current = uid;
      try {
        // 1. Delete mapped GuestSession token records and release Guest Name claims immediately
        const usernameHashesToRelease = new Set<string>();
        if (guestProfile?.guestName) {
          const cleanName = sanitizeGuestName(guestProfile.guestName);
          if (cleanName.length >= 2) {
            usernameHashesToRelease.add(await hashUsernameKey(cleanName));
          }
        }

        const storedToken = localStorage.getItem(guestSessionStorageKey(uid));
        const directToken = guestProfile?.sessionToken || storedToken || '';
        if (isValidGuestSessionToken(directToken)) {
          await deleteDoc(doc(db, 'guestSessions', directToken)).catch(() => {});
        }

        try {
          const sessionsSnap = await getDocs(
            query(collection(db, 'guestSessions'), where('uid', '==', uid), limit(20))
          );
          for (const sDoc of sessionsSnap.docs) {
            const sData = sDoc.data() as GuestSession;
            if (sData.usernameHash) {
              usernameHashesToRelease.add(sData.usernameHash);
            }
            await deleteDoc(sDoc.ref).catch(() => {});
          }
        } catch {
          // Best-effort guest session token cleanup
        }

        for (const nameHash of usernameHashesToRelease) {
          await deleteDoc(doc(db, 'usernames', nameHash)).catch(() => {});
        }

        // 2. Delete direct chats and messages sent by this Guest ID
        try {
          const dcSnap = await getDocs(
            query(
              collection(db, 'directChats'),
              where('participants', 'array-contains', uid),
              limit(50)
            )
          );
          for (const dcDoc of dcSnap.docs) {
            try {
              const dmSnap = await getDocs(
                query(
                  collection(db, 'directChats', dcDoc.id, 'messages'),
                  where('participants', 'array-contains', uid),
                  limit(100)
                )
              );
              const dmBatch = writeBatch(db);
              let dmCount = 0;
              dmSnap.docs.forEach((m) => {
                if ((m.data() as { senderUid?: string }).senderUid === uid) {
                  dmBatch.delete(m.ref);
                  dmCount += 1;
                }
              });
              if (dmCount > 0) {
                await dmBatch.commit().catch(() => {});
              }
            } catch {
              // Best-effort direct message cleanup
            }
            await deleteDoc(dcDoc.ref).catch(() => {});
          }
        } catch {
          // Best-effort direct chat cleanup
        }

        // 3. Delete room memberships, messages sent by this Guest ID, and custom rooms created by this Guest ID
        try {
          const allRoomsSnap = await getDocs(
            query(collection(db, 'rooms'), where('isActive', '==', true), limit(100))
          );
          for (const roomDoc of allRoomsSnap.docs) {
            const r = roomDoc.data() as Room;
            await deleteDoc(doc(db, 'rooms', r.id, 'members', uid)).catch(() => {});
            const isGuestOwnedRoom = !r.isFeatured && r.hostUid === uid;
            if (isGuestOwnedRoom || r.isFeatured || r.id === joinedRoomIdRef.current) {
              try {
                const rmSnap = await getDocs(
                  query(
                    collection(db, 'rooms', r.id, 'messages'),
                    where('containerId', '==', r.id),
                    limit(100)
                  )
                );
                const rmBatch = writeBatch(db);
                let rmCount = 0;
                rmSnap.docs.forEach((m) => {
                  if (
                    isGuestOwnedRoom ||
                    (m.data() as { senderUid?: string }).senderUid === uid
                  ) {
                    rmBatch.delete(m.ref);
                    rmCount += 1;
                  }
                });
                if (rmCount > 0) {
                  await rmBatch.commit().catch(() => {});
                }
              } catch {
                // Best-effort room message cleanup
              }
            }
            if (isGuestOwnedRoom) {
              await deleteDoc(roomDoc.ref).catch(() => {});
            }
          }
        } catch {
          // Best-effort room cleanup
        }

        // 4. Delete guest profile, private docs, blocked list, custom stickers, and friend requests
        const batch = writeBatch(db);
        batch.delete(doc(db, 'publicProfiles', uid));
        batch.delete(doc(db, 'users', uid, 'private', 'account'));
        batch.delete(doc(db, 'users', uid, 'private', 'readCursors'));

        const [blockedSnap, stickerSnap, frSnap] = await Promise.all([
          getDocs(
            query(collection(db, 'users', uid, 'blocked'), where('uid', '==', uid), limit(50))
          ).catch(() => null),
          getDocs(
            query(collection(db, 'users', uid, 'stickers'), where('uid', '==', uid), limit(50))
          ).catch(() => null),
          getDocs(
            query(
              collection(db, 'friendRequests'),
              where('participants', 'array-contains', uid),
              limit(50)
            )
          ).catch(() => null),
        ]);
        blockedSnap?.docs.forEach((d) => batch.delete(d.ref));
        stickerSnap?.docs.forEach((d) => batch.delete(d.ref));
        frSnap?.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit().catch(() => {});

        localStorage.removeItem(guestExpiryStorageKey(uid));
        localStorage.removeItem(guestSessionStorageKey(uid));

        // 5. Delete anonymous Auth session (fallback to signOut)
        try {
          await deleteUser(user);
        } catch {
          await signOut(auth).catch(() => {});
        }

        // 6. Reset local state back to Welcome screen
        setProfile(null);
        setAccountEmail('');
        setWelcomeGuestName('');
        setWelcomePhoto('');
        setProfileModalState({ open: false, tab: 'profile' });
        joinedRoomIdRef.current = null;
        setJoinedRoomId(null);
        setLeaveRoomPrompt(null);
        setInVideoStage(false);
        activeViewRef.current = { kind: 'hub' };
        setActiveView({ kind: 'hub' });

        if (reason === 'expired') {
          setAuthError(
            'Your 24-hour Guest session has ended. Your Guest Name has been reset and all data used from that Guest ID has been auto-deleted.'
          );
        }
      } finally {
        purgingGuestUidRef.current = null;
      }
    },
    []
  );

  // Opportunistic 24-hour TTL cleanup sweep for expired guest sessions, display-name claims, and guest profiles
  const cleanupExpiredGuestSessions = useCallback(async () => {
    const lastSweep = Number(localStorage.getItem('nook_guest_ttl_sweep_ms') || '0');
    if (Date.now() - lastSweep < 30 * 60 * 1000) return;
    localStorage.setItem('nook_guest_ttl_sweep_ms', String(Date.now()));
    try {
      // 2-minute skew buffer guarantees cutoff <= server request.time for Firestore security rule verification
      const cutoff = Timestamp.fromMillis(Date.now() - 2 * 60 * 1000);
      const expiredSnap = await getDocs(
        query(collection(db, 'guestSessions'), where('expiresAt', '<=', cutoff), limit(15))
      );
      if (expiredSnap.empty) return;
      const batch = writeBatch(db);
      expiredSnap.docs.forEach((sDoc) => {
        const s = sDoc.data() as GuestSession;
        batch.delete(sDoc.ref);
        if (s.usernameHash) {
          batch.delete(doc(db, 'usernames', s.usernameHash));
        }
        if (s.uid) {
          batch.delete(doc(db, 'publicProfiles', s.uid));
        }
      });
      await batch.commit().catch(() => {});
    } catch {
      // Best-effort TTL sweep
    }
  }, []);

  const postRoomSystemEvent = useCallback(
    async (roomId: string, action: 'join' | 'leave', notifyOverride?: boolean) => {
      const user = firebaseUserRef.current;
      const prof = profileRef.current;
      if (!user || !prof) return;

      const targetRoom = roomsRef.current.find((r) => r.id === roomId);
      const roomAllows =
        notifyOverride !== undefined
          ? notifyOverride
          : targetRoom
          ? targetRoom.notifyJoinLeave !== false
          : true;
      if (!roomAllows || !showJoinLeaveAlertsRef.current) return;

      // Skip silently if user is actively muted in this room
      const now = Date.now();
      const activeMute = activeRoomMutesRef.current.find(
        (m) =>
          m.roomId === roomId &&
          m.uid === user.uid &&
          (m.mutedUntil?.toMillis ? m.mutedUntil.toMillis() : 0) > now
      );
      if (activeMute) return;

      // Guard against duplicate consecutive join/leave notices within 1.5s
      const dedupeKey = `${roomId}:${action}`;
      if (
        lastRoomNoticeRef.current.key === dedupeKey &&
        now - lastRoomNoticeRef.current.ts < 1500
      ) {
        return;
      }
      lastRoomNoticeRef.current = { key: dedupeKey, ts: now };

      const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const noticeText =
        action === 'join'
          ? `${prof.guestName} joined the group`
          : `${prof.guestName} left the group`;

      await setDoc(doc(db, 'rooms', roomId, 'messages', msgId), {
        id: msgId,
        containerId: roomId,
        senderUid: user.uid,
        senderName: prof.guestName,
        senderThemeIndex: prof.themeIndex,
        senderPhoto: prof.photoDataUrl || '',
        senderIsRegistered: prof.isRegistered,
        senderIsHost: targetRoom ? targetRoom.hostUid === user.uid : false,
        type: 'system',
        text: noticeText,
        reactions: {},
        seenBy: {},
        expiresAt: makeExpires24h(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    },
    []
  );

  // Explicit Room Lifecycle Helpers (keep group active in background when viewing 1-to-1 chats!)
  const enterRoomImmediate = useCallback(
    (roomId: string, notifyOverride?: boolean) => {
      joinedRoomIdRef.current = roomId;
      setJoinedRoomId(roomId);
      setInVideoStage(false);
      const next: ActiveView = { kind: 'room', roomId };
      activeViewRef.current = next;
      setActiveView(next);
      void postRoomSystemEvent(roomId, 'join', notifyOverride);
    },
    [postRoomSystemEvent]
  );

  const leaveCurrentRoom = useCallback(
    (goTo: ActiveView = { kind: 'hub' }, showLeftToast = true) => {
      const prevRoomId = joinedRoomIdRef.current;
      const prevRoomName = prevRoomId
        ? roomsRef.current.find((r) => r.id === prevRoomId)?.name
        : undefined;
      if (prevRoomId) {
        void postRoomSystemEvent(prevRoomId, 'leave');
      }
      joinedRoomIdRef.current = null;
      setJoinedRoomId(null);
      setInVideoStage(false);
      activeViewRef.current = goTo;
      setActiveView(goTo);
      if (showLeftToast && prevRoomName) {
        showToast(`Left "${prevRoomName}".`);
      }
    },
    [postRoomSystemEvent, showToast]
  );

  const requestLeaveRoomPrompt = useCallback(
    (
      nextAction:
        | { kind: 'hub' }
        | { kind: 'room'; roomId: string; notifyOverride?: boolean }
    ) => {
      const currentRoomId = joinedRoomIdRef.current;
      if (!currentRoomId) {
        if (nextAction.kind === 'room') {
          enterRoomImmediate(nextAction.roomId, nextAction.notifyOverride);
        } else {
          activeViewRef.current = { kind: 'hub' };
          setActiveView({ kind: 'hub' });
        }
        return;
      }
      const roomName =
        roomsRef.current.find((r) => r.id === currentRoomId)?.name || 'this group';
      setLeaveRoomPrompt({ roomId: currentRoomId, roomName, nextAction });
    },
    [enterRoomImmediate]
  );

  const returnToBackgroundRoom = useCallback(() => {
    const activeJoined = joinedRoomIdRef.current;
    if (!activeJoined) return;
    const next: ActiveView = { kind: 'room', roomId: activeJoined };
    activeViewRef.current = next;
    setActiveView(next);
  }, []);

  // Mobile-App-Like Browser Stability: trap browser Back inside the app and warn before accidental close
  useEffect(() => {
    if (!firebaseUser || !profile) return;

    try {
      window.history.replaceState({ nookRoot: true }, '', window.location.href);
      window.history.pushState({ nookApp: true }, '', window.location.href);
    } catch {
      // Ignore history API restrictions in sandboxed environments
    }

    const onPopState = () => {
      // Always re-push sentinel so the browser NEVER leaves the app like a regular website
      try {
        window.history.pushState({ nookApp: true }, '', window.location.href);
      } catch {
        // Ignore history restrictions
      }

      // 1. Close topmost open modal/drawer first (just like a native mobile app)
      if (leaveRoomPromptRef.current) {
        setLeaveRoomPrompt(null);
        return;
      }
      if (deleteRoomTargetRef.current) {
        setDeleteRoomTarget(null);
        return;
      }
      if (blockConfirmTargetRef.current) {
        setBlockConfirmTarget(null);
        return;
      }
      if (muteTargetRef.current) {
        setMuteTarget(null);
        return;
      }
      if (reportTargetRef.current) {
        setReportTarget(null);
        return;
      }
      if (selectedPersonRef.current) {
        setSelectedPerson(null);
        return;
      }
      if (inboxOpenRef.current) {
        setInboxOpen(false);
        return;
      }
      if (roomsDrawerOpenRef.current) {
        setRoomsDrawerOpen(false);
        return;
      }
      if (createRoomOpenRef.current) {
        setCreateRoomOpen(false);
        return;
      }
      if (profileModalOpenRef.current) {
        setPreviewThemeIndex(null);
        setProfileModalState({ open: false, tab: 'profile' });
        return;
      }
      if (moderationOpenRef.current) {
        setModerationOpen(false);
        return;
      }
      if (legalModalOpenRef.current) {
        setLegalModalOpen(false);
        return;
      }

      // 2. If in 1-to-1 chat, return smoothly to active background group (or Hub)
      const current = activeViewRef.current;
      if (current.kind === 'direct') {
        if (joinedRoomIdRef.current) {
          const backToGroup: ActiveView = { kind: 'room', roomId: joinedRoomIdRef.current };
          activeViewRef.current = backToGroup;
          setActiveView(backToGroup);
        } else {
          activeViewRef.current = { kind: 'hub' };
          setActiveView({ kind: 'hub' });
        }
        return;
      }

      // 3. If viewing a group room, prompt confirmation before leaving
      if (current.kind === 'room' && joinedRoomIdRef.current) {
        requestLeaveRoomPrompt({ kind: 'hub' });
        return;
      }

      // 4. Already on Nook Home — stay stably inside the app
      showToast("You're on Nook Home. Close the tab when you want to exit.");
    };

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (
        joinedRoomIdRef.current ||
        activeDirectCallRef.current ||
        activeFriendCallIdRef.current
      ) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    const onPageHide = () => {
      const uid = firebaseUserRef.current?.uid;
      const roomId = joinedRoomIdRef.current;
      if (uid && roomId) {
        void updateDoc(doc(db, 'rooms', roomId, 'members', uid), {
          isOnline: false,
          isTyping: false,
          inVideoStage: false,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    };

    window.addEventListener('popstate', onPopState);
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [firebaseUser?.uid, profile?.uid, requestLeaveRoomPrompt, showToast]);

  const navigateToView = useCallback(
    (next: ActiveView, notifyOverride?: boolean) => {
      if (next.kind === 'room') {
        if (joinedRoomIdRef.current === next.roomId) {
          // Return smoothly to already-joined group without re-posting join notice or resetting stage
          activeViewRef.current = next;
          setActiveView(next);
          return;
        }
        if (joinedRoomIdRef.current && joinedRoomIdRef.current !== next.roomId) {
          // Confirm leaving current group before switching to another group
          requestLeaveRoomPrompt({
            kind: 'room',
            roomId: next.roomId,
            notifyOverride,
          });
          return;
        }
        enterRoomImmediate(next.roomId, notifyOverride);
        return;
      }

      if (next.kind === 'direct') {
        // Keep active group room running smoothly in the background!
        activeViewRef.current = next;
        setActiveView(next);
        return;
      }

      // Navigating to Hub: prompt confirmation if currently viewing an active group room
      if (activeViewRef.current.kind === 'room' && joinedRoomIdRef.current) {
        requestLeaveRoomPrompt({ kind: 'hub' });
        return;
      }

      activeViewRef.current = { kind: 'hub' };
      setActiveView({ kind: 'hub' });
    },
    [enterRoomImmediate, requestLeaveRoomPrompt]
  );

  const handleToggleRoomJoinLeaveAlerts = useCallback(
    async (room: Room) => {
      const user = firebaseUserRef.current;
      if (!user) return;
      const canManageRoom =
        room.hostUid === user.uid ||
        Boolean(
          !user.isAnonymous && user.emailVerified && user.email === GLOBAL_ADMIN_EMAIL
        );
      if (room.notifyJoinLeave === false && !canManageRoom) {
        showToast('Join & leave alerts are disabled by the room host.');
        return;
      }
      const currentlyOn =
        room.notifyJoinLeave === false ? false : showJoinLeaveAlertsRef.current;
      const next = !currentlyOn;
      setShowJoinLeaveAlerts(next);
      if (canManageRoom) {
        await updateDoc(doc(db, 'rooms', room.id), {
          notifyJoinLeave: next,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      showToast(
        next
          ? 'Join & leave chat notifications enabled.'
          : 'Join & leave chat notifications turned off.'
      );
    },
    [showToast]
  );

  const isGlobalAdmin = useMemo(() => {
    return Boolean(
      firebaseUser &&
        !firebaseUser.isAnonymous &&
        firebaseUser.emailVerified &&
        firebaseUser.email === GLOBAL_ADMIN_EMAIL
    );
  }, [firebaseUser]);

  const blockedUids = useMemo(
    () => new Set(blockedUsers.map((b) => b.blockedUid)),
    [blockedUsers]
  );

  // Keep refs in sync so onAuthStateChanged always reads the latest WelcomeScreen inputs
  const welcomeGuestNameRef = useRef(welcomeGuestName);
  const welcomePhotoRef = useRef(welcomePhoto);
  const themeIndexRef = useRef(themeIndex);
  const consentCheckedRef = useRef(consentChecked);
  welcomeGuestNameRef.current = welcomeGuestName;
  welcomePhotoRef.current = welcomePhoto;
  themeIndexRef.current = themeIndex;
  consentCheckedRef.current = consentChecked;

  const completeSessionBootstrap = useCallback(async (user: User, loadedProfile: PublicProfile) => {
    setProfile(loadedProfile);

    // Compliance Check & Private Email Load (PII strictly isolated in owner-only private/account)
    const privRef = doc(db, 'users', user.uid, 'private', 'account');
    const privSnap = await getDoc(privRef);
    const privData = privSnap.exists() ? (privSnap.data() as PrivateAccount) : null;
    const resolvedEmail = (privData?.email !== undefined ? privData.email : user.email) || '';
    setAccountEmail(resolvedEmail);

    if (privData?.policyVersion === POLICY_VERSION) {
      setNeedsMandatoryCompliance(false);
    } else if (justConsentedOnWelcomeRef.current || consentCheckedRef.current) {
      await setDoc(privRef, {
        uid: user.uid,
        policyVersion: POLICY_VERSION,
        policyAcceptedAt: serverTimestamp(),
        email: resolvedEmail,
        updatedAt: serverTimestamp(),
      });
      justConsentedOnWelcomeRef.current = false;
      setNeedsMandatoryCompliance(false);
    } else {
      setNeedsMandatoryCompliance(true);
    }

    // Load Read Cursors
    const cursorsSnap = await getDoc(doc(db, 'users', user.uid, 'private', 'readCursors'));
    if (cursorsSnap.exists()) {
      const raw = cursorsSnap.data()?.cursors as Record<string, number> | undefined;
      if (raw) setReadCursors(raw);
    }

    // Ensure Featured Rooms exist (only seed once per browser to avoid repeating reads on every load)
    if (localStorage.getItem('nook_featured_rooms_seeded_v1') !== 'true') {
      for (const seed of FEATURED_ROOMS) {
        const rRef = doc(db, 'rooms', seed.id);
        const rSnap = await getDoc(rRef);
        if (!rSnap.exists()) {
          await setDoc(rRef, {
            id: seed.id,
            name: seed.name,
            topic: seed.topic,
            icon: seed.icon,
            themeIndex: seed.themeIndex,
            videoEnabled: seed.videoEnabled,
            isFeatured: true,
            isActive: true,
            hostUid: 'system',
            hostName: 'Nook',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      localStorage.setItem('nook_featured_rooms_seeded_v1', 'true');
    }

    // Run throttled opportunistic 24-hour TTL cleanup of expired guest sessions
    void cleanupExpiredGuestSessions();
  }, [cleanupExpiredGuestSessions]);

  // 1. Auth Listener & Profile Bootstrap (always lands on Hub, never auto-enters a room)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setAccountEmail('');
        setDirectChatsLoaded(false);
        setFriendRequestsLoaded(false);
        setNeedsMandatoryCompliance(false);
        joinedRoomIdRef.current = null;
        setJoinedRoomId(null);
        setLeaveRoomPrompt(null);
        setInVideoStage(false);
        activeViewRef.current = { kind: 'hub' };
        setActiveView({ kind: 'hub' });
        setAuthReady(true);
        return;
      }

      // Guest join flow handles username uniqueness check & profile creation directly in handleProceedJoinConfirm
      if (awaitingGuestConfirmRef.current && user.isAnonymous) {
        setAuthReady(true);
        return;
      }

      try {
        const isReg = !user.isAnonymous && Boolean(user.emailVerified);
        const profRef = doc(db, 'publicProfiles', user.uid);
        const profSnap = await getDoc(profRef);

        if (isReg) {
          awaitingGoogleConfirmRef.current = false;
        }

        let loadedProfile: PublicProfile;
        if (!profSnap.exists()) {
          if (isReg) {
            // Brand-new Google user: auto-fetch Google name & photo, assign a unique Nook ID seamlessly, and enter Nook directly
            const googleDisplayName = sanitizeGuestName(user.displayName || '');
            const emailPrefixName = sanitizeGuestName(
              (user.email || '').split('@')[0]?.replace(/[._-]+/g, ' ') || ''
            );
            const autoName =
              googleDisplayName.length >= 2
                ? googleDisplayName
                : emailPrefixName.length >= 2
                ? emailPrefixName
                : 'Nook User';
            const autoPhoto = user.photoURL || welcomePhotoRef.current || '';
            const assignedNookId = await claimAutoNookId(user.uid, autoName, user.email).catch(
              () => ''
            );
            if (user.email) {
              void claimUniqueEmail(user.uid, user.email).catch(() => {});
            }
            const newProfile: PublicProfile = {
              uid: user.uid,
              guestName: autoName,
              nookId: assignedNookId,
              themeIndex: themeIndexRef.current,
              photoDataUrl: autoPhoto,
              statusText: '',
              friendCount: 0,
              isRegistered: true,
              isPublic: true,
              isOnline: true,
            };
            await setDoc(profRef, {
              ...newProfile,
              lastSeenAt: serverTimestamp(),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            loadedProfile = newProfile;
            showToast(
              assignedNookId
                ? `Welcome to Nook! Your ID is @${assignedNookId} — edit anytime in Profile.`
                : 'Welcome to Nook! Customize your details anytime in Profile.'
            );
          } else {
            const initialName = sanitizeGuestName(welcomeGuestNameRef.current);
            if (initialName.length < 2) {
              // Do not invent a random guest name — return cleanly so user picks their own name
              await signOut(auth).catch(() => {});
              setAuthReady(true);
              return;
            }
            const guestExpiresAt = makeExpires24h();
            const sessionToken = generateGuestSessionToken();
            const { usernameHash } = await claimUniqueGuestName(user.uid, initialName, {
              sessionToken,
              expiresAt: guestExpiresAt,
            });
            await setDoc(doc(db, 'guestSessions', sessionToken), {
              sessionToken,
              uid: user.uid,
              guestName: initialName,
              usernameHash,
              expiresAt: guestExpiresAt,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            const newProfile: PublicProfile = {
              uid: user.uid,
              guestName: initialName,
              themeIndex: themeIndexRef.current,
              photoDataUrl: welcomePhotoRef.current || '',
              statusText: '',
              friendCount: 0,
              isRegistered: false,
              isPublic: true,
              isOnline: true,
              sessionToken,
              expiresAt: guestExpiresAt,
            };
            await setDoc(profRef, {
              ...newProfile,
              lastSeenAt: serverTimestamp(),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            localStorage.setItem(guestSessionStorageKey(user.uid), sessionToken);
            localStorage.setItem(
              guestExpiryStorageKey(user.uid),
              String(guestExpiresAt.toMillis())
            );
            loadedProfile = newProfile;
          }
        } else {
          // Returning account: fetch saved profile directly with zero re-validation or extra prompts
          const existing = profSnap.data() as PublicProfile;
          if (!isReg && !existing.isRegistered) {
            const expiryMs = getGuestExpiryMs(existing, user.uid);
            if (expiryMs !== null && Date.now() >= expiryMs) {
              await purgeGuestSessionData(user, existing, 'expired');
              return;
            }
            if (isValidGuestSessionToken(existing.sessionToken)) {
              const sSnap = await getDoc(doc(db, 'guestSessions', existing.sessionToken)).catch(
                () => null
              );
              if (sSnap && !sSnap.exists()) {
                await purgeGuestSessionData(user, existing, 'expired');
                return;
              }
              const sData = sSnap?.exists() ? (sSnap.data() as GuestSession) : null;
              if (sData && sData.expiresAt?.toMillis?.() <= Date.now()) {
                await purgeGuestSessionData(user, existing, 'expired');
                return;
              }
              localStorage.setItem(guestSessionStorageKey(user.uid), existing.sessionToken);
            }
            if (expiryMs !== null) {
              localStorage.setItem(guestExpiryStorageKey(user.uid), String(expiryMs));
            }
          }
          const updates: Record<string, unknown> = {
            isOnline: true,
            lastSeenAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (isReg && !existing.isRegistered) {
            updates.isRegistered = true;
          }
          if (isReg && !existing.photoDataUrl && user.photoURL) {
            updates.photoDataUrl = user.photoURL;
          } else if (welcomePhotoRef.current && !existing.photoDataUrl) {
            updates.photoDataUrl = welcomePhotoRef.current;
          }
          await updateDoc(profRef, updates);
          loadedProfile = {
            ...existing,
            photoDataUrl: (updates.photoDataUrl as string | undefined) ?? existing.photoDataUrl,
            isRegistered: isReg ? true : existing.isRegistered,
            isOnline: true,
          };
          setThemeIndex(loadedProfile.themeIndex);
        }

        await completeSessionBootstrap(user, loadedProfile);
      } catch (err) {
        if (isQuotaExceededError(err)) {
          setQuotaExceeded(true);
          setAuthError(
            'Daily free-tier database read limit has been reached. Quota resets at midnight Pacific time, or you can upgrade the database in Firebase Console.'
          );
        } else {
          console.error('Auth bootstrap error:', err);
        }
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completeSessionBootstrap, purgeGuestSessionData]);

  // 1b. Live 24-hour automatic Guest session reset & data purge timer
  useEffect(() => {
    if (!firebaseUser || !profile || profile.isRegistered) return;
    const expiryMs = getGuestExpiryMs(profile, firebaseUser.uid);
    if (expiryMs === null) return;
    const remainingMs = expiryMs - Date.now();
    if (remainingMs <= 0) {
      void purgeGuestSessionData(firebaseUser, profile, 'expired');
      return;
    }
    const timer = window.setTimeout(() => {
      void purgeGuestSessionData(firebaseUser, profile, 'expired');
    }, remainingMs);
    return () => window.clearTimeout(timer);
  }, [firebaseUser, profile, purgeGuestSessionData]);

  // 2. Global Authenticated Listeners (Rooms, Blocked, Stickers, DirectChats, Friends, Directory, Reports)
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid || !profile?.uid) return;

    const handleListenerError = (err: unknown, path: string) => {
      if (isQuotaExceededError(err)) {
        setQuotaExceeded(true);
        return;
      }
      // Ignore permission errors fired during sign-out/account-switch teardown
      if (!auth.currentUser) {
        return;
      }
      console.warn(`Firestore snapshot listener error (${path}):`, err);
    };

    // Rooms
    const unsubRooms = onSnapshot(
      query(collection(db, 'rooms'), where('isActive', '==', true), limit(100)),
      (snap) => {
        const now = Date.now();
        const list = snap.docs
          .map((d) => d.data() as Room)
          .filter((r) => r.isFeatured || !r.expiresAt || r.expiresAt.toMillis() > now);
        const recent = recentlyCreatedRoomRef.current;
        if (recent && now - recent.createdAtMs < 15_000) {
          if (!list.some((r) => r.id === recent.room.id)) {
            list.push(recent.room);
          } else {
            recentlyCreatedRoomRef.current = null;
          }
        }
        if (list.length === 0) {
          localStorage.removeItem('nook_featured_rooms_seeded_v1');
        }
        setRooms(list);
        setRoomsLoaded(true);
      },
      (err) => handleListenerError(err, 'rooms')
    );

    // Blocked users
    const unsubBlocked = onSnapshot(
      query(collection(db, 'users', uid, 'blocked'), where('uid', '==', uid), limit(50)),
      (snap) => setBlockedUsers(snap.docs.map((d) => d.data() as BlockedUser)),
      (err) => handleListenerError(err, `users/${uid}/blocked`)
    );

    // Custom stickers
    const unsubStickers = onSnapshot(
      query(collection(db, 'users', uid, 'stickers'), where('uid', '==', uid), limit(25)),
      (snap) => {
        const now = Date.now();
        setCustomStickers(
          snap.docs
            .map((d) => d.data() as CustomSticker)
            .filter((s) => s.expiresAt.toMillis() > now)
        );
      },
      (err) => handleListenerError(err, `users/${uid}/stickers`)
    );

    // Direct Chats
    const unsubDirect = onSnapshot(
      query(
        collection(db, 'directChats'),
        where('participants', 'array-contains', uid),
        limit(35)
      ),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as DirectChat);
        list.sort(
          (a, b) =>
            (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0)
        );
        setDirectChats(list);
        setDirectChatsLoaded(true);
      },
      (err) => handleListenerError(err, 'directChats')
    );

    // Public Profiles Directory (filter out expired 24-hour guest profiles)
    const unsubProfiles = onSnapshot(
      query(collection(db, 'publicProfiles'), where('isPublic', '==', true), limit(60)),
      (snap) => {
        const now = Date.now();
        setPublicProfiles(
          snap.docs
            .map((d) => d.data() as PublicProfile)
            .filter((p) => {
              if (p.isRegistered) return true;
              const exp = getGuestExpiryMs(p);
              return exp === null || exp > now;
            })
        );
      },
      (err) => handleListenerError(err, 'publicProfiles')
    );

    // Friends (all signed-in users)
    const unsubFriends = onSnapshot(
      query(
        collection(db, 'friendRequests'),
        where('participants', 'array-contains', uid),
        limit(50)
      ),
      (snap) => {
        setFriendRequests(snap.docs.map((d) => d.data() as FriendRequest));
        setFriendRequestsLoaded(true);
      },
      (err) => handleListenerError(err, 'friendRequests')
    );

    // Multi-friend conference calls where current user is invited
    const unsubFriendCalls = onSnapshot(
      query(
        collection(db, 'friendCalls'),
        where('invitedUids', 'array-contains', uid),
        limit(15)
      ),
      (snap) => {
        const active = snap.docs
          .map((d) => d.data() as FriendCall)
          .filter((fc) => fc.status === 'active');
        active.sort((a, b) => (b.startedAtMs || 0) - (a.startedAtMs || 0));
        setFriendCalls(active);
      },
      (err) => {
        if (isQuotaExceededError(err)) setQuotaExceeded(true);
      }
    );

    // Reports (if Global Admin -> all; else rooms where user is host)
    const reportsQuery = isGlobalAdmin
      ? query(collection(db, 'reports'), limit(35))
      : query(collection(db, 'reports'), where('roomHostUid', '==', uid), limit(35));
    const unsubReports = onSnapshot(
      reportsQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ContentReport);
        list.sort(
          (a, b) =>
            (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)
        );
        setReports(list);
      },
      (err) => {
        if (isQuotaExceededError(err)) setQuotaExceeded(true);
      }
    );

    return () => {
      unsubRooms();
      unsubBlocked();
      unsubStickers();
      unsubDirect();
      unsubProfiles();
      unsubFriends();
      unsubFriendCalls();
      unsubReports();
    };
  }, [firebaseUser?.uid, profile?.uid, isGlobalAdmin]);

  // 3. Active Joined Room Message & Member Listeners (scoped strictly to joinedRoomId to prevent read fanout!)
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid || !joinedRoomId) return;

    const msgQ = query(
      collection(db, 'rooms', joinedRoomId, 'messages'),
      where('containerId', '==', joinedRoomId),
      limit(100)
    );
    const unsubMsgs = onSnapshot(
      msgQ,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ChatMessage);
        list.sort((a, b) => {
          const diff = getMessageSortTime(a) - getMessageSortTime(b);
          return diff !== 0 ? diff : a.id.localeCompare(b.id);
        });
        setRoomMessagesMap((prev) => ({ ...prev, [joinedRoomId]: list }));
      },
      (err) => {
        if (isQuotaExceededError(err)) setQuotaExceeded(true);
      }
    );

    const memQ = query(
      collection(db, 'rooms', joinedRoomId, 'members'),
      where('roomId', '==', joinedRoomId),
      limit(60)
    );
    const unsubMembers = onSnapshot(
      memQ,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as RoomMember);
        setRoomMembersMap((prev) => ({ ...prev, [joinedRoomId]: list }));
      },
      (err) => {
        if (isQuotaExceededError(err)) setQuotaExceeded(true);
      }
    );

    return () => {
      unsubMsgs();
      unsubMembers();
    };
  }, [firebaseUser?.uid, joinedRoomId]);

  // 4. Joined Room Presence & Mutes (stays active in background even while replying in 1-to-1 chats!)
  const viewedRoomId = activeView.kind === 'room' ? activeView.roomId : null;

  // Clean up if joined custom room is deleted or expired
  useEffect(() => {
    if (!roomsLoaded || !joinedRoomId) return;
    const recent = recentlyCreatedRoomRef.current;
    if (recent && recent.room.id === joinedRoomId && Date.now() - recent.createdAtMs < 15_000) {
      return;
    }
    if (!rooms.some((r) => r.id === joinedRoomId)) {
      joinedRoomIdRef.current = null;
      setJoinedRoomId(null);
      setInVideoStage(false);
      if (activeViewRef.current.kind === 'room' && activeViewRef.current.roomId === joinedRoomId) {
        activeViewRef.current = { kind: 'hub' };
        setActiveView({ kind: 'hub' });
      }
    }
  }, [roomsLoaded, rooms, joinedRoomId]);

  useEffect(() => {
    if (!firebaseUser || !profile || !joinedRoomId) {
      setActiveRoomMutes([]);
      return;
    }

    const uid = firebaseUser.uid;
    const memberRef = doc(db, 'rooms', joinedRoomId, 'members', uid);

    // Mark room online presence while joined (persists while toggled to 1-to-1 chats!)
    void setDoc(
      memberRef,
      {
        uid,
        roomId: joinedRoomId,
        guestName: profile.guestName,
        themeIndex: profile.themeIndex,
        photoDataUrl: profile.photoDataUrl || '',
        isRegistered: profile.isRegistered,
        isOnline: true,
        isTyping: false,
        inVideoStage: false,
        lastReadAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    // Persist local + server read cursor upon joining
    const now = Date.now();
    setReadCursors((prev) => {
      const next = { ...prev, [joinedRoomId]: now };
      void setDoc(doc(db, 'users', uid, 'private', 'readCursors'), {
        uid,
        cursors: next,
        updatedAt: serverTimestamp(),
      });
      return next;
    });

    // Listen to room mutes (admin sees all; room host filters by roomHostUid; regular guest queries their own mute)
    const joinedRoomObj = roomsRef.current.find((r) => r.id === joinedRoomId);
    const muteQ = isGlobalAdmin
      ? query(
          collection(db, 'rooms', joinedRoomId, 'mutes'),
          where('roomId', '==', joinedRoomId),
          limit(50)
        )
      : joinedRoomObj?.hostUid === uid
      ? query(
          collection(db, 'rooms', joinedRoomId, 'mutes'),
          where('roomId', '==', joinedRoomId),
          where('roomHostUid', '==', uid),
          limit(50)
        )
      : query(
          collection(db, 'rooms', joinedRoomId, 'mutes'),
          where('roomId', '==', joinedRoomId),
          where('uid', '==', uid),
          limit(5)
        );

    const unsubMutes = onSnapshot(
      muteQ,
      (snap) => setActiveRoomMutes(snap.docs.map((d) => d.data() as RoomMute)),
      (err) => {
        if (isQuotaExceededError(err)) setQuotaExceeded(true);
      }
    );

    return () => {
      unsubMutes();
      void updateDoc(memberRef, {
        isOnline: false,
        isTyping: false,
        inVideoStage: false,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joinedRoomId, firebaseUser?.uid]);

  // Mark messages seen & update readCursor ONLY while actively viewing the room (so background room accumulates unread badge!)
  useEffect(() => {
    const uid = firebaseUser?.uid;
    const guestName = profile?.guestName;
    if (!uid || !guestName || !viewedRoomId) return;
    const msgs = roomMessagesMap[viewedRoomId] || [];
    if (msgs.length === 0) return;

    const latestMsgMs = msgs[msgs.length - 1]?.createdAt?.toMillis?.() || 0;
    const targetCursor = Math.max(Date.now(), latestMsgMs + 500);
    setReadCursors((prev) => {
      const existing = prev[viewedRoomId] || 0;
      if (existing >= latestMsgMs && existing >= targetCursor - 5000) return prev;
      const next = { ...prev, [viewedRoomId]: targetCursor };
      void setDoc(doc(db, 'users', uid, 'private', 'readCursors'), {
        uid,
        cursors: next,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      return next;
    });

    // Update seenBy on up to 5 latest unseen messages from others (deduplicated per message ID)
    const unseen = msgs
      .filter(
        (m) =>
          m.type !== 'system' &&
          m.senderUid !== uid &&
          !blockedUids.has(m.senderUid) &&
          !(m.seenBy && m.seenBy[uid]) &&
          !seenWrittenIdsRef.current.has(`room:${viewedRoomId}:${m.id}`)
      )
      .slice(-5);

    unseen.forEach((m) => {
      seenWrittenIdsRef.current.add(`room:${viewedRoomId}:${m.id}`);
      void updateDoc(doc(db, 'rooms', viewedRoomId, 'messages', m.id), {
        [`seenBy.${uid}`]: guestName,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    });
  }, [viewedRoomId, roomMessagesMap, firebaseUser?.uid, profile?.guestName, blockedUids]);

  // 5. Active Direct Chat Messages & Calls Listener (Real-time WhatsApp-smooth sync)
  const enteredDirectChatId = activeView.kind === 'direct' ? activeView.chatId : null;
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid || !enteredDirectChatId) {
      setDirectMessages([]);
      setActiveDirectCall(null);
      return;
    }

    // Persist local + server read cursor when entering 1-to-1 chat (guarding server timestamp skew)
    const chatLastMs =
      directChatsRef.current.find((c) => c.id === enteredDirectChatId)?.lastMessageAt?.toMillis?.() || 0;
    const enteredNow = Math.max(Date.now() + 1500, chatLastMs + 1000);
    setReadCursors((prev) => {
      const next = { ...prev, [enteredDirectChatId]: enteredNow };
      void setDoc(doc(db, 'users', uid, 'private', 'readCursors'), {
        uid,
        cursors: next,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      return next;
    });

    // Query matches firestore.rules allow list (`request.auth.uid in existing().participants`) with zero composite index needed
    const qMsgs = query(
      collection(db, 'directChats', enteredDirectChatId, 'messages'),
      where('participants', 'array-contains', uid),
      limit(100)
    );
    const unsubMsgs = onSnapshot(
      qMsgs,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ChatMessage);
        list.sort((a, b) => {
          const diff = getMessageSortTime(a) - getMessageSortTime(b);
          return diff !== 0 ? diff : a.id.localeCompare(b.id);
        });
        setDirectMessages(list);
      },
      (err) => {
        if (isQuotaExceededError(err)) {
          setQuotaExceeded(true);
        } else {
          console.error('Direct chat messages listener error:', err);
        }
      }
    );

    const qCalls = query(
      collection(db, 'directChats', enteredDirectChatId, 'calls'),
      where('chatId', '==', enteredDirectChatId),
      limit(10)
    );
    const unsubCalls = onSnapshot(
      qCalls,
      (snap) => {
        const now = Date.now();
        const candidates = snap.docs
          .map((d) => d.data() as DirectCall)
          .filter((c) => {
            if (c.status !== 'ringing' && c.status !== 'connected') return false;
            const createdMs = c.createdAt?.toMillis?.() || now;
            // Ignore stale ringing calls older than 90s (e.g. closed tab)
            if (c.status === 'ringing' && now - createdMs > 90_000) return false;
            return true;
          })
          .sort((a, b) => (b.createdAt?.toMillis?.() || now) - (a.createdAt?.toMillis?.() || now));

        const active = candidates[0] || null;
        if (active && active.id === localPendingCallIdRef.current) {
          localPendingCallIdRef.current = null;
        }
        setActiveDirectCall((prev) => {
          if (active) return active;
          if (prev && prev.id === localPendingCallIdRef.current) return prev;
          return null;
        });
      },
      (err) => {
        if (isQuotaExceededError(err)) {
          setQuotaExceeded(true);
        } else {
          console.error('Direct chat calls listener error:', err);
        }
      }
    );

    return () => {
      unsubMsgs();
      unsubCalls();
    };
  }, [firebaseUser?.uid, enteredDirectChatId]);

  // Mark 1-to-1 direct messages seen & advance readCursor in real time
  useEffect(() => {
    const uid = firebaseUser?.uid;
    const guestName = profile?.guestName;
    if (!uid || !guestName || !enteredDirectChatId) return;
    if (directMessages.length === 0) return;

    const chatLastMs =
      directChatsRef.current.find((c) => c.id === enteredDirectChatId)?.lastMessageAt?.toMillis?.() || 0;
    const latestMsgMs = directMessages[directMessages.length - 1]?.createdAt?.toMillis?.() || 0;
    const targetCursor = Math.max(Date.now() + 1500, chatLastMs + 1000, latestMsgMs + 1000);
    setReadCursors((prev) => {
      const existing = prev[enteredDirectChatId] || 0;
      if (existing >= Math.max(chatLastMs, latestMsgMs) && existing >= targetCursor - 5000) {
        return prev;
      }
      const next = { ...prev, [enteredDirectChatId]: targetCursor };
      void setDoc(doc(db, 'users', uid, 'private', 'readCursors'), {
        uid,
        cursors: next,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      return next;
    });

    const unseen = directMessages
      .filter(
        (m) =>
          m.senderUid !== uid &&
          !blockedUids.has(m.senderUid) &&
          !(m.seenBy && m.seenBy[uid]) &&
          !seenWrittenIdsRef.current.has(`direct:${enteredDirectChatId}:${m.id}`)
      )
      .slice(-8);

    unseen.forEach((m) => {
      seenWrittenIdsRef.current.add(`direct:${enteredDirectChatId}:${m.id}`);
      void updateDoc(doc(db, 'directChats', enteredDirectChatId, 'messages', m.id), {
        [`seenBy.${uid}`]: guestName,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    });
  }, [enteredDirectChatId, directMessages, firebaseUser?.uid, profile?.guestName, blockedUids]);

  // Computed Room Lists, Unread Counts & Typing Indicators
  const featuredRooms = useMemo(() => {
    const order = FEATURED_ROOMS.map((f) => f.id);
    return rooms
      .filter((r) => r.isFeatured)
      .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  }, [rooms]);

  const customRooms = useMemo(
    () =>
      rooms
        .filter((r) => !r.isFeatured)
        .sort(
          (a, b) =>
            (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)
        ),
    [rooms]
  );

  const unreadByRoom = useMemo(() => {
    const result: Record<string, number> = {};
    const uid = firebaseUser?.uid;
    const now = Date.now();
    rooms.forEach((r) => {
      if (viewedRoomId === r.id) {
        result[r.id] = 0;
        return;
      }
      const cursor = readCursors[r.id] || 0;
      if (r.id === joinedRoomId) {
        const msgs = roomMessagesMap[r.id] || [];
        result[r.id] = msgs.filter(
          (m) =>
            m.type !== 'system' &&
            m.senderUid !== uid &&
            !blockedUids.has(m.senderUid) &&
            (!m.expiresAt || m.expiresAt.toMillis() > now) &&
            (m.createdAt?.toMillis?.() || 0) > cursor
        ).length;
      } else {
        const lastMs = r.lastMessageAt?.toMillis?.() || 0;
        result[r.id] = cursor > 0 && lastMs > cursor ? 1 : 0;
      }
    });
    return result;
  }, [rooms, roomMessagesMap, readCursors, viewedRoomId, joinedRoomId, firebaseUser?.uid, blockedUids]);

  const totalUnread = useMemo(
    () => Object.values(unreadByRoom).reduce((acc, n) => acc + n, 0),
    [unreadByRoom]
  );

  const typingByRoom = useMemo(() => {
    const map: Record<string, string[]> = {};
    const uid = firebaseUser?.uid;
    Object.entries(roomMembersMap).forEach(([rId, members]) => {
      map[rId] = members
        .filter((m) => m.isOnline && m.isTyping && m.uid !== uid && !blockedUids.has(m.uid))
        .map((m) => m.guestName);
    });
    return map;
  }, [roomMembersMap, firebaseUser?.uid, blockedUids]);

  const onlineCountByRoom = useMemo(() => {
    const map: Record<string, number> = {};
    Object.entries(roomMembersMap).forEach(([rId, members]) => {
      map[rId] = members.filter((m) => m.isOnline && !blockedUids.has(m.uid)).length;
    });
    return map;
  }, [roomMembersMap, blockedUids]);

  // Auth Actions
  const handleJoinGuest = async () => {
    setAuthError(null);
    const cleaned = sanitizeGuestName(welcomeGuestName);
    if (cleaned.length < 2 || cleaned.length > 24) {
      setAuthError('Please enter a Guest Name you will remember (2–24 characters).');
      return;
    }
    setJoinConfirmError(null);
    setJoinConfirm({
      mode: 'guest',
      initialName: cleaned,
      initialPhotoDataUrl: welcomePhoto,
      themeIndex,
      startInEditMode: false,
    });
  };

  const handleJoinGoogle = async () => {
    setAuthError(null);
    setAuthLoading('google');
    justConsentedOnWelcomeRef.current = true;
    awaitingGoogleConfirmRef.current = true;
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      justConsentedOnWelcomeRef.current = false;
      awaitingGoogleConfirmRef.current = false;
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (msg.includes('popup-blocked')) {
        setAuthError('Your browser blocked the Google Sign-In popup. Please allow popups for this site and try again.');
      } else if (msg.includes('popup-closed-by-user')) {
        setAuthError('Google Sign-In was closed before finishing. Please try again.');
      } else {
        setAuthError(msg);
      }
    } finally {
      setAuthLoading(null);
    }
  };

  const handleCancelJoinConfirm = async () => {
    const current = joinConfirm;
    awaitingGuestConfirmRef.current = false;
    setJoinConfirm(null);
    setJoinConfirmError(null);
    if (current?.mode === 'registered' || auth.currentUser?.isAnonymous) {
      await signOut(auth).catch(() => {});
    }
  };

  const handleDoItLaterJoinConfirm = async () => {
    if (!joinConfirm || joinConfirm.mode !== 'registered') return;
    setJoinConfirmError(null);
    setJoinConfirmSubmitting(true);
    try {
      const { user, isNewProfile, existingProfile, initialName, initialPhotoDataUrl, initialStatusText, themeIndex: confirmTheme } = joinConfirm;
      const rawName = sanitizeGuestName(existingProfile?.guestName || initialName || user.displayName || '');
      const safeName = rawName.length >= 2 ? rawName.slice(0, 24) : 'Nook User';
      const existingNookId = existingProfile?.nookId ? sanitizeNookId(existingProfile.nookId) : '';
      const safePhoto = existingProfile?.photoDataUrl || initialPhotoDataUrl || user.photoURL || '';
      const safeStatus = (existingProfile?.statusText || initialStatusText || '').trim().slice(0, 80);

      if (user.email) {
        await claimUniqueEmail(user.uid, user.email);
      }

      if (!existingNookId) {
        localStorage.setItem(`nook_id_deferred_${user.uid}`, 'true');
      }

      const profRef = doc(db, 'publicProfiles', user.uid);
      let loadedProfile: PublicProfile;
      if (isNewProfile || !existingProfile) {
        const newProfile: PublicProfile = {
          uid: user.uid,
          guestName: safeName,
          nookId: '',
          themeIndex: confirmTheme,
          photoDataUrl: safePhoto,
          statusText: safeStatus,
          friendCount: 0,
          isRegistered: true,
          isPublic: true,
          isOnline: true,
        };
        await setDoc(profRef, {
          ...newProfile,
          lastSeenAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        loadedProfile = newProfile;
      } else {
        await updateDoc(profRef, {
          isRegistered: true,
          isOnline: true,
          lastSeenAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        loadedProfile = {
          ...existingProfile,
          isRegistered: true,
          isOnline: true,
        };
      }

      setThemeIndex(loadedProfile.themeIndex);
      setJoinConfirm(null);
      await completeSessionBootstrap(user, loadedProfile);
      showToast('Welcome to Nook! You can customize your profile & Nook ID anytime in Profile.');
    } catch (err) {
      if (isQuotaExceededError(err)) {
        setQuotaExceeded(true);
        setJoinConfirmError(
          'Daily free-tier database read limit has been reached. Quota resets at midnight Pacific time, or upgrade the database in Firebase Console.'
        );
      } else {
        setJoinConfirmError(
          err instanceof Error ? err.message : 'Could not complete sign-in. Please try again.'
        );
      }
    } finally {
      setJoinConfirmSubmitting(false);
    }
  };

  const handleProceedJoinConfirm = async (payload: JoinConfirmPayload) => {
    if (!joinConfirm) return;
    setJoinConfirmError(null);
    setJoinConfirmSubmitting(true);
    try {
      const safeName = sanitizeGuestName(payload.guestName);
      if (safeName.length < 2 || safeName.length > 24) {
        setJoinConfirmError('Please enter a name between 2 and 24 characters.');
        return;
      }

      if (joinConfirm.mode === 'guest') {
        setWelcomeGuestName(safeName);
        setWelcomePhoto(payload.photoDataUrl);
        welcomeGuestNameRef.current = safeName;
        welcomePhotoRef.current = payload.photoDataUrl;
        justConsentedOnWelcomeRef.current = true;
        awaitingGuestConfirmRef.current = true;
        setAuthLoading('guest');
        try {
          let guestUser = auth.currentUser;
          if (!guestUser || !guestUser.isAnonymous) {
            const cred = await signInAnonymously(auth);
            guestUser = cred.user;
          }

          // Map Guest Name to a unique cryptographic session token with a strict 24-hour TTL
          const guestExpiresAt = makeExpires24h();
          const sessionToken = generateGuestSessionToken();
          const { usernameHash } = await claimUniqueGuestName(guestUser.uid, safeName, {
            sessionToken,
            expiresAt: guestExpiresAt,
          });

          const newProfile: PublicProfile = {
            uid: guestUser.uid,
            guestName: safeName,
            themeIndex: joinConfirm.themeIndex,
            photoDataUrl: payload.photoDataUrl || '',
            statusText: '',
            friendCount: 0,
            isRegistered: false,
            isPublic: true,
            isOnline: true,
            sessionToken,
            expiresAt: guestExpiresAt,
          };

          const guestBatch = writeBatch(db);
          guestBatch.set(doc(db, 'guestSessions', sessionToken), {
            sessionToken,
            uid: guestUser.uid,
            guestName: safeName,
            usernameHash,
            expiresAt: guestExpiresAt,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          guestBatch.set(doc(db, 'publicProfiles', guestUser.uid), {
            ...newProfile,
            lastSeenAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await guestBatch.commit();

          localStorage.setItem(guestSessionStorageKey(guestUser.uid), sessionToken);
          localStorage.setItem(
            guestExpiryStorageKey(guestUser.uid),
            String(guestExpiresAt.toMillis())
          );
          awaitingGuestConfirmRef.current = false;
          setJoinConfirm(null);
          await completeSessionBootstrap(guestUser, newProfile);
        } catch (err) {
          justConsentedOnWelcomeRef.current = false;
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('operation-not-allowed') || msg.includes('admin-restricted-operation')) {
            awaitingGuestConfirmRef.current = false;
            setJoinConfirmError(
              'Anonymous guest sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method → Anonymous → Enable). You can enable it there or click "Join with Google".'
            );
          } else {
            setJoinConfirmError(msg);
          }
        } finally {
          setAuthLoading(null);
        }
        return;
      }

      // Registered Google user confirmation: display name can repeat; enforce unique Nook ID and unique email
      const { user, isNewProfile, existingProfile, themeIndex: confirmTheme } = joinConfirm;
      const cleanNookId = sanitizeNookId(payload.nookId);
      if (!isValidNookId(cleanNookId)) {
        setJoinConfirmError(
          'Please choose a unique Nook ID (3–20 lowercase letters, numbers, or underscores).'
        );
        return;
      }

      if (user.email) {
        await claimUniqueEmail(user.uid, user.email);
      }
      const verifiedNookId = await claimUniqueNookId(
        user.uid,
        cleanNookId,
        existingProfile?.nookId
      );

      const profRef = doc(db, 'publicProfiles', user.uid);
      const cleanStatus = payload.statusText.trim().slice(0, 80);

      let loadedProfile: PublicProfile;
      if (isNewProfile || !existingProfile) {
        const newProfile: PublicProfile = {
          uid: user.uid,
          guestName: safeName,
          nookId: verifiedNookId,
          themeIndex: confirmTheme,
          photoDataUrl: payload.photoDataUrl || '',
          statusText: cleanStatus,
          friendCount: 0,
          isRegistered: true,
          isPublic: true,
          isOnline: true,
        };
        await setDoc(profRef, {
          ...newProfile,
          lastSeenAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        loadedProfile = newProfile;
      } else {
        await updateDoc(profRef, {
          guestName: safeName,
          nookId: verifiedNookId,
          photoDataUrl: payload.photoDataUrl || '',
          statusText: cleanStatus,
          themeIndex: confirmTheme,
          isRegistered: true,
          isOnline: true,
          lastSeenAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        loadedProfile = {
          ...existingProfile,
          guestName: safeName,
          nookId: verifiedNookId,
          photoDataUrl: payload.photoDataUrl || '',
          statusText: cleanStatus,
          themeIndex: confirmTheme,
          isRegistered: true,
          isOnline: true,
        };
      }

      localStorage.removeItem(`nook_id_deferred_${user.uid}`);
      setThemeIndex(loadedProfile.themeIndex);
      setJoinConfirm(null);
      await completeSessionBootstrap(user, loadedProfile);
    } catch (err) {
      if (isQuotaExceededError(err)) {
        setQuotaExceeded(true);
        setJoinConfirmError(
          'Daily free-tier database read limit has been reached. Quota resets at midnight Pacific time, or upgrade the database in Firebase Console.'
        );
      } else {
        setJoinConfirmError(
          err instanceof Error ? err.message : 'Could not complete sign-in. Please try again.'
        );
      }
    } finally {
      setJoinConfirmSubmitting(false);
    }
  };

  const handleUpgradeWithGoogle = async () => {
    if (!firebaseUser || !profile) return;
    if (profile.isRegistered) {
      showToast('Your account is already registered.');
      return;
    }
    const previousAnonUid = firebaseUser.isAnonymous ? firebaseUser.uid : null;
    try {
      const cred = await linkWithPopup(firebaseUser, googleProvider);
      // Force-refresh ID token so Firestore rules immediately see email_verified & Google sign-in provider
      await cred.user.getIdToken(true);
      const nextEmail = accountEmail || cred.user.email || '';
      if (nextEmail) {
        await claimUniqueEmail(cred.user.uid, nextEmail);
      }
      const assignedNookId = await claimAutoNookId(
        cred.user.uid,
        profile.guestName,
        cred.user.email
      );
      await updateDoc(doc(db, 'publicProfiles', cred.user.uid), {
        isRegistered: true,
        nookId: assignedNookId,
        sessionToken: '',
        updatedAt: serverTimestamp(),
      });
      // Release old 24-hour guest session token & display-name claim once upgraded to registered Google account
      const oldSessionToken =
        profile.sessionToken ||
        localStorage.getItem(guestSessionStorageKey(cred.user.uid)) ||
        (previousAnonUid ? localStorage.getItem(guestSessionStorageKey(previousAnonUid)) : '') ||
        '';
      if (isValidGuestSessionToken(oldSessionToken)) {
        void deleteDoc(doc(db, 'guestSessions', oldSessionToken)).catch(() => {});
      }
      localStorage.removeItem(guestExpiryStorageKey(cred.user.uid));
      localStorage.removeItem(guestSessionStorageKey(cred.user.uid));
      if (previousAnonUid) {
        localStorage.removeItem(guestExpiryStorageKey(previousAnonUid));
        localStorage.removeItem(guestSessionStorageKey(previousAnonUid));
      }
      const prevGuestName = sanitizeGuestName(profile.guestName);
      if (prevGuestName.length >= 2) {
        const oldHash = await hashUsernameKey(prevGuestName);
        void deleteDoc(doc(db, 'usernames', oldHash)).catch(() => {});
      }
      if (nextEmail) {
        await updateDoc(doc(db, 'users', cred.user.uid, 'private', 'account'), {
          email: nextEmail,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        setAccountEmail(nextEmail);
      }
      setProfile((prev) =>
        prev ? { ...prev, isRegistered: true, nookId: assignedNookId, sessionToken: '' } : prev
      );
      showToast(`Registered! Your Nook ID is @${assignedNookId} (editable in Profile).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('credential-already-in-use')) {
        // Account is already registered once — clean up temporary guest session token, display-name claim & profile, then sign into existing account
        if (previousAnonUid) {
          const oldToken =
            profile.sessionToken ||
            localStorage.getItem(guestSessionStorageKey(previousAnonUid)) ||
            '';
          if (isValidGuestSessionToken(oldToken)) {
            await deleteDoc(doc(db, 'guestSessions', oldToken)).catch(() => {});
          }
          localStorage.removeItem(guestExpiryStorageKey(previousAnonUid));
          localStorage.removeItem(guestSessionStorageKey(previousAnonUid));
          const prevGuestName = sanitizeGuestName(profile.guestName);
          if (prevGuestName.length >= 2) {
            const oldHash = await hashUsernameKey(prevGuestName);
            await deleteDoc(doc(db, 'usernames', oldHash)).catch(() => {});
          }
          await deleteDoc(doc(db, 'publicProfiles', previousAnonUid)).catch(() => {});
        }
        const pendingCred = GoogleAuthProvider.credentialFromError(err as never);
        if (pendingCred) {
          await signInWithCredential(auth, pendingCred);
        } else {
          await signInWithPopup(auth, googleProvider);
        }
        showToast('This Google account is already registered. Signed in to your existing account.');
      } else {
        throw err;
      }
    }
  };

  // Create Room
  const handleCreateRoom = async (data: {
    name: string;
    topic: string;
    icon: RoomIconType;
    themeIndex: number;
    videoEnabled: boolean;
    notifyJoinLeave: boolean;
  }) => {
    if (!firebaseUser || !profile) {
      throw new Error('Please sign in first before creating a room.');
    }
    const cleanName = data.name.trim().slice(0, 32);
    const cleanTopic = data.topic.trim().slice(0, 80);
    const rawHostName = sanitizeGuestName(profile.guestName || 'Host').slice(0, 24);
    const safeHostName = rawHostName.length >= 2 ? rawHostName : 'Host';
    const safeThemeIndex = Math.max(0, Math.min(5, Math.round(data.themeIndex)));
    const roomId = `room_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newRoom: Room = {
      id: roomId,
      name: cleanName,
      topic: cleanTopic,
      icon: data.icon,
      themeIndex: safeThemeIndex,
      videoEnabled: Boolean(data.videoEnabled),
      notifyJoinLeave: Boolean(data.notifyJoinLeave),
      isFeatured: false,
      isActive: true,
      hostUid: firebaseUser.uid,
      hostName: safeHostName,
      expiresAt: makeExpires24h(),
    };
    try {
      await setDoc(doc(db, 'rooms', roomId), {
        ...newRoom,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      recentlyCreatedRoomRef.current = { room: newRoom, createdAtMs: Date.now() };
      setRooms((prev) => {
        if (prev.some((r) => r.id === roomId)) return prev;
        const next = [...prev, newRoom];
        roomsRef.current = next;
        return next;
      });
      if (joinedRoomIdRef.current) {
        void postRoomSystemEvent(joinedRoomIdRef.current, 'leave');
      }
      enterRoomImmediate(roomId, newRoom.notifyJoinLeave);
      showToast(`Created "${newRoom.name}".`);
    } catch (err) {
      if (isQuotaExceededError(err)) {
        setQuotaExceeded(true);
        throw new Error('Daily database limit reached. Please try again later.');
      }
      console.error('Create room error:', err);
      const code = (err as { code?: string })?.code;
      throw new Error(
        code === 'permission-denied'
          ? 'Could not create room due to permissions. Check the room name and topic and try again.'
          : 'Could not create room right now. Please try again.'
      );
    }
  };

  // Delete Custom Room (Creator / Host or Global Admin)
  const handleConfirmDeleteRoom = async () => {
    if (!firebaseUser || !deleteRoomTarget) return;
    const target = deleteRoomTarget;
    if (target.isFeatured || (target.hostUid !== firebaseUser.uid && !isGlobalAdmin)) {
      setDeleteRoomTarget(null);
      return;
    }
    try {
      await deleteDoc(doc(db, 'rooms', target.id));
      if (joinedRoomIdRef.current === target.id) {
        joinedRoomIdRef.current = null;
        setJoinedRoomId(null);
        setInVideoStage(false);
      }
      if (activeViewRef.current.kind === 'room' && activeViewRef.current.roomId === target.id) {
        activeViewRef.current = { kind: 'hub' };
        setActiveView({ kind: 'hub' });
      }
      setDeleteRoomTarget(null);
      showToast(`Deleted "${target.name}".`);
    } catch (err) {
      setDeleteRoomTarget(null);
      handleFirestoreError(err, OperationType.DELETE, `rooms/${target.id}`);
    }
  };

  // Send Message (Room or Direct)
  const sendChatMessage = async (
    targetKind: 'room' | 'direct',
    containerId: string,
    payload: {
      type: MessageType;
      text?: string;
      mediaUrl?: string;
      mediaDurationSec?: number;
      gifId?: string;
      sticker?: StickerPayload;
      replyTo?: ReplyPayload;
    },
    participants?: string[]
  ) => {
    if (!firebaseUser || !profile) return;
    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const room = targetKind === 'room' ? rooms.find((r) => r.id === containerId) : undefined;
    const msgDoc: Record<string, unknown> = {
      id: msgId,
      containerId,
      senderUid: firebaseUser.uid,
      senderName: profile.guestName,
      senderThemeIndex: profile.themeIndex,
      senderPhoto: profile.photoDataUrl || '',
      senderIsRegistered: profile.isRegistered,
      senderIsHost: room ? room.hostUid === firebaseUser.uid : false,
      type: payload.type,
      reactions: {},
      seenBy: {},
      expiresAt: makeExpires24h(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.text !== undefined) msgDoc.text = payload.text;
    if (payload.mediaUrl !== undefined) msgDoc.mediaUrl = payload.mediaUrl;
    if (payload.mediaDurationSec !== undefined) msgDoc.mediaDurationSec = payload.mediaDurationSec;
    if (payload.gifId !== undefined) msgDoc.gifId = payload.gifId;
    if (payload.sticker !== undefined) {
      const cleanSticker: Record<string, unknown> = {
        kind: payload.sticker.kind,
        shape: payload.sticker.shape,
      };
      if (payload.sticker.id) cleanSticker.id = payload.sticker.id;
      if (payload.sticker.label !== undefined) cleanSticker.label = payload.sticker.label;
      if (payload.sticker.colorHex) cleanSticker.colorHex = payload.sticker.colorHex;
      if (payload.sticker.imageDataUrl) cleanSticker.imageDataUrl = payload.sticker.imageDataUrl;
      msgDoc.sticker = cleanSticker;
    }
    if (payload.replyTo !== undefined) msgDoc.replyTo = payload.replyTo;
    if (participants) msgDoc.participants = participants;

    const colPath =
      targetKind === 'room'
        ? `rooms/${containerId}/messages`
        : `directChats/${containerId}/messages`;

    try {
      await setDoc(doc(db, colPath, msgId), msgDoc);
      const previewText =
        payload.text?.slice(0, 80) ||
        (payload.type === 'photo'
          ? 'Sent a photo'
          : payload.type === 'video'
          ? 'Sent a video'
          : payload.type === 'audio'
          ? `Voice message (${payload.mediaDurationSec || 1}s)`
          : payload.type === 'gif'
          ? 'Sent a GIF'
          : 'Sent a sticker');

      if (targetKind === 'room') {
        void updateDoc(doc(db, 'rooms', containerId), {
          lastMessageAt: serverTimestamp(),
          lastMessagePreview: previewText,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      } else {
        // Advance own read cursor slightly ahead so own sent message never flags unread
        const cursorTs = Date.now() + 3000;
        setReadCursors((prev) => {
          const next = { ...prev, [containerId]: cursorTs };
          void setDoc(doc(db, 'users', firebaseUser.uid, 'private', 'readCursors'), {
            uid: firebaseUser.uid,
            cursors: next,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
          return next;
        });
        void updateDoc(doc(db, 'directChats', containerId), {
          lastMessageText: previewText,
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `${colPath}/${msgId}`);
    }
  };

  const handleToggleReaction = async (
    targetKind: 'room' | 'direct',
    containerId: string,
    message: ChatMessage,
    emoji: string
  ) => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const currentReactions = { ...(message.reactions || {}) };
    const currentList = Array.isArray(currentReactions[emoji]) ? [...currentReactions[emoji]] : [];
    const idx = currentList.indexOf(uid);
    if (idx >= 0) {
      currentList.splice(idx, 1);
    } else {
      currentList.push(uid);
    }
    if (currentList.length === 0) {
      delete currentReactions[emoji];
    } else {
      currentReactions[emoji] = currentList;
    }

    const path =
      targetKind === 'room'
        ? `rooms/${containerId}/messages/${message.id}`
        : `directChats/${containerId}/messages/${message.id}`;
    try {
      await updateDoc(doc(db, path), {
        reactions: currentReactions,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleDeleteMessage = async (
    targetKind: 'room' | 'direct',
    containerId: string,
    message: ChatMessage
  ) => {
    const path =
      targetKind === 'room'
        ? `rooms/${containerId}/messages/${message.id}`
        : `directChats/${containerId}/messages/${message.id}`;
    try {
      await deleteDoc(doc(db, path));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  // Ensure an active 1-to-1 Direct Chat exists between accepted Friends
  const ensureActiveDirectChatForFriend = async (target: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
  }): Promise<string | null> => {
    if (!firebaseUser || !profile || target.uid === firebaseUser.uid) return null;
    const chatId = pairId(firebaseUser.uid, target.uid);
    const liveTarget = publicProfiles.find((p) => p.uid === target.uid);
    const targetName = liveTarget?.guestName || target.guestName;
    const targetTheme = liveTarget?.themeIndex ?? target.themeIndex;
    const targetPhoto = liveTarget?.photoDataUrl ?? target.photoDataUrl ?? '';

    const chatRef = doc(db, 'directChats', chatId);
    const snap = await getDoc(chatRef);
    if (snap.exists()) {
      const existing = snap.data() as DirectChat;
      if (existing.status !== 'active') {
        await updateDoc(chatRef, {
          status: 'active',
          updatedAt: serverTimestamp(),
        });
        setDirectChats((prev) =>
          prev.some((c) => c.id === chatId)
            ? prev.map((c) => (c.id === chatId ? { ...c, status: 'active' } : c))
            : [{ ...existing, status: 'active' }, ...prev]
        );
      }
      return chatId;
    }

    const participants = [firebaseUser.uid, target.uid].sort();
    const newChat: DirectChat = {
      id: chatId,
      participants,
      requesterUid: firebaseUser.uid,
      recipientUid: target.uid,
      requesterName: profile.guestName,
      recipientName: targetName,
      requesterThemeIndex: profile.themeIndex,
      recipientThemeIndex: targetTheme,
      requesterPhoto: profile.photoDataUrl || '',
      recipientPhoto: targetPhoto,
      status: 'active',
    };
    await setDoc(chatRef, {
      ...newChat,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setDirectChats((prev) => (prev.some((c) => c.id === chatId) ? prev : [newChat, ...prev]));
    return chatId;
  };

  const handleOpenDirectChatWithFriend = async (target: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
  }) => {
    try {
      const chatId = await ensureActiveDirectChatForFriend(target);
      if (chatId) {
        navigateToView({ kind: 'direct', chatId });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not open 1-to-1 chat.');
    }
  };

  // Direct Chat Mutual Consent Flow (Instant if already Friends!)
  const handleRequestDirectChat = async (target: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
  }) => {
    if (!firebaseUser || !profile || target.uid === firebaseUser.uid) return;
    const chatId = pairId(firebaseUser.uid, target.uid);

    // If already accepted Friends, immediately open/activate their 1-to-1 chat!
    const isAcceptedFriend = friendRequests.some(
      (f) => f.id === chatId && f.status === 'accepted'
    );
    if (isAcceptedFriend) {
      await handleOpenDirectChatWithFriend(target);
      return;
    }

    const existing = directChats.find((c) => c.id === chatId);
    if (existing) {
      if (existing.status === 'active') {
        navigateToView({ kind: 'direct', chatId });
        return;
      }
      if (existing.status === 'pending') {
        showToast('Private chat request is already pending.');
        return;
      }
      if (existing.status === 'declined') {
        showToast('This private chat request was declined and cannot be re-sent.');
        return;
      }
    }

    try {
      const snap = await getDoc(doc(db, 'directChats', chatId));
      if (snap.exists()) {
        const d = snap.data() as DirectChat;
        if (d.status === 'declined') {
          showToast('This private chat request was declined.');
          return;
        }
        if (d.status === 'active') {
          navigateToView({ kind: 'direct', chatId });
          return;
        }
        if (d.status === 'pending') {
          showToast('Private chat request is already pending.');
          return;
        }
      }
      await setDoc(doc(db, 'directChats', chatId), {
        id: chatId,
        participants: [firebaseUser.uid, target.uid].sort(),
        requesterUid: firebaseUser.uid,
        recipientUid: target.uid,
        requesterName: profile.guestName,
        recipientName: target.guestName,
        requesterThemeIndex: profile.themeIndex,
        recipientThemeIndex: target.themeIndex,
        requesterPhoto: profile.photoDataUrl || '',
        recipientPhoto: target.photoDataUrl || '',
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(`Private chat request sent to ${target.guestName}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `directChats/${chatId}`);
    }
  };

  // Accept 1-to-1 Chat Request -> activates chat (and only syncs Friends if BOTH users are registered)
  const handleAcceptDirectChatRequest = async (chat: DirectChat) => {
    if (!firebaseUser || !profile) return;
    const isReq = chat.requesterUid === firebaseUser.uid;
    const otherUid = isReq ? chat.recipientUid : chat.requesterUid;
    const liveOther = profilesByUid.get(otherUid);
    const otherName = liveOther?.guestName || (isReq ? chat.recipientName : chat.requesterName);
    const bothRegistered = Boolean(profile.isRegistered && liveOther?.isRegistered);

    try {
      await updateDoc(doc(db, 'directChats', chat.id), {
        status: 'active',
        updatedAt: serverTimestamp(),
      });
      setDirectChats((prev) =>
        prev.map((c) => (c.id === chat.id ? { ...c, status: 'active' } : c))
      );

      // Only add to Friends list when BOTH users have registered accounts
      if (bothRegistered) {
        const reqRef = doc(db, 'friendRequests', chat.id);
        try {
          const existingSnap = await getDoc(reqRef);
          if (existingSnap.exists()) {
            const existingData = existingSnap.data() as FriendRequest;
            if (existingData.status !== 'accepted') {
              await updateDoc(reqRef, {
                status: 'accepted',
                updatedAt: serverTimestamp(),
              });
            }
          } else {
            await setDoc(reqRef, {
              id: chat.id,
              participants: chat.participants,
              fromUid: chat.requesterUid,
              toUid: chat.recipientUid,
              fromName: chat.requesterName,
              toName: chat.recipientName,
              fromThemeIndex: chat.requesterThemeIndex,
              toThemeIndex: chat.recipientThemeIndex,
              fromPhoto: chat.requesterPhoto || '',
              toPhoto: chat.recipientPhoto || '',
              status: 'accepted',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          setFriendRequests((prev) =>
            prev.some((f) => f.id === chat.id)
              ? prev.map((f) => (f.id === chat.id ? { ...f, status: 'accepted' } : f))
              : [
                  {
                    id: chat.id,
                    participants: chat.participants,
                    fromUid: chat.requesterUid,
                    toUid: chat.recipientUid,
                    fromName: chat.requesterName,
                    toName: chat.recipientName,
                    fromThemeIndex: chat.requesterThemeIndex,
                    toThemeIndex: chat.recipientThemeIndex,
                    fromPhoto: chat.requesterPhoto || '',
                    toPhoto: chat.recipientPhoto || '',
                    status: 'accepted',
                  },
                  ...prev,
                ]
          );
        } catch {
          // Ignore sync retry
        }
      }

      setInboxOpen(false);
      navigateToView({ kind: 'direct', chatId: chat.id });
      showToast(
        bothRegistered
          ? `${otherName} accepted & added to your Friends list!`
          : `1-to-1 private chat with ${otherName} is now active!`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not accept chat request.');
    }
  };

  // Remove Friend (removes both friendship record and 1-to-1 chat link)
  const handleRemoveFriend = async (friend: FriendSummary) => {
    if (!firebaseUser) return;
    const id = pairId(firebaseUser.uid, friend.uid);
    await Promise.all([
      deleteDoc(doc(db, 'friendRequests', id)).catch(() => {}),
      deleteDoc(doc(db, 'directChats', id)).catch(() => {}),
    ]);
    setFriendRequests((prev) => prev.filter((f) => f.id !== id));
    setDirectChats((prev) => prev.filter((c) => c.id !== id));
    if (activeView.kind === 'direct' && activeView.chatId === id) {
      setActiveView({ kind: 'hub' });
    }
    showToast(`Removed ${friend.guestName} from Friends.`);
  };

  // Accept Friend Request (Registered users only) -> adds to Friend List & activates 1-to-1 chat
  const handleAcceptFriendRequest = async (req: FriendRequest) => {
    if (!firebaseUser || !profile) return;
    if (!profile.isRegistered) {
      showToast('Please register with Google first to accept friend requests.');
      setProfileModalState({ open: true, tab: 'friends' });
      return;
    }

    const friendUid = req.fromUid === firebaseUser.uid ? req.toUid : req.fromUid;
    const liveOther = profilesByUid.get(friendUid);
    if (liveOther && !liveOther.isRegistered) {
      showToast('Only registered users can be added as friends.');
      return;
    }

    try {
      await updateDoc(doc(db, 'friendRequests', req.id), {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });
      setFriendRequests((prev) =>
        prev.some((f) => f.id === req.id)
          ? prev.map((f) => (f.id === req.id ? { ...f, status: 'accepted' } : f))
          : [{ ...req, status: 'accepted' }, ...prev]
      );

      const friendName = liveOther?.guestName || (req.fromUid === firebaseUser.uid ? req.toName : req.fromName);
      const friendTheme =
        liveOther?.themeIndex ?? (req.fromUid === firebaseUser.uid ? req.toThemeIndex : req.fromThemeIndex);
      const friendPhoto =
        liveOther?.photoDataUrl ?? (req.fromUid === firebaseUser.uid ? req.toPhoto : req.fromPhoto);

      // Activate their 1-to-1 chat so friends can message right away
      await ensureActiveDirectChatForFriend({
        uid: friendUid,
        guestName: friendName,
        themeIndex: friendTheme,
        photoDataUrl: friendPhoto,
      }).catch(() => {});

      showToast(`${friendName} added to your Friends list! You can now chat 1-to-1.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not accept friend request.');
      throw err;
    }
  };

  // Friends Actions (Strictly Registered Users Only — both sender & recipient must be registered)
  const handleFriendAction = async (target: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
    isRegistered: boolean;
  }) => {
    if (!firebaseUser || !profile || target.uid === firebaseUser.uid) return;

    if (!profile.isRegistered) {
      showToast('Please register with Google first to send or accept friend requests.');
      setProfileModalState({ open: true, tab: 'friends' });
      return;
    }

    const liveTarget = profilesByUid.get(target.uid);
    const targetIsRegistered = liveTarget ? liveTarget.isRegistered : target.isRegistered;
    if (!targetIsRegistered) {
      showToast('Only registered users can be added as friends.');
      return;
    }

    const reqId = pairId(firebaseUser.uid, target.uid);

    try {
      let existing = friendRequests.find((f) => f.id === reqId);
      if (!existing) {
        const snap = await getDoc(doc(db, 'friendRequests', reqId));
        if (snap.exists()) {
          existing = snap.data() as FriendRequest;
        }
      }
      if (existing) {
        if (existing.status === 'pending' && existing.toUid === firebaseUser.uid) {
          await handleAcceptFriendRequest(existing);
        } else if (existing.status === 'accepted') {
          showToast(`You are already Friends with ${target.guestName}.`);
        } else {
          showToast('Friend request already sent.');
        }
        return;
      }

      await setDoc(doc(db, 'friendRequests', reqId), {
        id: reqId,
        participants: [firebaseUser.uid, target.uid].sort(),
        fromUid: firebaseUser.uid,
        toUid: target.uid,
        fromName: profile.guestName,
        toName: target.guestName,
        fromThemeIndex: profile.themeIndex,
        toThemeIndex: target.themeIndex,
        fromPhoto: profile.photoDataUrl || '',
        toPhoto: target.photoDataUrl || '',
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(`Friend request sent to ${target.guestName}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update friend request.');
    }
  };

  // Block / Unblock
  const handleConfirmBlockToggle = async () => {
    if (!firebaseUser || !blockConfirmTarget) return;
    const uid = firebaseUser.uid;
    const { uid: targetUid, guestName: targetName, isBlocked } = blockConfirmTarget;
    try {
      if (isBlocked) {
        await deleteDoc(doc(db, 'users', uid, 'blocked', targetUid));
        showToast(`Unblocked ${targetName}.`);
      } else {
        await setDoc(doc(db, 'users', uid, 'blocked', targetUid), {
          uid,
          blockedUid: targetUid,
          blockedGuestName: targetName,
          createdAt: serverTimestamp(),
        });
        if (
          activeView.kind === 'direct' &&
          activeView.chatId === pairId(uid, targetUid)
        ) {
          setActiveView({ kind: 'hub' });
        }
        showToast(`Blocked ${targetName} across all rooms.`);
      }
    } finally {
      setBlockConfirmTarget(null);
    }
  };

  // Report & Mute
  const handleSubmitReport = async (reason: ReportReason, details: string) => {
    if (!firebaseUser || !profile || !reportTarget || activeView.kind !== 'room') return;
    const room = rooms.find((r) => r.id === activeView.roomId);
    if (!room) return;
    const repId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await setDoc(doc(db, 'reports', repId), {
      id: repId,
      roomId: room.id,
      roomHostUid: room.hostUid,
      messageId: reportTarget.id,
      messageSnippet: (reportTarget.text || `[${reportTarget.type}]`).slice(0, 180),
      reportedUid: reportTarget.senderUid,
      reportedName: reportTarget.senderName,
      reporterUid: firebaseUser.uid,
      reporterName: profile.guestName,
      reason,
      details,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    showToast('Report submitted to Room Host & Moderation.');
  };

  const handleMuteGuestInRoom = async (
    roomId: string,
    target: { uid: string; guestName: string },
    minutes: number,
    reason: string
  ) => {
    if (!firebaseUser) return;
    const room = rooms.find((r) => r.id === roomId);
    if (!room) return;
    const mutedUntil = Timestamp.fromMillis(Date.now() + minutes * 60 * 1000);
    await setDoc(doc(db, 'rooms', roomId, 'mutes', target.uid), {
      uid: target.uid,
      roomId,
      roomHostUid: room.hostUid,
      mutedGuestName: target.guestName,
      mutedByUid: firebaseUser.uid,
      reason,
      mutedUntil,
      createdAt: serverTimestamp(),
    });
    showToast(`Muted ${target.guestName} for ${minutes} min.`);
  };

  // Delete Account & Personal Data
  const handleDeleteAccount = async () => {
    if (!firebaseUser) return;
    if (profile && !profile.isRegistered) {
      if (joinedRoomIdRef.current) {
        await postRoomSystemEvent(joinedRoomIdRef.current, 'leave');
      }
      await purgeGuestSessionData(firebaseUser, profile, 'manual');
      showToast('Your Guest Name has been reset and all data from this Guest ID has been deleted.');
      return;
    }
    const uid = firebaseUser.uid;
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'publicProfiles', uid));
      batch.delete(doc(db, 'users', uid, 'private', 'account'));
      batch.delete(doc(db, 'users', uid, 'private', 'readCursors'));

      const blockedSnap = await getDocs(query(collection(db, 'users', uid, 'blocked'), where('uid', '==', uid)));
      blockedSnap.docs.forEach((d) => batch.delete(d.ref));

      const stickerSnap = await getDocs(query(collection(db, 'users', uid, 'stickers'), where('uid', '==', uid)));
      stickerSnap.docs.forEach((d) => batch.delete(d.ref));

      rooms.forEach((r) => {
        batch.delete(doc(db, 'rooms', r.id, 'members', uid));
        if (!r.isFeatured && r.hostUid === uid) {
          batch.delete(doc(db, 'rooms', r.id));
        }
      });

      friendRequests.forEach((f) => {
        batch.delete(doc(db, 'friendRequests', f.id));
      });

      directChats.forEach((c) => {
        batch.delete(doc(db, 'directChats', c.id));
      });

      await batch.commit();
      localStorage.removeItem(guestExpiryStorageKey(uid));

      try {
        await deleteUser(firebaseUser);
      } catch (authErr) {
        const msg = authErr instanceof Error ? authErr.message : String(authErr);
        if (msg.includes('requires-recent-login') && !firebaseUser.isAnonymous) {
          await reauthenticateWithPopup(firebaseUser, googleProvider);
          await deleteUser(firebaseUser);
        } else {
          await signOut(auth);
        }
      }

      if (joinedRoomIdRef.current) {
        await postRoomSystemEvent(joinedRoomIdRef.current, 'leave');
      }
      if (profile?.nookId) {
        await deleteDoc(doc(db, 'nookIds', sanitizeNookId(profile.nookId))).catch(() => {});
      }
      setWelcomeGuestName('');
      setWelcomePhoto('');
      setProfileModalState({ open: false, tab: 'profile' });
      joinedRoomIdRef.current = null;
      setJoinedRoomId(null);
      setInVideoStage(false);
      activeViewRef.current = { kind: 'hub' };
      setActiveView({ kind: 'hub' });
      showToast('Your account and personal data have been permanently deleted.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not complete account deletion.');
    }
  };

  // Derived Inbox / Friends / Moderation Counts
  const profilesByUid = useMemo(
    () => new Map(publicProfiles.map((p) => [p.uid, p])),
    [publicProfiles]
  );

  // Registered-only Friends List: only registered users can have Friends, and only accepted registered friendships are shown
  const friendsList = useMemo<FriendSummary[]>(() => {
    const uid = firebaseUser?.uid;
    if (!uid || !profile?.isRegistered) return [];
    const byUid = new Map<string, FriendSummary>();

    friendRequests
      .filter((f) => f.status === 'accepted')
      .forEach((req) => {
        const isFrom = req.fromUid === uid;
        const friendUid = isFrom ? req.toUid : req.fromUid;
        if (!friendUid || friendUid === uid || blockedUids.has(friendUid)) return;
        const liveProf = profilesByUid.get(friendUid);
        if (liveProf && !liveProf.isRegistered) return;
        byUid.set(friendUid, {
          requestId: req.id,
          uid: friendUid,
          guestName: liveProf?.guestName || (isFrom ? req.toName : req.fromName),
          themeIndex: liveProf?.themeIndex ?? (isFrom ? req.toThemeIndex : req.fromThemeIndex),
          photoDataUrl: liveProf?.photoDataUrl ?? (isFrom ? req.toPhoto : req.fromPhoto),
          isOnline: Boolean(liveProf?.isOnline),
        });
      });

    return Array.from(byUid.values()).sort(
      (a, b) => Number(b.isOnline) - Number(a.isOnline) || a.guestName.localeCompare(b.guestName)
    );
  }, [friendRequests, firebaseUser?.uid, profile?.isRegistered, profilesByUid, blockedUids]);

  const currentActiveFriendCall = useMemo<FriendCall | null>(() => {
    if (!activeFriendCallId) return null;
    return (
      friendCalls.find((fc) => fc.id === activeFriendCallId) ||
      (activeFriendCallFallback?.id === activeFriendCallId ? activeFriendCallFallback : null)
    );
  }, [activeFriendCallId, friendCalls, activeFriendCallFallback]);

  // Global Incoming Call Alert across ALL screens (1-to-1 calls + Multi-Friend Call Invites)
  const incomingCallAlert = useMemo<IncomingCallAlert | null>(() => {
    const uid = firebaseUser?.uid;
    if (!uid) return null;
    const now = Date.now();
    for (const chat of directChats) {
      if (chat.status !== 'active' || !chat.activeCall) continue;
      const ac = chat.activeCall;
      if (ac.status !== 'ringing') continue;
      if (ac.calleeUid !== uid) continue;
      if (blockedUids.has(ac.callerUid)) continue;
      if (dismissedCallIds.has(ac.callId)) continue;
      if (autoAnswerCall && autoAnswerCall.callId === ac.callId) continue;
      if (now - ac.startedAtMs > 90_000) continue;

      const isReqCaller = chat.requesterUid === ac.callerUid;
      const liveCaller = profilesByUid.get(ac.callerUid);
      return {
        kind: 'direct',
        chatId: chat.id,
        callId: ac.callId,
        callerUid: ac.callerUid,
        callerName: liveCaller?.guestName || ac.callerName,
        callerThemeIndex:
          liveCaller?.themeIndex ??
          (isReqCaller ? chat.requesterThemeIndex : chat.recipientThemeIndex),
        callerPhoto:
          liveCaller?.photoDataUrl ??
          (isReqCaller ? chat.requesterPhoto : chat.recipientPhoto),
        mode: ac.mode,
      };
    }

    // Multi-friend call invites (strictly for registered users)
    if (profile?.isRegistered) {
      for (const fc of friendCalls) {
        if (fc.status !== 'active') continue;
        if (fc.hostUid === uid) continue;
        if (activeFriendCallId === fc.id) continue;
        if (blockedUids.has(fc.hostUid)) continue;
        if (dismissedCallIds.has(fc.id)) continue;
        if (now - fc.startedAtMs > 15 * 60_000) continue;

        const liveHost = profilesByUid.get(fc.hostUid);
        return {
          kind: 'friendCall',
          chatId: fc.originChatId || '',
          callId: fc.id,
          callerUid: fc.hostUid,
          callerName: liveHost?.guestName || fc.hostName,
          callerThemeIndex: liveHost?.themeIndex ?? 0,
          callerPhoto: liveHost?.photoDataUrl,
          mode: fc.mode,
          invitedCount: fc.invitedUids.length,
        };
      }
    }

    return null;
  }, [
    directChats,
    friendCalls,
    firebaseUser?.uid,
    profile?.isRegistered,
    activeFriendCallId,
    blockedUids,
    dismissedCallIds,
    autoAnswerCall,
    profilesByUid,
  ]);

  // Play incoming ringtone + update tab title whenever an incoming call is ringing
  useEffect(() => {
    if (!incomingCallAlert) return;
    const prevTitle = document.title;
    document.title = `📞 ${incomingCallAlert.callerName} is calling · Nook`;

    let stopRing: (() => void) | null = null;
    if (!ringtoneMuted) {
      stopRing = startIncomingRingtone();
    }

    if (
      typeof document !== 'undefined' &&
      document.hidden &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(
          `Incoming ${incomingCallAlert.mode === 'video' ? 'video' : 'voice'} call`,
          {
            body: `${incomingCallAlert.callerName} is calling you on Nook`,
            tag: incomingCallAlert.callId,
          }
        );
      } catch {
        // Ignore browser notification restrictions
      }
    }

    return () => {
      document.title = prevTitle;
      stopRing?.();
    };
  }, [incomingCallAlert?.callId, incomingCallAlert?.callerName, incomingCallAlert?.mode, ringtoneMuted]);

  const handleAnswerIncomingPopup = async (withVideo: boolean) => {
    if (!incomingCallAlert) return;
    const alert = incomingCallAlert;
    setRingtoneMuted(false);
    setInboxOpen(false);
    setRoomsDrawerOpen(false);
    setSelectedPerson(null);
    setProfileModalState({ open: false, tab: 'profile' });

    if (alert.kind === 'friendCall') {
      setActiveDirectCall(null);
      localPendingCallIdRef.current = null;
      setAutoAnswerCall(null);
      const match = friendCalls.find((fc) => fc.id === alert.callId) || null;
      setActiveFriendCallFallback(match);
      setActiveFriendCallVideo(withVideo);
      setActiveFriendCallId(alert.callId);
      return;
    }

    localPendingCallIdRef.current = alert.callId;
    setAutoAnswerCall({ callId: alert.callId, withVideo });
    navigateToView({ kind: 'direct', chatId: alert.chatId });

    // Preload the call doc immediately so DirectCallPanel answers without waiting for collection snapshot
    try {
      const snap = await getDoc(doc(db, 'directChats', alert.chatId, 'calls', alert.callId));
      if (snap.exists()) {
        setActiveDirectCall(snap.data() as DirectCall);
      }
    } catch {
      // Collection listener will populate it automatically
    }
  };

  const handleDeclineIncomingPopup = async () => {
    if (!incomingCallAlert) return;
    const alert = incomingCallAlert;
    setDismissedCallIds((prev) => new Set(prev).add(alert.callId));
    setRingtoneMuted(false);

    if (alert.kind === 'friendCall') {
      if (firebaseUser && profile) {
        await setDoc(
          doc(db, 'friendCalls', alert.callId, 'participants', firebaseUser.uid),
          {
            uid: firebaseUser.uid,
            callId: alert.callId,
            guestName: profile.guestName,
            themeIndex: profile.themeIndex,
            ...(profile.photoDataUrl ? { photoDataUrl: profile.photoDataUrl } : {}),
            inCall: false,
            micMuted: true,
            camOff: true,
            declined: true,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});
      }
      return;
    }

    await Promise.all([
      updateDoc(doc(db, 'directChats', alert.chatId, 'calls', alert.callId), {
        status: 'declined',
        updatedAt: serverTimestamp(),
      }).catch(() => {}),
      updateDoc(doc(db, 'directChats', alert.chatId), {
        activeCall: null,
        updatedAt: serverTimestamp(),
      }).catch(() => {}),
    ]);
  };

  const handleAddFriendsToDirectCall = async (
    chatId: string,
    otherUid: string,
    friendUids: string[],
    mode: 'audio' | 'video',
    keepVideoOn: boolean,
    directCallId: string
  ) => {
    if (!firebaseUser || !profile?.isRegistered) return;
    const allowedFriendSet = new Set(friendsList.map((f) => f.uid));
    const validInvited = friendUids.filter((id) => allowedFriendSet.has(id));
    if (validInvited.length === 0) return;

    const fcId = `fc_${Date.now()}`;
    const invitedUids = Array.from(new Set([firebaseUser.uid, otherUid, ...validInvited])).slice(
      0,
      8
    );
    const nowMs = Date.now();

    const newFriendCall: FriendCall = {
      id: fcId,
      hostUid: firebaseUser.uid,
      hostName: profile.guestName,
      mode,
      status: 'active',
      invitedUids,
      originChatId: chatId,
      startedAtMs: nowMs,
    };

    await setDoc(doc(db, 'friendCalls', fcId), {
      ...newFriendCall,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await Promise.all([
      updateDoc(doc(db, 'directChats', chatId, 'calls', directCallId), {
        conferenceId: fcId,
        updatedAt: serverTimestamp(),
      }).catch(() => {}),
      updateDoc(doc(db, 'directChats', chatId), {
        activeCall: null,
        updatedAt: serverTimestamp(),
      }).catch(() => {}),
    ]);

    localPendingCallIdRef.current = null;
    setAutoAnswerCall(null);
    setActiveDirectCall(null);
    setActiveFriendCallFallback(newFriendCall);
    setActiveFriendCallVideo(keepVideoOn);
    setActiveFriendCallId(fcId);
    showToast(
      validInvited.length === 1
        ? 'Invited your friend to join the call!'
        : `Invited ${validInvited.length} friends to join the call!`
    );
  };

  const handleUpgradeToFriendCall = async (conferenceId: string, keepVideoOn: boolean) => {
    localPendingCallIdRef.current = null;
    setAutoAnswerCall(null);
    setActiveDirectCall(null);

    let match = friendCalls.find((fc) => fc.id === conferenceId) || null;
    if (!match) {
      try {
        const snap = await getDoc(doc(db, 'friendCalls', conferenceId));
        if (snap.exists()) {
          match = snap.data() as FriendCall;
        }
      } catch {
        // Listener will populate it shortly
      }
    }
    setActiveFriendCallFallback(match);
    setActiveFriendCallVideo(keepVideoOn);
    setActiveFriendCallId(conferenceId);
    showToast('More friends were added to your call!');
  };

  // Keep public friendCount synced on the user's own PublicProfile (only the count is public, never the list)
  useEffect(() => {
    if (!firebaseUser || !profile || !directChatsLoaded || !friendRequestsLoaded) return;
    const count = friendsList.length;
    if (profile.friendCount === count) return;
    setProfile((prev) => (prev ? { ...prev, friendCount: count } : prev));
    void updateDoc(doc(db, 'publicProfiles', firebaseUser.uid), {
      friendCount: count,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }, [firebaseUser, profile?.uid, profile?.friendCount, directChatsLoaded, friendRequestsLoaded, friendsList.length]);

  const activeDirectChats = useMemo(() => {
    const uid = firebaseUser?.uid;
    if (!uid) return [];
    return directChats.filter((c) => {
      if (c.status !== 'active') return false;
      const otherUid = c.participants.find((id) => id !== uid);
      return Boolean(otherUid && !blockedUids.has(otherUid));
    });
  }, [directChats, firebaseUser?.uid, blockedUids]);

  const unreadDirectIds = useMemo(() => {
    const ids = new Set<string>();
    activeDirectChats.forEach((c) => {
      if (enteredDirectChatId === c.id) return;
      const lastMsgMs = c.lastMessageAt?.toMillis?.() || 0;
      const cursor = readCursors[c.id] || 0;
      if (lastMsgMs > cursor) {
        ids.add(c.id);
      }
    });
    return ids;
  }, [activeDirectChats, enteredDirectChatId, readCursors]);

  const pendingDirectCount = useMemo(
    () =>
      directChats.filter(
        (c) =>
          c.status === 'pending' &&
          c.recipientUid === firebaseUser?.uid &&
          !blockedUids.has(c.requesterUid)
      ).length,
    [directChats, firebaseUser?.uid, blockedUids]
  );

  const pendingFriendCount = useMemo(
    () =>
      profile?.isRegistered
        ? friendRequests.filter(
            (f) => f.status === 'pending' && f.toUid === firebaseUser?.uid && !blockedUids.has(f.fromUid)
          ).length
        : 0,
    [friendRequests, firebaseUser?.uid, profile?.isRegistered, blockedUids]
  );

  const inboxBadgeCount = pendingDirectCount + pendingFriendCount + unreadDirectIds.size;

  const openReportCount = useMemo(
    () => reports.filter((r) => r.status === 'open').length,
    [reports]
  );

  const isAnyRoomHost = useMemo(
    () => rooms.some((r) => r.hostUid === firebaseUser?.uid),
    [rooms, firebaseUser?.uid]
  );

  // Loading Gate
  if (!authReady) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[var(--nook-bg)] text-[var(--nook-text)]">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 rounded-full border-2 border-[var(--nook-primary)] border-t-transparent animate-spin mx-auto" />
          <p className="text-xs text-[var(--nook-text-muted)]">Loading Nook…</p>
        </div>
      </div>
    );
  }

  const quotaBanner = quotaExceeded ? (
    <div
      role="alert"
      className="w-full bg-amber-500/15 border-b border-amber-500/35 px-4 py-2.5 text-xs text-[var(--nook-text)] flex flex-wrap items-center justify-between gap-2 shrink-0 z-40"
    >
      <p className="leading-snug">
        <span className="font-semibold">Daily database quota reached:</span> Free-tier read quota resets at midnight Pacific time, or you can upgrade the Firestore database now.
      </p>
      <div className="flex items-center gap-2 shrink-0">
        <a
          href={FIRESTORE_UPGRADE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="px-3 py-1 rounded-lg bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] font-semibold hover:opacity-95"
        >
          Upgrade Database
        </a>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-2.5 py-1 rounded-lg border border-[var(--nook-border)] bg-[var(--nook-surface)] hover:bg-[var(--nook-surface-2)] font-medium cursor-pointer"
        >
          Retry
        </button>
      </div>
    </div>
  ) : null;

  // Screen 1: Single-Page Non-Scrolling Welcome Screen
  if (!firebaseUser || !profile) {
    return (
      <>
        {quotaBanner}
        <WelcomeScreen
          guestName={welcomeGuestName}
          setGuestName={setWelcomeGuestName}
          themeIndex={themeIndex}
          setThemeIndex={setThemeIndex}
          photoDataUrl={welcomePhoto}
          setPhotoDataUrl={setWelcomePhoto}
          isDark={isDark}
          onToggleDark={() => setIsDark((d) => !d)}
          consentChecked={consentChecked}
          setConsentChecked={setConsentChecked}
          onJoinGuest={handleJoinGuest}
          onJoinGoogle={handleJoinGoogle}
          onOpenLegal={() => setLegalModalOpen(true)}
          onRequireConsentModal={(action) => setPendingJoinAction(action)}
          authLoading={authLoading}
          authError={authError}
          onClearError={() => setAuthError(null)}
        />

        <ComplianceAgreementModal
          isOpen={pendingJoinAction !== null}
          mandatory={false}
          onClose={() => setPendingJoinAction(null)}
          onOpenLegal={() => setLegalModalOpen(true)}
          onAccept={() => {
            setConsentChecked(true);
            const action = pendingJoinAction;
            setPendingJoinAction(null);
            if (action === 'guest') void handleJoinGuest();
            if (action === 'google') void handleJoinGoogle();
          }}
        />

        <LegalCenterModal
          isOpen={legalModalOpen}
          onClose={() => setLegalModalOpen(false)}
        />

        <JoinConfirmModal
          isOpen={joinConfirm !== null}
          mode={joinConfirm?.mode || 'guest'}
          isNewRegisteredProfile={
            joinConfirm?.mode === 'registered' ? joinConfirm.isNewProfile : false
          }
          initialName={joinConfirm?.initialName || ''}
          initialEmail={
            joinConfirm?.mode === 'registered' ? joinConfirm.initialEmail : ''
          }
          initialNookId={
            joinConfirm?.mode === 'registered' ? joinConfirm.initialNookId : ''
          }
          initialPhotoDataUrl={joinConfirm?.initialPhotoDataUrl || ''}
          googlePhotoUrl={
            joinConfirm?.mode === 'registered' ? joinConfirm.googlePhotoUrl : ''
          }
          initialStatusText={
            joinConfirm?.mode === 'registered' ? joinConfirm.initialStatusText : ''
          }
          themeIndex={joinConfirm?.themeIndex ?? themeIndex}
          startInEditMode={joinConfirm?.startInEditMode ?? false}
          submitting={joinConfirmSubmitting}
          error={joinConfirmError}
          onCheckNookIdAvailable={
            joinConfirm?.mode === 'registered'
              ? async (candidateId: string) => {
                  const clean = sanitizeNookId(candidateId);
                  if (!isValidNookId(clean)) return false;
                  const snap = await getDoc(doc(db, 'nookIds', clean));
                  if (!snap.exists()) return true;
                  const ownerUid = (snap.data() as { uid?: string }).uid;
                  return ownerUid === joinConfirm.user.uid;
                }
              : undefined
          }
          onCancel={() => void handleCancelJoinConfirm()}
          onDoItLater={
            joinConfirm?.mode === 'registered'
              ? () => void handleDoItLaterJoinConfirm()
              : undefined
          }
          onProceed={handleProceedJoinConfirm}
        />
      </>
    );
  }

  const joinedRoom = joinedRoomId
    ? rooms.find((r) => r.id === joinedRoomId) || null
    : null;
  const activeRoom =
    activeView.kind === 'room' ? rooms.find((r) => r.id === activeView.roomId) || null : null;
  const activeDirectChat =
    activeView.kind === 'direct'
      ? directChats.find((c) => c.id === activeView.chatId) || null
      : null;

  const backgroundRoomInfo =
    joinedRoom && activeView.kind !== 'room'
      ? {
          id: joinedRoom.id,
          name: joinedRoom.name,
          unreadCount: unreadByRoom[joinedRoom.id] || 0,
          inVideoStage,
        }
      : null;

  const activeMuteForRoom =
    (joinedRoom && activeRoomMutes.find((m) => m.uid === firebaseUser.uid)) || null;

  const activeDirectOtherUid = activeDirectChat
    ? activeDirectChat.requesterUid === firebaseUser.uid
      ? activeDirectChat.recipientUid
      : activeDirectChat.requesterUid
    : null;
  const activeDirectOtherProfile = activeDirectOtherUid
    ? profilesByUid.get(activeDirectOtherUid) || null
    : null;

  // Helper for Person Modal statuses
  const getDirectStatusForPerson = (uid: string): 'none' | 'pending' | 'active' | 'declined' => {
    const id = pairId(firebaseUser.uid, uid);
    const isFriend = friendRequests.some((f) => f.id === id && f.status === 'accepted');
    if (isFriend) return 'active';
    const found = directChats.find((c) => c.id === id);
    return found ? found.status : 'none';
  };

  const getFriendStatusForPerson = (
    uid: string
  ): 'none' | 'pending_sent' | 'pending_received' | 'friends' => {
    if (!profile.isRegistered) return 'none';
    const id = pairId(firebaseUser.uid, uid);
    const found = friendRequests.find((f) => f.id === id);
    if (!found) return 'none';
    if (found.status === 'accepted') return 'friends';
    if (found.status === 'pending') {
      return found.fromUid === firebaseUser.uid ? 'pending_sent' : 'pending_received';
    }
    return 'none';
  };

  const enrichedSelectedPerson = selectedPerson
    ? (() => {
        const live = profilesByUid.get(selectedPerson.uid);
        const alreadyFriends = getFriendStatusForPerson(selectedPerson.uid) === 'friends';
        const rawCount = typeof live?.friendCount === 'number' ? live.friendCount : 0;
        return {
          ...selectedPerson,
          guestName: live?.guestName || selectedPerson.guestName,
          nookId: live?.isRegistered ? live?.nookId || '' : '',
          themeIndex: live?.themeIndex ?? selectedPerson.themeIndex,
          photoDataUrl: live?.photoDataUrl ?? selectedPerson.photoDataUrl,
          isRegistered: live?.isRegistered ?? selectedPerson.isRegistered,
          statusText: live?.statusText || '',
          friendCount: alreadyFriends ? Math.max(rawCount, 1) : rawCount,
        };
      })()
    : null;

  return (
    <div className="h-dvh w-full flex flex-col bg-[var(--nook-bg)] text-[var(--nook-text)] overflow-hidden">
      {quotaBanner}
      <HubTopBar
        profile={profile}
        pendingDirectCount={inboxBadgeCount}
        pendingFriendCount={pendingFriendCount}
        openReportCount={openReportCount}
        showModerationButton={isGlobalAdmin || isAnyRoomHost}
        isDark={isDark}
        backgroundRoom={backgroundRoomInfo}
        onReturnToBackgroundRoom={returnToBackgroundRoom}
        onGoHome={() => {
          setRoomsDrawerOpen(false);
          navigateToView({ kind: 'hub' });
        }}
        onToggleDark={() => setIsDark((d) => !d)}
        onOpenInbox={() => setInboxOpen(true)}
        onOpenProfile={() => setProfileModalState({ open: true, tab: 'profile' })}
        onOpenModeration={() => setModerationOpen(true)}
      />

      <div className="flex-1 flex min-h-0">
        {/* Desktop Left Rooms & Friends Sidebar (collapsible for full-width chat/video like WhatsApp) */}
        {!sidebarCollapsed || activeView.kind === 'hub' ? (
          <aside className="hidden lg:flex w-72 xl:w-80 shrink-0 border-r border-[var(--nook-border)] bg-[var(--nook-surface)] flex-col min-h-0">
            <div className="p-3.5 border-b border-[var(--nook-border)] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => navigateToView({ kind: 'hub' })}
                className="text-sm font-display font-bold hover:text-[var(--nook-primary)] cursor-pointer"
              >
                All Rooms
              </button>
              <button
                type="button"
                onClick={() => setCreateRoomOpen(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold hover:opacity-95 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Create
              </button>
            </div>
            <div className="flex-1 overflow-y-auto nook-scroll p-3 space-y-5">
              <FriendsChatsList
                compact
                currentUid={firebaseUser.uid}
                activeDirectChatId={activeDirectChat?.id || null}
                friends={friendsList}
                activeChats={activeDirectChats}
                unreadDirectIds={unreadDirectIds}
                profilesByUid={profilesByUid}
                pendingFriendCount={pendingFriendCount}
                pendingDirectCount={pendingDirectCount}
                onOpenChat={(chat) => navigateToView({ kind: 'direct', chatId: chat.id })}
                onOpenFriendChat={handleOpenDirectChatWithFriend}
                onOpenInbox={() => setInboxOpen(true)}
                onOpenFriendsTab={() => setProfileModalState({ open: true, tab: 'friends' })}
              />
              <RoomsDirectoryList
                compact
                featuredRooms={featuredRooms}
                customRooms={customRooms}
                currentUid={firebaseUser.uid}
                isAdmin={isGlobalAdmin}
                activeRoomId={joinedRoom?.id || null}
                unreadByRoom={unreadByRoom}
                typingByRoom={typingByRoom}
                onlineCountByRoom={onlineCountByRoom}
                onSelectRoom={(room) => navigateToView({ kind: 'room', roomId: room.id })}
                onOpenCreateRoom={() => setCreateRoomOpen(true)}
                onDeleteRoom={(room) => setDeleteRoomTarget(room)}
              />
            </div>
          </aside>
        ) : null}

        {/* Main Right Pane: Persistent Background Room + Active 1-to-1 Chat OR Hub Landing */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Keep joined RoomChatView mounted so live calls, messages, and drafts stay uninterrupted in background */}
          {joinedRoom ? (
            <div
              className={
                activeView.kind === 'room' && activeView.roomId === joinedRoom.id
                  ? 'flex-1 flex flex-col min-h-0 min-w-0'
                  : 'hidden'
              }
            >
              <RoomChatView
                key={joinedRoom.id}
                room={joinedRoom}
                allRooms={[...featuredRooms, ...customRooms]}
                profile={profile}
                isGlobalAdmin={isGlobalAdmin}
                messages={roomMessagesMap[joinedRoom.id] || []}
                members={roomMembersMap[joinedRoom.id] || []}
                activeMute={activeMuteForRoom}
                blockedUids={blockedUids}
                totalUnread={totalUnread}
                inVideoStage={inVideoStage}
                sidebarCollapsed={sidebarCollapsed}
                showJoinLeaveAlerts={
                  joinedRoom.notifyJoinLeave === false ? false : showJoinLeaveAlerts
                }
                onToggleJoinLeaveAlerts={() => void handleToggleRoomJoinLeaveAlerts(joinedRoom)}
                onLeaveRoom={() => requestLeaveRoomPrompt({ kind: 'hub' })}
                onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
                onToggleVideoStage={(next) => {
                  setInVideoStage(next);
                  if (next && window.innerWidth < 1360) {
                    setSidebarCollapsed(true);
                  }
                  void updateDoc(doc(db, 'rooms', joinedRoom.id, 'members', firebaseUser.uid), {
                    inVideoStage: next,
                    updatedAt: serverTimestamp(),
                  });
                }}
                onBackToHub={() => requestLeaveRoomPrompt({ kind: 'hub' })}
                onOpenRoomsDrawer={() => setRoomsDrawerOpen(true)}
                onSwitchRoom={(r) => navigateToView({ kind: 'room', roomId: r.id })}
                onOpenCreateRoom={() => setCreateRoomOpen(true)}
                onDeleteRoom={(r) => setDeleteRoomTarget(r)}
                onOpenBlockedTab={() => setProfileModalState({ open: true, tab: 'blocked' })}
                customStickers={customStickers}
                onSendMessage={(payload) => sendChatMessage('room', joinedRoom.id, payload)}
                onTypingChange={(typing) => {
                  void updateDoc(doc(db, 'rooms', joinedRoom.id, 'members', firebaseUser.uid), {
                    isTyping: typing,
                    updatedAt: serverTimestamp(),
                  }).catch(() => {});
                }}
                onToggleReaction={(msg, emoji) =>
                  handleToggleReaction('room', joinedRoom.id, msg, emoji)
                }
                onDeleteMessage={(msg) => handleDeleteMessage('room', joinedRoom.id, msg)}
                onSelectPerson={(p) => setSelectedPerson(p)}
                onRequestDirectChat={handleRequestDirectChat}
                onFriendAction={handleFriendAction}
                onUpgradeGoogle={() => setProfileModalState({ open: true, tab: 'profile' })}
                onReportMessage={(msg) => setReportTarget(msg)}
                onBlockUser={(p) =>
                  setBlockConfirmTarget({
                    uid: p.uid,
                    guestName: p.guestName,
                    isBlocked: blockedUids.has(p.uid),
                  })
                }
                onMuteUser={(p) => setMuteTarget(p)}
                onCreateCustomSticker={async (data) => {
                  const stkId = `stk_${Date.now()}`;
                  const stickerDoc: Record<string, unknown> = {
                    id: stkId,
                    uid: firebaseUser.uid,
                    kind: data.kind,
                    shape: data.shape,
                    label: data.label,
                    colorHex: data.colorHex,
                    expiresAt: makeExpires24h(),
                    createdAt: serverTimestamp(),
                  };
                  if (data.kind === 'photo' && data.imageDataUrl) {
                    stickerDoc.imageDataUrl = data.imageDataUrl;
                  }
                  await setDoc(doc(db, 'users', firebaseUser.uid, 'stickers', stkId), stickerDoc);
                }}
                onDeleteCustomSticker={async (id) => {
                  await deleteDoc(doc(db, 'users', firebaseUser.uid, 'stickers', id));
                }}
              />
            </div>
          ) : null}

          {activeView.kind === 'direct' && activeDirectChat ? (
            <DirectChatView
              chat={activeDirectChat}
              profile={profile}
              otherProfile={activeDirectOtherProfile}
              messages={directMessages}
              activeCall={activeDirectCall}
              friends={friendsList}
              isFriendChat={Boolean(
                profile.isRegistered &&
                  friendsList.some(
                    (f) =>
                      f.uid ===
                      (activeDirectChat.requesterUid === firebaseUser.uid
                        ? activeDirectChat.recipientUid
                        : activeDirectChat.requesterUid)
                  )
              )}
              onAddFriendsToCall={(friendUids, mode, keepVideoOn, directCallId) => {
                const otherUid =
                  activeDirectChat.requesterUid === firebaseUser.uid
                    ? activeDirectChat.recipientUid
                    : activeDirectChat.requesterUid;
                return handleAddFriendsToDirectCall(
                  activeDirectChat.id,
                  otherUid,
                  friendUids,
                  mode,
                  keepVideoOn,
                  directCallId
                );
              }}
              onUpgradeToFriendCall={(conferenceId, keepVideoOn) =>
                void handleUpgradeToFriendCall(conferenceId, keepVideoOn)
              }
              autoAnswerCall={autoAnswerCall}
              onAutoAnswerHandled={() => setAutoAnswerCall(null)}
              blockedUids={blockedUids}
              customStickers={customStickers}
              sidebarCollapsed={sidebarCollapsed}
              onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
              onBackToRooms={() => navigateToView({ kind: 'hub' })}
              backgroundRoom={backgroundRoomInfo}
              onReturnToBackgroundRoom={returnToBackgroundRoom}
              onLeaveBackgroundRoom={() => requestLeaveRoomPrompt({ kind: 'hub' })}
              onSelectPerson={(p) => setSelectedPerson(p)}
              onBlockUser={(p) =>
                setBlockConfirmTarget({
                  uid: p.uid,
                  guestName: p.guestName,
                  isBlocked: blockedUids.has(p.uid),
                })
              }
              onStartCall={(mode) => {
                const otherUid =
                  activeDirectChat.requesterUid === firebaseUser.uid
                    ? activeDirectChat.recipientUid
                    : activeDirectChat.requesterUid;
                const callId = `call_${Date.now()}`;
                localPendingCallIdRef.current = callId;
                setActiveDirectCall({
                  id: callId,
                  chatId: activeDirectChat.id,
                  callerUid: firebaseUser.uid,
                  calleeUid: otherUid,
                  callerName: profile.guestName,
                  mode,
                  status: 'ringing',
                });
              }}
              onClearCall={() => {
                localPendingCallIdRef.current = null;
                setAutoAnswerCall(null);
                setActiveDirectCall(null);
              }}
              onSendMessage={(payload) =>
                sendChatMessage(
                  'direct',
                  activeDirectChat.id,
                  payload,
                  activeDirectChat.participants
                )
              }
              onToggleReaction={(msg, emoji) =>
                handleToggleReaction('direct', activeDirectChat.id, msg, emoji)
              }
              onDeleteMessage={(msg) =>
                handleDeleteMessage('direct', activeDirectChat.id, msg)
              }
              onCreateCustomSticker={async (data) => {
                const stkId = `stk_${Date.now()}`;
                const stickerDoc: Record<string, unknown> = {
                  id: stkId,
                  uid: firebaseUser.uid,
                  kind: data.kind,
                  shape: data.shape,
                  label: data.label,
                  colorHex: data.colorHex,
                  expiresAt: makeExpires24h(),
                  createdAt: serverTimestamp(),
                };
                if (data.kind === 'photo' && data.imageDataUrl) {
                  stickerDoc.imageDataUrl = data.imageDataUrl;
                }
                await setDoc(doc(db, 'users', firebaseUser.uid, 'stickers', stkId), stickerDoc);
              }}
              onDeleteCustomSticker={async (id) => {
                await deleteDoc(doc(db, 'users', firebaseUser.uid, 'stickers', id));
              }}
            />
          ) : activeView.kind !== 'room' || !joinedRoom ? (
            <RoomsLandingPane
              profile={profile}
              featuredRooms={featuredRooms}
              customRooms={customRooms}
              isAdmin={isGlobalAdmin}
              unreadByRoom={unreadByRoom}
              typingByRoom={typingByRoom}
              onlineCountByRoom={onlineCountByRoom}
              friendsSection={
                <FriendsChatsList
                  currentUid={firebaseUser.uid}
                  activeDirectChatId={activeDirectChat?.id || null}
                  friends={friendsList}
                  activeChats={activeDirectChats}
                  unreadDirectIds={unreadDirectIds}
                  profilesByUid={profilesByUid}
                  pendingFriendCount={pendingFriendCount}
                  pendingDirectCount={pendingDirectCount}
                  onOpenChat={(chat) => navigateToView({ kind: 'direct', chatId: chat.id })}
                  onOpenFriendChat={handleOpenDirectChatWithFriend}
                  onOpenInbox={() => setInboxOpen(true)}
                  onOpenFriendsTab={() => setProfileModalState({ open: true, tab: 'friends' })}
                />
              }
              onSelectRoom={(room) => navigateToView({ kind: 'room', roomId: room.id })}
              onOpenCreateRoom={() => setCreateRoomOpen(true)}
              onDeleteRoom={(room) => setDeleteRoomTarget(room)}
            />
          ) : null}
        </main>
      </div>

      {/* Mobile Rooms & Friends Drawer */}
      {roomsDrawerOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setRoomsDrawerOpen(false)}
          />
          <div className="relative w-80 max-w-[85vw] h-full bg-[var(--nook-surface)] border-r border-[var(--nook-border)] flex flex-col shadow-2xl">
            <div className="p-4 border-b border-[var(--nook-border)] flex items-center justify-between">
              <span className="font-display font-bold text-base">Rooms &amp; Friends</span>
              <button
                type="button"
                onClick={() => setRoomsDrawerOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto nook-scroll p-3 space-y-5">
              <FriendsChatsList
                compact
                currentUid={firebaseUser.uid}
                activeDirectChatId={activeDirectChat?.id || null}
                friends={friendsList}
                activeChats={activeDirectChats}
                unreadDirectIds={unreadDirectIds}
                profilesByUid={profilesByUid}
                pendingFriendCount={pendingFriendCount}
                pendingDirectCount={pendingDirectCount}
                onOpenChat={(chat) => {
                  setRoomsDrawerOpen(false);
                  navigateToView({ kind: 'direct', chatId: chat.id });
                }}
                onOpenFriendChat={async (friend) => {
                  setRoomsDrawerOpen(false);
                  await handleOpenDirectChatWithFriend(friend);
                }}
                onOpenInbox={() => {
                  setRoomsDrawerOpen(false);
                  setInboxOpen(true);
                }}
                onOpenFriendsTab={() => {
                  setRoomsDrawerOpen(false);
                  setProfileModalState({ open: true, tab: 'friends' });
                }}
              />
              <RoomsDirectoryList
                compact
                featuredRooms={featuredRooms}
                customRooms={customRooms}
                currentUid={firebaseUser.uid}
                isAdmin={isGlobalAdmin}
                activeRoomId={joinedRoom?.id || null}
                unreadByRoom={unreadByRoom}
                typingByRoom={typingByRoom}
                onlineCountByRoom={onlineCountByRoom}
                onSelectRoom={(room) => {
                  setRoomsDrawerOpen(false);
                  navigateToView({ kind: 'room', roomId: room.id });
                }}
                onOpenCreateRoom={() => {
                  setRoomsDrawerOpen(false);
                  setCreateRoomOpen(true);
                }}
                onDeleteRoom={(room) => {
                  setRoomsDrawerOpen(false);
                  setDeleteRoomTarget(room);
                }}
              />
            </div>
          </div>
        </div>
      ) : null}

      {/* Create Room Modal */}
      <CreateRoomModal
        isOpen={createRoomOpen}
        defaultThemeIndex={profile.themeIndex}
        onClose={() => setCreateRoomOpen(false)}
        onCreateRoom={handleCreateRoom}
      />

      {/* Global On-Screen Incoming Call Popup + Ringtone (1-to-1 & Friends Call Invites) */}
      <IncomingCallModal
        incomingCall={incomingCallAlert}
        ringtoneMuted={ringtoneMuted}
        onToggleRingtoneMute={() => setRingtoneMuted((m) => !m)}
        onAnswer={(withVideo) => void handleAnswerIncomingPopup(withVideo)}
        onDecline={() => void handleDeclineIncomingPopup()}
      />

      {/* Multi-Friend Call Panel (Friends-Only Spacious Video/Voice Call) */}
      {currentActiveFriendCall && profile.isRegistered ? (
        <FriendCallPanel
          key={currentActiveFriendCall.id}
          call={currentActiveFriendCall}
          currentUid={firebaseUser.uid}
          currentName={profile.guestName}
          currentThemeIndex={profile.themeIndex}
          currentPhoto={profile.photoDataUrl}
          initialVideoEnabled={activeFriendCallVideo}
          friends={friendsList}
          profilesByUid={profilesByUid}
          onLeave={() => {
            setDismissedCallIds((prev) => new Set(prev).add(currentActiveFriendCall.id));
            setActiveFriendCallId(null);
            setActiveFriendCallFallback(null);
          }}
          onToast={showToast}
        />
      ) : null}

      {/* Direct Chats & Friends Inbox Modal */}
      <DirectInboxModal
        isOpen={inboxOpen}
        currentUid={firebaseUser.uid}
        currentUserIsRegistered={profile.isRegistered}
        chats={directChats}
        friendRequests={friendRequests}
        friends={friendsList}
        unreadDirectIds={unreadDirectIds}
        profilesByUid={profilesByUid}
        blockedUids={blockedUids}
        backgroundRoomName={joinedRoom?.name || null}
        onClose={() => setInboxOpen(false)}
        onUpgradeGoogle={() => setProfileModalState({ open: true, tab: 'friends' })}
        onAcceptRequest={handleAcceptDirectChatRequest}
        onDeclineRequest={async (chat) => {
          await updateDoc(doc(db, 'directChats', chat.id), {
            status: 'declined',
            updatedAt: serverTimestamp(),
          });
          showToast('Request declined. Sender cannot re-request.');
        }}
        onAcceptFriendRequest={handleAcceptFriendRequest}
        onDeclineFriendRequest={async (req) => {
          await deleteDoc(doc(db, 'friendRequests', req.id));
          showToast('Friend request declined.');
        }}
        onOpenFriendChat={handleOpenDirectChatWithFriend}
        onOpenChat={(chat) => navigateToView({ kind: 'direct', chatId: chat.id })}
        onSelectPerson={(p) => setSelectedPerson(p)}
      />

      {/* Profile Modal */}
      <ProfileModal
        isOpen={profileModalState.open}
        initialTab={profileModalState.tab}
        profile={profile}
        accountEmail={accountEmail}
        googleEmail={firebaseUser.email}
        blockedUsers={blockedUsers}
        friendRequests={friendRequests}
        friends={friendsList}
        registeredDirectory={publicProfiles.filter((p) => p.isRegistered)}
        onClose={() => {
          setPreviewThemeIndex(null);
          setProfileModalState({ open: false, tab: 'profile' });
        }}
        onPreviewTheme={(idx) => setPreviewThemeIndex(idx)}
        onSaveProfile={async (updates) => {
          // Registered users: display names can repeat; only validate Nook ID or email if actually changed.
          // Guests: Guest Name can only be used once and cannot collide with another guest.
          let nextNookId = profile.nookId || '';
          if (profile.isRegistered) {
            const desiredNookId = sanitizeNookId(updates.nookId || '');
            const currentNookId = sanitizeNookId(profile.nookId || '');
            if (desiredNookId && desiredNookId !== currentNookId) {
              nextNookId = await claimUniqueNookId(
                firebaseUser.uid,
                desiredNookId,
                profile.nookId
              );
              localStorage.removeItem(`nook_id_deferred_${firebaseUser.uid}`);
            }
            const desiredEmail = (updates.email || '').trim().toLowerCase();
            const currentEmail = (accountEmail || '').trim().toLowerCase();
            if (desiredEmail && desiredEmail !== currentEmail) {
              await claimUniqueEmail(firebaseUser.uid, desiredEmail);
            }
          } else if (
            sanitizeGuestName(updates.guestName).toLowerCase() !==
            sanitizeGuestName(profile.guestName).toLowerCase()
          ) {
            const activeToken =
              profile.sessionToken ||
              localStorage.getItem(guestSessionStorageKey(firebaseUser.uid)) ||
              generateGuestSessionToken();
            const existingExpiryMs = getGuestExpiryMs(profile, firebaseUser.uid);
            const remainingExpiresAt =
              existingExpiryMs && existingExpiryMs > Date.now()
                ? Timestamp.fromMillis(existingExpiryMs)
                : makeExpires24h();
            const { usernameHash } = await claimUniqueGuestName(
              firebaseUser.uid,
              updates.guestName,
              {
                sessionToken: activeToken,
                expiresAt: remainingExpiresAt,
                previousName: profile.guestName,
              }
            );
            await updateDoc(doc(db, 'guestSessions', activeToken), {
              guestName: sanitizeGuestName(updates.guestName),
              usernameHash,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }

          const safeStatus = profile.isRegistered ? updates.statusText.trim().slice(0, 80) : '';
          await updateDoc(doc(db, 'publicProfiles', firebaseUser.uid), {
            guestName: updates.guestName,
            ...(profile.isRegistered ? { nookId: nextNookId } : {}),
            themeIndex: updates.themeIndex,
            photoDataUrl: updates.photoDataUrl,
            statusText: safeStatus,
            updatedAt: serverTimestamp(),
          });

          // Persist private email strictly in owner-only /users/{uid}/private/account
          const privRef = doc(db, 'users', firebaseUser.uid, 'private', 'account');
          try {
            await updateDoc(privRef, {
              email: updates.email,
              updatedAt: serverTimestamp(),
            });
          } catch {
            await setDoc(privRef, {
              uid: firebaseUser.uid,
              policyVersion: POLICY_VERSION,
              policyAcceptedAt: serverTimestamp(),
              email: updates.email,
              updatedAt: serverTimestamp(),
            });
          }
          setAccountEmail(updates.email);

          setThemeIndex(updates.themeIndex);
          setPreviewThemeIndex(null);
          setProfile((prev) =>
            prev
              ? {
                  ...prev,
                  guestName: updates.guestName,
                  ...(profile.isRegistered ? { nookId: nextNookId } : {}),
                  themeIndex: updates.themeIndex,
                  photoDataUrl: updates.photoDataUrl,
                  statusText: safeStatus,
                }
              : prev
          );
          if (joinedRoom) {
            await updateDoc(doc(db, 'rooms', joinedRoom.id, 'members', firebaseUser.uid), {
              guestName: updates.guestName,
              themeIndex: updates.themeIndex,
              photoDataUrl: updates.photoDataUrl,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
          // Sync updated Guest Name & profile photo across active 1-to-1 chats
          const activeChats = directChats.filter((c) => c.status === 'active');
          for (const chat of activeChats) {
            const isReq = chat.requesterUid === firebaseUser.uid;
            await updateDoc(doc(db, 'directChats', chat.id), {
              ...(isReq
                ? {
                    requesterName: updates.guestName,
                    requesterThemeIndex: updates.themeIndex,
                    requesterPhoto: updates.photoDataUrl,
                  }
                : {
                    recipientName: updates.guestName,
                    recipientThemeIndex: updates.themeIndex,
                    recipientPhoto: updates.photoDataUrl,
                  }),
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
          showToast('Profile updated.');
        }}
        onUpgradeWithGoogle={handleUpgradeWithGoogle}
        onAcceptFriend={handleAcceptFriendRequest}
        onDeclineOrRemoveFriend={async (req) => {
          await deleteDoc(doc(db, 'friendRequests', req.id));
        }}
        onRemoveFriend={handleRemoveFriend}
        onSendFriendRequest={(target) => handleFriendAction(target)}
        onOpenDirectChatFromFriend={handleOpenDirectChatWithFriend}
        onSelectPerson={(p) => setSelectedPerson(p)}
        onBlockUser={(p) =>
          setBlockConfirmTarget({
            uid: p.uid,
            guestName: p.guestName,
            isBlocked: blockedUids.has(p.uid),
          })
        }
        onUnblockUser={async (blockedUid) => {
          await deleteDoc(doc(db, 'users', firebaseUser.uid, 'blocked', blockedUid));
          showToast('User unblocked.');
        }}
        onOpenLegal={() => setLegalModalOpen(true)}
        onDeleteAccount={handleDeleteAccount}
        onSignOut={async () => {
          if (joinedRoomIdRef.current) {
            await postRoomSystemEvent(joinedRoomIdRef.current, 'leave');
          }
          if (!profile.isRegistered || firebaseUser.isAnonymous) {
            // Immediately delete guest session token, display-name mapping, and all session data on logout
            await purgeGuestSessionData(firebaseUser, profile, 'logout');
            showToast('Signed out. Your guest session and all data have been immediately deleted.');
            return;
          }
          joinedRoomIdRef.current = null;
          setJoinedRoomId(null);
          setInVideoStage(false);
          setWelcomeGuestName('');
          setWelcomePhoto('');
          await signOut(auth);
          setProfileModalState({ open: false, tab: 'profile' });
        }}
      />

      {/* Moderation Modal */}
      <ModerationModal
        isOpen={moderationOpen}
        reports={reports}
        mutes={activeRoomMutes}
        rooms={rooms}
        onClose={() => setModerationOpen(false)}
        onDeleteReportedMessage={async (rep) => {
          await deleteDoc(doc(db, 'rooms', rep.roomId, 'messages', rep.messageId)).catch(() => {});
          await updateDoc(doc(db, 'reports', rep.id), {
            status: 'resolved',
            resolutionNote: 'Message deleted',
            updatedAt: serverTimestamp(),
          });
          showToast('Message deleted and report resolved.');
        }}
        onMuteReportedAuthor={async (rep, minutes) => {
          await handleMuteGuestInRoom(
            rep.roomId,
            { uid: rep.reportedUid, guestName: rep.reportedName },
            minutes,
            `Report: ${rep.reason}`
          );
          await updateDoc(doc(db, 'reports', rep.id), {
            status: 'resolved',
            resolutionNote: `Author muted ${minutes}m`,
            updatedAt: serverTimestamp(),
          });
        }}
        onResolveReport={async (rep, status) => {
          await updateDoc(doc(db, 'reports', rep.id), {
            status,
            updatedAt: serverTimestamp(),
          });
        }}
        onUnmuteUser={async (mute) => {
          await deleteDoc(doc(db, 'rooms', mute.roomId, 'mutes', mute.uid));
          showToast(`Unmuted ${mute.mutedGuestName}.`);
        }}
      />

      {/* Member Profile Dialog */}
      <PersonActionModal
        person={enrichedSelectedPerson}
        currentUserIsRegistered={profile.isRegistered}
        isBlocked={selectedPerson ? blockedUids.has(selectedPerson.uid) : false}
        directStatus={selectedPerson ? getDirectStatusForPerson(selectedPerson.uid) : 'none'}
        friendStatus={selectedPerson ? getFriendStatusForPerson(selectedPerson.uid) : 'none'}
        onClose={() => setSelectedPerson(null)}
        onRequestDirectChat={handleRequestDirectChat}
        onFriendAction={handleFriendAction}
        onRemoveFriend={async (p) =>
          handleRemoveFriend({
            requestId: pairId(firebaseUser.uid, p.uid),
            uid: p.uid,
            guestName: p.guestName,
            themeIndex: p.themeIndex,
            photoDataUrl: p.photoDataUrl,
            isOnline: false,
          })
        }
        onUpgradeGoogle={() => setProfileModalState({ open: true, tab: 'profile' })}
        onToggleBlock={(p) =>
          setBlockConfirmTarget({
            uid: p.uid,
            guestName: p.guestName,
            isBlocked: blockedUids.has(p.uid),
          })
        }
      />

      {/* Report Modal */}
      <ReportMessageModal
        isOpen={reportTarget !== null}
        reportedName={reportTarget?.senderName || ''}
        snippet={reportTarget?.text || `[${reportTarget?.type || 'message'}]`}
        onClose={() => setReportTarget(null)}
        onSubmit={handleSubmitReport}
      />

      {/* Mute Modal */}
      <MuteUserModal
        isOpen={muteTarget !== null}
        targetName={muteTarget?.guestName || ''}
        onClose={() => setMuteTarget(null)}
        onConfirmMute={async (minutes, reason) => {
          const targetRoom = activeRoom || joinedRoom;
          if (targetRoom && muteTarget) {
            await handleMuteGuestInRoom(targetRoom.id, muteTarget, minutes, reason);
          }
        }}
      />

      {/* Leave / Switch Group Confirmation Dialog (triggered on Back button or room switch) */}
      <ConfirmDialog
        isOpen={leaveRoomPrompt !== null}
        title={
          leaveRoomPrompt?.nextAction.kind === 'room'
            ? 'Switch group room?'
            : `Leave "${leaveRoomPrompt?.roomName || 'this group'}"?`
        }
        message={
          leaveRoomPrompt?.nextAction.kind === 'room'
            ? `You are currently in "${leaveRoomPrompt.roomName}". Do you want to leave it and join the new group?`
            : `Do you want to leave "${leaveRoomPrompt?.roomName || 'this group'}"? If you stay, this group stays active even while you open friend messages from the inbox.`
        }
        confirmLabel={
          leaveRoomPrompt?.nextAction.kind === 'room' ? 'Leave & Switch' : 'Leave Group'
        }
        cancelLabel="Stay in Group"
        destructive={true}
        onConfirm={() => {
          const prompt = leaveRoomPrompt;
          setLeaveRoomPrompt(null);
          if (!prompt) return;
          if (prompt.nextAction.kind === 'room') {
            const targetRoomId = prompt.nextAction.roomId;
            const notifyOverride = prompt.nextAction.notifyOverride;
            leaveCurrentRoom({ kind: 'room', roomId: targetRoomId }, false);
            enterRoomImmediate(targetRoomId, notifyOverride);
          } else {
            leaveCurrentRoom({ kind: 'hub' }, true);
          }
        }}
        onCancel={() => setLeaveRoomPrompt(null)}
      />

      {/* Block / Unblock Confirm Dialog */}
      <ConfirmDialog
        isOpen={blockConfirmTarget !== null}
        title={
          blockConfirmTarget?.isBlocked
            ? `Unblock ${blockConfirmTarget.guestName}?`
            : `Block ${blockConfirmTarget?.guestName}?`
        }
        message={
          blockConfirmTarget?.isBlocked
            ? 'Their messages, typing status, and video tiles will become visible again.'
            : 'Their messages, typing status, video tiles, and 1-to-1 private chat requests will be hidden across all rooms.'
        }
        confirmLabel={blockConfirmTarget?.isBlocked ? 'Unblock' : 'Block User'}
        destructive={!blockConfirmTarget?.isBlocked}
        onConfirm={handleConfirmBlockToggle}
        onCancel={() => setBlockConfirmTarget(null)}
      />

      {/* Delete Custom Room Confirm Dialog */}
      <ConfirmDialog
        isOpen={deleteRoomTarget !== null}
        title={`Delete "${deleteRoomTarget?.name || 'room'}"?`}
        message="This permanently removes this 24-hour room for all guests."
        confirmLabel="Delete Room"
        destructive={true}
        onConfirm={() => void handleConfirmDeleteRoom()}
        onCancel={() => setDeleteRoomTarget(null)}
      />

      {/* Mandatory Compliance Modal for Returning Users */}
      <ComplianceAgreementModal
        isOpen={needsMandatoryCompliance}
        mandatory={true}
        onOpenLegal={() => setLegalModalOpen(true)}
        onAccept={async () => {
          const initialEmail = accountEmail || firebaseUser.email || '';
          await setDoc(doc(db, 'users', firebaseUser.uid, 'private', 'account'), {
            uid: firebaseUser.uid,
            policyVersion: POLICY_VERSION,
            policyAcceptedAt: serverTimestamp(),
            email: initialEmail,
            updatedAt: serverTimestamp(),
          });
          setAccountEmail(initialEmail);
          setNeedsMandatoryCompliance(false);
        }}
      />

      {/* 3-Tab Legal & Safety Center */}
      <LegalCenterModal
        isOpen={legalModalOpen}
        onClose={() => setLegalModalOpen(false)}
      />

      {/* Subtle Toast Notification */}
      {toast ? (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[70] px-4 py-2.5 rounded-2xl bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900 text-xs font-semibold shadow-lg">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
