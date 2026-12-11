import { Timestamp } from 'firebase/firestore';

export type RoomIconType = 'chat' | 'code' | 'music' | 'coffee' | 'sparkles' | 'sports' | 'heart';
export type MessageType = 'text' | 'photo' | 'video' | 'audio' | 'gif' | 'sticker' | 'system';
export type StickerKind = 'badge' | 'photo';
export type StickerShape = 'pill' | 'round' | 'badge';
export type ReportReason = 'Spam' | 'Harassment' | 'Inappropriate content' | 'Hate speech' | 'Other';

export interface PublicProfile {
  uid: string;
  guestName: string;
  nookId?: string;
  themeIndex: number;
  photoDataUrl?: string;
  statusText?: string;
  friendCount?: number;
  isRegistered: boolean;
  isPublic: boolean;
  isOnline: boolean;
  sessionToken?: string;
  expiresAt?: Timestamp;
  lastSeenAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GuestSession {
  sessionToken: string;
  uid: string;
  guestName: string;
  usernameHash: string;
  expiresAt: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PrivateAccount {
  uid: string;
  policyVersion: string;
  policyAcceptedAt?: Timestamp;
  email?: string;
  updatedAt?: Timestamp;
}

export interface BlockedUser {
  uid: string;
  blockedUid: string;
  blockedGuestName: string;
  createdAt?: Timestamp;
}

export interface CustomSticker {
  id: string;
  uid: string;
  kind: StickerKind;
  shape: StickerShape;
  label?: string;
  colorHex?: string;
  imageDataUrl?: string;
  expiresAt: Timestamp;
  createdAt?: Timestamp;
}

export interface Room {
  id: string;
  name: string;
  topic: string;
  icon: RoomIconType;
  themeIndex: number;
  videoEnabled: boolean;
  notifyJoinLeave?: boolean;
  isFeatured: boolean;
  isActive: boolean;
  hostUid: string;
  hostName: string;
  lastMessageAt?: Timestamp;
  lastMessagePreview?: string;
  expiresAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RoomMember {
  uid: string;
  roomId: string;
  guestName: string;
  themeIndex: number;
  photoDataUrl?: string;
  isRegistered: boolean;
  isOnline: boolean;
  isTyping: boolean;
  inVideoStage: boolean;
  stageMicMuted?: boolean;
  stageCamOff?: boolean;
  lastReadAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RoomMute {
  uid: string;
  roomId: string;
  roomHostUid: string;
  mutedGuestName: string;
  mutedByUid: string;
  reason?: string;
  mutedUntil: Timestamp;
  createdAt?: Timestamp;
}

export interface StickerPayload {
  id?: string;
  kind: StickerKind;
  shape: StickerShape;
  label?: string;
  colorHex?: string;
  imageDataUrl?: string;
}

export interface ReplyPayload {
  id: string;
  senderName: string;
  text?: string;
  type: MessageType;
}

export interface ChatMessage {
  id: string;
  containerId: string;
  senderUid: string;
  senderName: string;
  senderThemeIndex: number;
  senderPhoto?: string;
  senderIsRegistered: boolean;
  senderIsHost: boolean;
  type: MessageType;
  text?: string;
  mediaUrl?: string;
  mediaDurationSec?: number;
  gifId?: string;
  sticker?: StickerPayload;
  replyTo?: ReplyPayload;
  reactions?: Record<string, string[]>;
  seenBy?: Record<string, string>;
  participants?: string[];
  expiresAt: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DirectChatActiveCall {
  callId: string;
  callerUid: string;
  calleeUid: string;
  callerName: string;
  mode: 'audio' | 'video';
  status: 'ringing' | 'connected' | 'ended' | 'declined';
  startedAtMs: number;
}

export interface DirectChat {
  id: string;
  participants: string[];
  requesterUid: string;
  recipientUid: string;
  requesterName: string;
  recipientName: string;
  requesterThemeIndex: number;
  recipientThemeIndex: number;
  requesterPhoto?: string;
  recipientPhoto?: string;
  status: 'pending' | 'active' | 'declined';
  lastMessageText?: string;
  lastMessageAt?: Timestamp;
  activeCall?: DirectChatActiveCall | null;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DirectCall {
  id: string;
  chatId: string;
  callerUid: string;
  calleeUid: string;
  callerName: string;
  mode: 'audio' | 'video';
  status: 'ringing' | 'connected' | 'ended' | 'declined';
  offer?: string;
  answer?: string;
  callerCandidates?: string[];
  calleeCandidates?: string[];
  callerMicMuted?: boolean;
  calleeMicMuted?: boolean;
  callerCamOff?: boolean;
  calleeCamOff?: boolean;
  conferenceId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FriendCall {
  id: string;
  hostUid: string;
  hostName: string;
  mode: 'audio' | 'video';
  status: 'active' | 'ended';
  invitedUids: string[];
  originChatId?: string;
  startedAtMs: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FriendCallParticipant {
  uid: string;
  callId: string;
  guestName: string;
  themeIndex: number;
  photoDataUrl?: string;
  inCall: boolean;
  micMuted: boolean;
  camOff: boolean;
  declined?: boolean;
  updatedAt?: Timestamp;
}

export interface FriendCallSignal {
  id: string;
  callId: string;
  fromUid: string;
  toUid: string;
  kind: 'offer' | 'answer' | 'ice';
  payload: string;
  createdAt?: Timestamp;
}

export interface FriendRequest {
  id: string;
  participants: string[];
  fromUid: string;
  toUid: string;
  fromName: string;
  toName: string;
  fromThemeIndex: number;
  toThemeIndex: number;
  fromPhoto?: string;
  toPhoto?: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ContentReport {
  id: string;
  roomId: string;
  roomHostUid: string;
  messageId: string;
  messageSnippet?: string;
  reportedUid: string;
  reportedName: string;
  reporterUid: string;
  reporterName: string;
  reason: ReportReason;
  details?: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolutionNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface VideoSignal {
  id: string;
  roomId: string;
  fromUid: string;
  toUid: string;
  kind: 'offer' | 'answer' | 'ice';
  payload: string;
  createdAt?: Timestamp;
}
