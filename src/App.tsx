import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  User,
  deleteUser,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInAnonymously,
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
import { DirectChatView, DirectInboxModal } from './components/DirectChatViews';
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
import { OperationType, auth, db, googleProvider, handleFirestoreError } from './lib/firebase';
import {
  BlockedUser,
  ChatMessage,
  ContentReport,
  CustomSticker,
  DirectCall,
  DirectChat,
  FriendRequest,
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
import { generateRandomGuestName, sanitizeGuestName } from './utils/names';

type ActiveView =
  | { kind: 'hub' }
  | { kind: 'room'; roomId: string }
  | { kind: 'direct'; chatId: string };

function pairId(a: string, b: string): string {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

function makeExpires24h(): Timestamp {
  return Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000);
}

export default function App() {
  // Appearance & Welcome Identity State
  const [themeIndex, setThemeIndex] = useState<number>(() => {
    const saved = Number(localStorage.getItem('nook_theme'));
    return Number.isInteger(saved) && saved >= 0 && saved <= 5 ? saved : 0;
  });
  const [previewThemeIndex, setPreviewThemeIndex] = useState<number | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() => localStorage.getItem('nook_dark') !== 'false');
  const [welcomeGuestName, setWelcomeGuestName] = useState<string>(() => generateRandomGuestName());
  const [welcomePhoto, setWelcomePhoto] = useState<string>('');
  const [consentChecked, setConsentChecked] = useState<boolean>(false);

  // Auth & Profile State
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [needsMandatoryCompliance, setNeedsMandatoryCompliance] = useState(false);
  const [authLoading, setAuthLoading] = useState<'guest' | 'google' | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Pending consent flow from Welcome Screen
  const [pendingJoinAction, setPendingJoinAction] = useState<'guest' | 'google' | null>(null);
  const justConsentedOnWelcomeRef = useRef(false);

  // App Navigation & Modals
  const [activeView, setActiveView] = useState<ActiveView>({ kind: 'hub' });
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
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [publicProfiles, setPublicProfiles] = useState<PublicProfile[]>([]);
  const [reports, setReports] = useState<ContentReport[]>([]);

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

  // Browser back returns to Hub
  useEffect(() => {
    const onPopState = () => {
      setActiveView({ kind: 'hub' });
      setInVideoStage(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateToView = useCallback((next: ActiveView) => {
    setActiveView((prev) => {
      if (prev.kind === 'hub' && next.kind !== 'hub') {
        window.history.pushState({ nookView: next.kind }, '');
      }
      return next;
    });
    setInVideoStage(false);
  }, []);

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

  // 1. Auth Listener & Profile Bootstrap (always lands on Hub, never auto-enters a room)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setNeedsMandatoryCompliance(false);
        setActiveView({ kind: 'hub' });
        setAuthReady(true);
        return;
      }

      try {
        const isReg = !user.isAnonymous && Boolean(user.emailVerified);
        const profRef = doc(db, 'publicProfiles', user.uid);
        const profSnap = await getDoc(profRef);

        let loadedProfile: PublicProfile;
        if (!profSnap.exists()) {
          const initialName = sanitizeGuestName(
            welcomeGuestNameRef.current || user.displayName || generateRandomGuestName()
          );
          const safeName = initialName.length >= 2 ? initialName : generateRandomGuestName();
          const newProfile: PublicProfile = {
            uid: user.uid,
            guestName: safeName,
            themeIndex: themeIndexRef.current,
            photoDataUrl: welcomePhotoRef.current || '',
            isRegistered: isReg,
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
          const existing = profSnap.data() as PublicProfile;
          const updates: Record<string, unknown> = {
            isOnline: true,
            lastSeenAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (isReg && !existing.isRegistered) {
            updates.isRegistered = true;
          }
          if (welcomePhotoRef.current && !existing.photoDataUrl) {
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

        setProfile(loadedProfile);

        // Compliance Check
        const privRef = doc(db, 'users', user.uid, 'private', 'account');
        const privSnap = await getDoc(privRef);
        const privData = privSnap.exists() ? (privSnap.data() as PrivateAccount) : null;
        if (privData?.policyVersion === POLICY_VERSION) {
          setNeedsMandatoryCompliance(false);
        } else if (justConsentedOnWelcomeRef.current || consentCheckedRef.current) {
          await setDoc(privRef, {
            uid: user.uid,
            policyVersion: POLICY_VERSION,
            policyAcceptedAt: serverTimestamp(),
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

        // Ensure 4 Featured Rooms exist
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
      } catch (err) {
        console.error('Auth bootstrap error:', err);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Global Authenticated Listeners (Rooms, Blocked, Stickers, DirectChats, Friends, Directory, Reports)
  useEffect(() => {
    if (!firebaseUser || !profile) return;
    const uid = firebaseUser.uid;

    // Rooms
    const unsubRooms = onSnapshot(
      query(collection(db, 'rooms'), where('isActive', '==', true)),
      (snap) => {
        const now = Date.now();
        const list = snap.docs
          .map((d) => d.data() as Room)
          .filter((r) => r.isFeatured || !r.expiresAt || r.expiresAt.toMillis() > now);
        setRooms(list);
        setRoomsLoaded(true);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'rooms')
    );

    // Blocked users
    const unsubBlocked = onSnapshot(
      query(collection(db, 'users', uid, 'blocked'), where('uid', '==', uid)),
      (snap) => setBlockedUsers(snap.docs.map((d) => d.data() as BlockedUser)),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/blocked`)
    );

    // Custom stickers
    const unsubStickers = onSnapshot(
      query(collection(db, 'users', uid, 'stickers'), where('uid', '==', uid)),
      (snap) => {
        const now = Date.now();
        setCustomStickers(
          snap.docs
            .map((d) => d.data() as CustomSticker)
            .filter((s) => s.expiresAt.toMillis() > now)
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/stickers`)
    );

    // Direct Chats
    const unsubDirect = onSnapshot(
      query(collection(db, 'directChats'), where('participants', 'array-contains', uid)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as DirectChat);
        list.sort(
          (a, b) =>
            (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0)
        );
        setDirectChats(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'directChats')
    );

    // Public Profiles Directory
    const unsubProfiles = onSnapshot(
      query(collection(db, 'publicProfiles'), where('isPublic', '==', true)),
      (snap) => setPublicProfiles(snap.docs.map((d) => d.data() as PublicProfile)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'publicProfiles')
    );

    // Friends (only if registered)
    let unsubFriends: (() => void) | undefined;
    if (profile.isRegistered) {
      unsubFriends = onSnapshot(
        query(collection(db, 'friendRequests'), where('participants', 'array-contains', uid)),
        (snap) => setFriendRequests(snap.docs.map((d) => d.data() as FriendRequest)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'friendRequests')
      );
    } else {
      setFriendRequests([]);
    }

    // Reports (if Global Admin -> all; else rooms where user is host)
    const reportsQuery = isGlobalAdmin
      ? collection(db, 'reports')
      : query(collection(db, 'reports'), where('roomHostUid', '==', uid));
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
      () => {
        // Ignore if user hosts no rooms
      }
    );

    return () => {
      unsubRooms();
      unsubBlocked();
      unsubStickers();
      unsubDirect();
      unsubProfiles();
      unsubFriends?.();
      unsubReports();
    };
  }, [firebaseUser, profile?.uid, profile?.isRegistered, isGlobalAdmin]);

  // 3. Per-Room Message & Member Listeners (computes live unread & typing across rooms without setting presence!)
  useEffect(() => {
    if (!firebaseUser || rooms.length === 0) return;

    const unsubs: (() => void)[] = [];
    rooms.forEach((room) => {
      const msgQ = query(
        collection(db, 'rooms', room.id, 'messages'),
        where('containerId', '==', room.id)
      );
      unsubs.push(
        onSnapshot(
          msgQ,
          (snap) => {
            const list = snap.docs.map((d) => d.data() as ChatMessage);
            list.sort(
              (a, b) =>
                (a.createdAt?.toMillis?.() || Date.now()) -
                (b.createdAt?.toMillis?.() || Date.now())
            );
            setRoomMessagesMap((prev) => ({ ...prev, [room.id]: list }));
          },
          () => {}
        )
      );

      const memQ = query(
        collection(db, 'rooms', room.id, 'members'),
        where('roomId', '==', room.id)
      );
      unsubs.push(
        onSnapshot(
          memQ,
          (snap) => {
            const list = snap.docs.map((d) => d.data() as RoomMember);
            setRoomMembersMap((prev) => ({ ...prev, [room.id]: list }));
          },
          () => {}
        )
      );
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser, rooms]);

  // 4. Entered Room Presence, Read Cursor, Seen Receipts & Mutes (ONLY when user enters a room!)
  const enteredRoomId = activeView.kind === 'room' ? activeView.roomId : null;

  // Return to Hub if currently viewed custom room is deleted or expired
  useEffect(() => {
    if (!roomsLoaded || activeView.kind !== 'room') return;
    if (!rooms.some((r) => r.id === activeView.roomId)) {
      setActiveView({ kind: 'hub' });
      setInVideoStage(false);
    }
  }, [roomsLoaded, rooms, activeView]);

  useEffect(() => {
    if (!firebaseUser || !profile || !enteredRoomId) {
      setActiveRoomMutes([]);
      return;
    }

    const uid = firebaseUser.uid;
    const memberRef = doc(db, 'rooms', enteredRoomId, 'members', uid);

    // Mark room online presence ONLY upon entering
    void setDoc(
      memberRef,
      {
        uid,
        roomId: enteredRoomId,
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

    // Persist local + server read cursor
    const now = Date.now();
    setReadCursors((prev) => {
      const next = { ...prev, [enteredRoomId]: now };
      void setDoc(doc(db, 'users', uid, 'private', 'readCursors'), {
        uid,
        cursors: next,
        updatedAt: serverTimestamp(),
      });
      return next;
    });

    // Listen to room mutes (host/admin sees all; regular guest queries their own mute)
    const enteredRoom = rooms.find((r) => r.id === enteredRoomId);
    const canSeeAllMutes = isGlobalAdmin || enteredRoom?.hostUid === uid;
    const muteQ = canSeeAllMutes
      ? query(collection(db, 'rooms', enteredRoomId, 'mutes'), where('roomId', '==', enteredRoomId))
      : query(
          collection(db, 'rooms', enteredRoomId, 'mutes'),
          where('roomId', '==', enteredRoomId),
          where('uid', '==', uid)
        );

    const unsubMutes = onSnapshot(
      muteQ,
      (snap) => setActiveRoomMutes(snap.docs.map((d) => d.data() as RoomMute)),
      () => {}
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
  }, [enteredRoomId, firebaseUser?.uid]);

  // Mark messages seen & update readCursor while active inside a room
  useEffect(() => {
    if (!firebaseUser || !profile || !enteredRoomId) return;
    const msgs = roomMessagesMap[enteredRoomId] || [];
    if (msgs.length === 0) return;

    const uid = firebaseUser.uid;
    const now = Date.now();
    setReadCursors((prev) => {
      if ((prev[enteredRoomId] || 0) >= now - 1000) return prev;
      const next = { ...prev, [enteredRoomId]: now };
      void setDoc(doc(db, 'users', uid, 'private', 'readCursors'), {
        uid,
        cursors: next,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      return next;
    });

    // Update seenBy on up to 5 latest unseen messages from others
    const unseen = msgs
      .filter(
        (m) =>
          m.senderUid !== uid &&
          !blockedUids.has(m.senderUid) &&
          !(m.seenBy && m.seenBy[uid])
      )
      .slice(-5);

    unseen.forEach((m) => {
      void updateDoc(doc(db, 'rooms', enteredRoomId, 'messages', m.id), {
        [`seenBy.${uid}`]: profile.guestName,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    });
  }, [enteredRoomId, roomMessagesMap, firebaseUser, profile, blockedUids]);

  // 5. Active Direct Chat Messages & Calls Listener
  const enteredDirectChatId = activeView.kind === 'direct' ? activeView.chatId : null;
  useEffect(() => {
    if (!firebaseUser || !enteredDirectChatId) {
      setDirectMessages([]);
      setActiveDirectCall(null);
      return;
    }

    const qMsgs = query(
      collection(db, 'directChats', enteredDirectChatId, 'messages'),
      where('containerId', '==', enteredDirectChatId)
    );
    const unsubMsgs = onSnapshot(
      qMsgs,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ChatMessage);
        list.sort(
          (a, b) =>
            (a.createdAt?.toMillis?.() || Date.now()) -
            (b.createdAt?.toMillis?.() || Date.now())
        );
        setDirectMessages(list);
      },
      () => {}
    );

    const qCalls = query(
      collection(db, 'directChats', enteredDirectChatId, 'calls'),
      where('chatId', '==', enteredDirectChatId)
    );
    const unsubCalls = onSnapshot(
      qCalls,
      (snap) => {
        const active = snap.docs
          .map((d) => d.data() as DirectCall)
          .find((c) => c.status === 'ringing' || c.status === 'connected');
        setActiveDirectCall(active || null);
      },
      () => {}
    );

    return () => {
      unsubMsgs();
      unsubCalls();
    };
  }, [firebaseUser, enteredDirectChatId]);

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
      if (enteredRoomId === r.id) {
        result[r.id] = 0;
        return;
      }
      const cursor = readCursors[r.id] || 0;
      const msgs = roomMessagesMap[r.id] || [];
      result[r.id] = msgs.filter(
        (m) =>
          m.senderUid !== uid &&
          !blockedUids.has(m.senderUid) &&
          (!m.expiresAt || m.expiresAt.toMillis() > now) &&
          (m.createdAt?.toMillis?.() || 0) > cursor
      ).length;
    });
    return result;
  }, [rooms, roomMessagesMap, readCursors, enteredRoomId, firebaseUser?.uid, blockedUids]);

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

  // Auth Actions
  const handleJoinGuest = async () => {
    setAuthError(null);
    setAuthLoading('guest');
    justConsentedOnWelcomeRef.current = true;
    try {
      await signInAnonymously(auth);
    } catch (err) {
      justConsentedOnWelcomeRef.current = false;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed') || msg.includes('admin-restricted-operation')) {
        setAuthError(
          'Anonymous guest sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method → Anonymous → Enable). You can enable it there or click "Join with Google".'
        );
      } else {
        setAuthError(msg);
      }
    } finally {
      setAuthLoading(null);
    }
  };

  const handleJoinGoogle = async () => {
    setAuthError(null);
    setAuthLoading('google');
    justConsentedOnWelcomeRef.current = true;
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      justConsentedOnWelcomeRef.current = false;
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

  const handleUpgradeWithGoogle = async () => {
    if (!firebaseUser || !profile) return;
    try {
      const cred = await linkWithPopup(firebaseUser, googleProvider);
      await updateDoc(doc(db, 'publicProfiles', cred.user.uid), {
        isRegistered: true,
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) => (prev ? { ...prev, isRegistered: true } : prev));
      showToast('Account upgraded with Google! Friends unlocked.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('credential-already-in-use')) {
        const cred = await signInWithPopup(auth, googleProvider);
        setProfile((prev) => (prev ? { ...prev, isRegistered: true } : prev));
        showToast(`Signed in as ${cred.user.displayName || 'Google member'}.`);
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
  }) => {
    if (!firebaseUser || !profile) return;
    const roomId = `room_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newRoom: Room = {
      id: roomId,
      name: data.name,
      topic: data.topic,
      icon: data.icon,
      themeIndex: data.themeIndex,
      videoEnabled: data.videoEnabled,
      isFeatured: false,
      isActive: true,
      hostUid: firebaseUser.uid,
      hostName: profile.guestName,
      expiresAt: makeExpires24h(),
    };
    try {
      await setDoc(doc(db, 'rooms', roomId), {
        ...newRoom,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      navigateToView({ kind: 'room', roomId });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `rooms/${roomId}`);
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
      if (activeView.kind === 'room' && activeView.roomId === target.id) {
        setActiveView({ kind: 'hub' });
        setInVideoStage(false);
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
    if (payload.sticker !== undefined) msgDoc.sticker = payload.sticker;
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
          ? 'Sent a 10s video'
          : payload.type === 'gif'
          ? 'Sent a GIF'
          : 'Sent a sticker');

      if (targetKind === 'room') {
        await updateDoc(doc(db, 'rooms', containerId), {
          lastMessageAt: serverTimestamp(),
          lastMessagePreview: previewText,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'directChats', containerId), {
          lastMessageText: previewText,
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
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

  // Direct Chat Mutual Consent Flow
  const handleRequestDirectChat = async (target: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
  }) => {
    if (!firebaseUser || !profile || target.uid === firebaseUser.uid) return;
    const chatId = pairId(firebaseUser.uid, target.uid);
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

  // Friends Actions (Registered only)
  const handleFriendAction = async (target: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
    isRegistered: boolean;
  }) => {
    if (!firebaseUser || !profile) return;
    if (!profile.isRegistered) {
      setProfileModalState({ open: true, tab: 'friends' });
      return;
    }
    if (!target.isRegistered) {
      showToast('Only Registered Google accounts can be added as Friends.');
      return;
    }

    const reqId = pairId(firebaseUser.uid, target.uid);
    const existing = friendRequests.find((f) => f.id === reqId);
    if (existing) {
      if (existing.status === 'pending' && existing.toUid === firebaseUser.uid) {
        await updateDoc(doc(db, 'friendRequests', reqId), {
          status: 'accepted',
          updatedAt: serverTimestamp(),
        });
        showToast(`You and ${target.guestName} are now Friends!`);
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
      });

      friendRequests.forEach((f) => {
        batch.delete(doc(db, 'friendRequests', f.id));
      });

      await batch.commit();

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

      setProfileModalState({ open: false, tab: 'profile' });
      setActiveView({ kind: 'hub' });
      showToast('Your account and personal data have been permanently deleted.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not complete account deletion.');
    }
  };

  // Derived Inbox / Moderation Counts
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
      friendRequests.filter(
        (f) => f.status === 'pending' && f.toUid === firebaseUser?.uid
      ).length,
    [friendRequests, firebaseUser?.uid]
  );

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

  // Screen 1: Single-Page Non-Scrolling Welcome Screen
  if (!firebaseUser || !profile) {
    return (
      <>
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
      </>
    );
  }

  const activeRoom =
    activeView.kind === 'room' ? rooms.find((r) => r.id === activeView.roomId) || null : null;
  const activeDirectChat =
    activeView.kind === 'direct'
      ? directChats.find((c) => c.id === activeView.chatId) || null
      : null;

  const activeMuteForRoom =
    activeRoom && activeRoomMutes.find((m) => m.uid === firebaseUser.uid) || null;

  // Helper for Person Modal statuses
  const getDirectStatusForPerson = (uid: string): 'none' | 'pending' | 'active' | 'declined' => {
    const id = pairId(firebaseUser.uid, uid);
    const found = directChats.find((c) => c.id === id);
    return found ? found.status : 'none';
  };

  const getFriendStatusForPerson = (
    uid: string
  ): 'none' | 'pending_sent' | 'pending_received' | 'friends' => {
    const id = pairId(firebaseUser.uid, uid);
    const found = friendRequests.find((f) => f.id === id);
    if (!found) return 'none';
    if (found.status === 'accepted') return 'friends';
    if (found.status === 'pending') {
      return found.fromUid === firebaseUser.uid ? 'pending_sent' : 'pending_received';
    }
    return 'none';
  };

  return (
    <div className="h-dvh w-full flex flex-col bg-[var(--nook-bg)] text-[var(--nook-text)] overflow-hidden">
      <HubTopBar
        profile={profile}
        pendingDirectCount={pendingDirectCount}
        pendingFriendCount={pendingFriendCount}
        openReportCount={openReportCount}
        showModerationButton={isGlobalAdmin || isAnyRoomHost}
        isDark={isDark}
        onToggleDark={() => setIsDark((d) => !d)}
        onOpenInbox={() => setInboxOpen(true)}
        onOpenProfile={() => setProfileModalState({ open: true, tab: 'profile' })}
        onOpenModeration={() => setModerationOpen(true)}
      />

      <div className="flex-1 flex min-h-0">
        {/* Desktop Left Rooms Sidebar (collapsible for full-width chat/video like WhatsApp) */}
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
            <div className="flex-1 overflow-y-auto nook-scroll p-3">
              <RoomsDirectoryList
                compact
                featuredRooms={featuredRooms}
                customRooms={customRooms}
                currentUid={firebaseUser.uid}
                isAdmin={isGlobalAdmin}
                activeRoomId={activeRoom?.id || null}
                unreadByRoom={unreadByRoom}
                typingByRoom={typingByRoom}
                onSelectRoom={(room) => navigateToView({ kind: 'room', roomId: room.id })}
                onOpenCreateRoom={() => setCreateRoomOpen(true)}
                onDeleteRoom={(room) => setDeleteRoomTarget(room)}
              />
            </div>
          </aside>
        ) : null}

        {/* Main Right Pane: Hub Landing OR Room OR 1-to-1 Chat */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          {activeView.kind === 'room' && activeRoom ? (
            <RoomChatView
              room={activeRoom}
              allRooms={[...featuredRooms, ...customRooms]}
              profile={profile}
              isGlobalAdmin={isGlobalAdmin}
              messages={roomMessagesMap[activeRoom.id] || []}
              members={roomMembersMap[activeRoom.id] || []}
              activeMute={activeMuteForRoom}
              blockedUids={blockedUids}
              totalUnread={totalUnread}
              inVideoStage={inVideoStage}
              sidebarCollapsed={sidebarCollapsed}
              onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
              onToggleVideoStage={(next) => {
                setInVideoStage(next);
                if (next && window.innerWidth < 1360) {
                  setSidebarCollapsed(true);
                }
                void updateDoc(doc(db, 'rooms', activeRoom.id, 'members', firebaseUser.uid), {
                  inVideoStage: next,
                  updatedAt: serverTimestamp(),
                });
              }}
              onBackToHub={() => navigateToView({ kind: 'hub' })}
              onOpenRoomsDrawer={() => setRoomsDrawerOpen(true)}
              onSwitchRoom={(r) => navigateToView({ kind: 'room', roomId: r.id })}
              onOpenCreateRoom={() => setCreateRoomOpen(true)}
              onDeleteRoom={(r) => setDeleteRoomTarget(r)}
              onOpenBlockedTab={() => setProfileModalState({ open: true, tab: 'blocked' })}
              customStickers={customStickers}
              onSendMessage={(payload) => sendChatMessage('room', activeRoom.id, payload)}
              onTypingChange={(typing) => {
                void updateDoc(doc(db, 'rooms', activeRoom.id, 'members', firebaseUser.uid), {
                  isTyping: typing,
                  updatedAt: serverTimestamp(),
                }).catch(() => {});
              }}
              onToggleReaction={(msg, emoji) =>
                handleToggleReaction('room', activeRoom.id, msg, emoji)
              }
              onDeleteMessage={(msg) => handleDeleteMessage('room', activeRoom.id, msg)}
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
                await setDoc(doc(db, 'users', firebaseUser.uid, 'stickers', stkId), {
                  id: stkId,
                  uid: firebaseUser.uid,
                  ...data,
                  expiresAt: makeExpires24h(),
                  createdAt: serverTimestamp(),
                });
              }}
              onDeleteCustomSticker={async (id) => {
                await deleteDoc(doc(db, 'users', firebaseUser.uid, 'stickers', id));
              }}
            />
          ) : activeView.kind === 'direct' && activeDirectChat ? (
            <DirectChatView
              chat={activeDirectChat}
              profile={profile}
              messages={directMessages}
              activeCall={activeDirectCall}
              blockedUids={blockedUids}
              customStickers={customStickers}
              sidebarCollapsed={sidebarCollapsed}
              onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
              onBackToRooms={() => navigateToView({ kind: 'hub' })}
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
              onClearCall={() => setActiveDirectCall(null)}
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
                await setDoc(doc(db, 'users', firebaseUser.uid, 'stickers', stkId), {
                  id: stkId,
                  uid: firebaseUser.uid,
                  ...data,
                  expiresAt: makeExpires24h(),
                  createdAt: serverTimestamp(),
                });
              }}
              onDeleteCustomSticker={async (id) => {
                await deleteDoc(doc(db, 'users', firebaseUser.uid, 'stickers', id));
              }}
            />
          ) : (
            <RoomsLandingPane
              profile={profile}
              featuredRooms={featuredRooms}
              customRooms={customRooms}
              isAdmin={isGlobalAdmin}
              unreadByRoom={unreadByRoom}
              typingByRoom={typingByRoom}
              onSelectRoom={(room) => navigateToView({ kind: 'room', roomId: room.id })}
              onOpenCreateRoom={() => setCreateRoomOpen(true)}
              onDeleteRoom={(room) => setDeleteRoomTarget(room)}
            />
          )}
        </main>
      </div>

      {/* Mobile Rooms Drawer */}
      {roomsDrawerOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setRoomsDrawerOpen(false)}
          />
          <div className="relative w-80 max-w-[85vw] h-full bg-[var(--nook-surface)] border-r border-[var(--nook-border)] flex flex-col shadow-2xl">
            <div className="p-4 border-b border-[var(--nook-border)] flex items-center justify-between">
              <span className="font-display font-bold text-base">Rooms</span>
              <button
                type="button"
                onClick={() => setRoomsDrawerOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto nook-scroll p-3">
              <RoomsDirectoryList
                compact
                featuredRooms={featuredRooms}
                customRooms={customRooms}
                currentUid={firebaseUser.uid}
                isAdmin={isGlobalAdmin}
                activeRoomId={activeRoom?.id || null}
                unreadByRoom={unreadByRoom}
                typingByRoom={typingByRoom}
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

      {/* Direct Chats Inbox Modal */}
      <DirectInboxModal
        isOpen={inboxOpen}
        currentUid={firebaseUser.uid}
        chats={directChats}
        blockedUids={blockedUids}
        onClose={() => setInboxOpen(false)}
        onAcceptRequest={async (chat) => {
          await updateDoc(doc(db, 'directChats', chat.id), {
            status: 'active',
            updatedAt: serverTimestamp(),
          });
          setInboxOpen(false);
          navigateToView({ kind: 'direct', chatId: chat.id });
        }}
        onDeclineRequest={async (chat) => {
          await updateDoc(doc(db, 'directChats', chat.id), {
            status: 'declined',
            updatedAt: serverTimestamp(),
          });
          showToast('Request declined. Sender cannot re-request.');
        }}
        onOpenChat={(chat) => navigateToView({ kind: 'direct', chatId: chat.id })}
      />

      {/* Profile Modal */}
      <ProfileModal
        isOpen={profileModalState.open}
        initialTab={profileModalState.tab}
        profile={profile}
        userEmail={firebaseUser.email}
        blockedUsers={blockedUsers}
        friendRequests={friendRequests}
        registeredDirectory={publicProfiles}
        onClose={() => {
          setPreviewThemeIndex(null);
          setProfileModalState({ open: false, tab: 'profile' });
        }}
        onPreviewTheme={(idx) => setPreviewThemeIndex(idx)}
        onSaveProfile={async (updates) => {
          await updateDoc(doc(db, 'publicProfiles', firebaseUser.uid), {
            guestName: updates.guestName,
            themeIndex: updates.themeIndex,
            photoDataUrl: updates.photoDataUrl,
            updatedAt: serverTimestamp(),
          });
          setThemeIndex(updates.themeIndex);
          setPreviewThemeIndex(null);
          setProfile((prev) =>
            prev
              ? {
                  ...prev,
                  guestName: updates.guestName,
                  themeIndex: updates.themeIndex,
                  photoDataUrl: updates.photoDataUrl,
                }
              : prev
          );
          if (activeRoom) {
            await updateDoc(doc(db, 'rooms', activeRoom.id, 'members', firebaseUser.uid), {
              guestName: updates.guestName,
              themeIndex: updates.themeIndex,
              photoDataUrl: updates.photoDataUrl,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
          showToast('Profile updated.');
        }}
        onUpgradeWithGoogle={handleUpgradeWithGoogle}
        onAcceptFriend={async (req) => {
          await updateDoc(doc(db, 'friendRequests', req.id), {
            status: 'accepted',
            updatedAt: serverTimestamp(),
          });
          showToast(`You and ${req.fromName} are now Friends!`);
        }}
        onDeclineOrRemoveFriend={async (req) => {
          await deleteDoc(doc(db, 'friendRequests', req.id));
        }}
        onSendFriendRequest={(target) => handleFriendAction(target)}
        onOpenDirectChatFromFriend={handleRequestDirectChat}
        onUnblockUser={async (blockedUid) => {
          await deleteDoc(doc(db, 'users', firebaseUser.uid, 'blocked', blockedUid));
          showToast('User unblocked.');
        }}
        onOpenLegal={() => setLegalModalOpen(true)}
        onDeleteAccount={handleDeleteAccount}
        onSignOut={async () => {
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

      {/* Person Dialog */}
      <PersonActionModal
        person={selectedPerson}
        currentUserIsRegistered={profile.isRegistered}
        isBlocked={selectedPerson ? blockedUids.has(selectedPerson.uid) : false}
        directStatus={selectedPerson ? getDirectStatusForPerson(selectedPerson.uid) : 'none'}
        friendStatus={selectedPerson ? getFriendStatusForPerson(selectedPerson.uid) : 'none'}
        onClose={() => setSelectedPerson(null)}
        onRequestDirectChat={handleRequestDirectChat}
        onFriendAction={handleFriendAction}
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
          if (activeRoom && muteTarget) {
            await handleMuteGuestInRoom(activeRoom.id, muteTarget, minutes, reason);
          }
        }}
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
          await setDoc(doc(db, 'users', firebaseUser.uid, 'private', 'account'), {
            uid: firebaseUser.uid,
            policyVersion: POLICY_VERSION,
            policyAcceptedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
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
