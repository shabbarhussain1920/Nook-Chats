import { RoomIconType, StickerPayload } from '../types/nook';

export interface FeaturedRoomSeed {
  id: string;
  name: string;
  topic: string;
  icon: RoomIconType;
  themeIndex: number;
  videoEnabled: boolean;
  icebreakers: [string, string, string];
}

export const FEATURED_ROOMS: FeaturedRoomSeed[] = [
  {
    id: 'lounge',
    name: 'The Lounge',
    topic: 'Everyday banter & friendly hellos',
    icon: 'chat',
    themeIndex: 0,
    videoEnabled: true,
    icebreakers: [
      'What’s one small win from your week so far?',
      'Drop a quick hello and where you’re tuning in from!',
      'What’s your go-to comfort snack right now?',
    ],
  },
  {
    id: 'build-tech',
    name: 'Build & Tech',
    topic: 'Apps, code, gadgets & side projects',
    icon: 'code',
    themeIndex: 2,
    videoEnabled: true,
    icebreakers: [
      'What side project or tool are you tinkering with today?',
      'Tabs vs. spaces, or favorite keyboard switch?',
      'Share a neat dev trick or app you discovered recently.',
    ],
  },
  {
    id: 'music-culture',
    name: 'Music & Culture',
    topic: 'Tracks, films, books & recommendations',
    icon: 'music',
    themeIndex: 1,
    videoEnabled: false,
    icebreakers: [
      'What album or track has been on repeat this week?',
      'Recommend a film or book everyone should experience once.',
      'What’s the best live concert or exhibit you’ve attended?',
    ],
  },
  {
    id: 'coffee-ideas',
    name: 'Coffee & Ideas',
    topic: 'Spontaneous thoughts & brainstorms',
    icon: 'coffee',
    themeIndex: 3,
    videoEnabled: false,
    icebreakers: [
      'Coffee, matcha, or tea — what’s in your cup?',
      'Pitch a tiny, delightfully useless invention.',
      'If you had an extra free Saturday, how would you spend it?',
    ],
  },
  {
    id: 'dating-room',
    name: 'Dating Room',
    topic: 'Warm introductions, flirting & singles banter',
    icon: 'heart',
    themeIndex: 4,
    videoEnabled: true,
    icebreakers: [
      'What’s your idea of a genuinely great first date?',
      'Coffee walk, live music, or cozy dinner — pick one!',
      'Share a green flag you always appreciate in someone.',
    ],
  },
];

export const DEFAULT_ICEBREAKERS: [string, string, string] = [
  'Say hello and share what brought you to this room!',
  'What’s something interesting on your mind today?',
  'Drop a sticker or photo to kick off the conversation.',
];

export interface GifPreset {
  id: string;
  label: string;
  caption: string;
  bgFrom: string;
  bgTo: string;
  emoji: string;
  animation: 'float' | 'wave' | 'pulse';
}

export const BUILTIN_GIFS: GifPreset[] = [
  { id: 'gif-wave', label: 'Warm Hello', caption: 'Hey there!', bgFrom: '#C85A32', bgTo: '#E88F67', emoji: '👋', animation: 'wave' },
  { id: 'gif-coffee', label: 'Coffee Break', caption: 'Sip & chat', bgFrom: '#945D0A', bgTo: '#D9A045', emoji: '☕', animation: 'float' },
  { id: 'gif-clap', label: 'Big Applause', caption: 'Bravo!', bgFrom: '#31624B', bgTo: '#5DA684', emoji: '👏', animation: 'wave' },
  { id: 'gif-fire', label: 'On Fire', caption: 'So good!', bgFrom: '#B83B28', bgTo: '#F07148', emoji: '🔥', animation: 'float' },
  { id: 'gif-party', label: 'Celebrate', caption: 'Cheers!', bgFrom: '#83415A', bgTo: '#C97294', emoji: '🎉', animation: 'wave' },
  { id: 'gif-music', label: 'Vibing', caption: 'Good tunes', bgFrom: '#216A6E', bgTo: '#55A8AD', emoji: '🎧', animation: 'float' },
  { id: 'gif-laugh', label: 'Cracking Up', caption: 'Haha!', bgFrom: '#C58524', bgTo: '#EDC06B', emoji: '😂', animation: 'wave' },
  { id: 'gif-heart', label: 'Sending Love', caption: 'Much love', bgFrom: '#A83B54', bgTo: '#E47B92', emoji: '💖', animation: 'pulse' },
  { id: 'gif-rocket', label: 'Shipped It', caption: 'Launch day!', bgFrom: '#3F597A', bgTo: '#7195C4', emoji: '🚀', animation: 'float' },
  { id: 'gif-mindblown', label: 'Mind Blown', caption: 'Whoa!', bgFrom: '#51447A', bgTo: '#8C7CC4', emoji: '🤯', animation: 'pulse' },
];

export const BUILTIN_STICKERS: (StickerPayload & { id: string })[] = [
  { id: 'stk-cozy', kind: 'badge', shape: 'pill', label: 'Cozy Vibes', colorHex: '#C85A32' },
  { id: 'stk-ship', kind: 'badge', shape: 'badge', label: 'Shipped!', colorHex: '#3F597A' },
  { id: 'stk-tea', kind: 'badge', shape: 'round', label: 'Tea Time', colorHex: '#3E6B56' },
  { id: 'stk-brb', kind: 'badge', shape: 'pill', label: 'BRB 5m', colorHex: '#C58524' },
  { id: 'stk-kind', kind: 'badge', shape: 'badge', label: 'Stay Kind', colorHex: '#8C4A63' },
  { id: 'stk-jam', kind: 'badge', shape: 'round', label: 'Jamming', colorHex: '#2E787C' },
];
