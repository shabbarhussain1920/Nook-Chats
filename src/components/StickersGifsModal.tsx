import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Delete,
  ImagePlus,
  Plus,
  Search,
  Send,
  Smile,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { BUILTIN_GIFS, BUILTIN_STICKERS } from '../constants/rooms';
import { BADGE_THEMES } from '../constants/themes';
import { CustomSticker, StickerKind, StickerPayload, StickerShape } from '../types/nook';
import { compressImageFile } from '../utils/media';

export type PickerTab = 'emojis' | 'gifs' | 'stickers' | 'create';

interface EmojiEntry {
  char: string;
  keywords: string;
}

interface EmojiCategory {
  id: string;
  label: string;
  icon: string;
  emojis: EmojiEntry[];
}

const RECENT_EMOJIS_KEY = 'nook_recent_emojis';

const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'smileys',
    label: 'Smileys & Emotion',
    icon: '😀',
    emojis: [
      { char: '😀', keywords: 'grinning happy smile face' },
      { char: '😃', keywords: 'smile happy joy face' },
      { char: '😄', keywords: 'laugh happy smile' },
      { char: '😁', keywords: 'grin teeth happy' },
      { char: '😆', keywords: 'laughing haha lol' },
      { char: '😅', keywords: 'sweat laugh relief nervous' },
      { char: '🤣', keywords: 'rofl lol laugh crying funny' },
      { char: '😂', keywords: 'joy lol tears laugh funny' },
      { char: '🙂', keywords: 'slight smile ok' },
      { char: '😉', keywords: 'wink flirt' },
      { char: '😊', keywords: 'blush happy warm smile' },
      { char: '😇', keywords: 'angel halo innocent' },
      { char: '🥰', keywords: 'love hearts smiling adore' },
      { char: '😍', keywords: 'heart eyes love crush' },
      { char: '🤩', keywords: 'star struck wow amazing' },
      { char: '😘', keywords: 'kiss love heart' },
      { char: '😋', keywords: 'yum delicious tasty tongue' },
      { char: '😜', keywords: 'wink tongue crazy playful' },
      { char: '🤪', keywords: 'zany goofy silly' },
      { char: '🤗', keywords: 'hug warm hands' },
      { char: '🤭', keywords: 'oops giggle hand mouth' },
      { char: '🤫', keywords: 'shh quiet secret' },
      { char: '🤔', keywords: 'thinking hmm wonder' },
      { char: '🫡', keywords: 'salute respect yes sir' },
      { char: '🤐', keywords: 'zipper mouth quiet secret' },
      { char: '🤨', keywords: 'raised eyebrow suspicious' },
      { char: '😐', keywords: 'neutral meh straight' },
      { char: '🙄', keywords: 'eye roll whatever' },
      { char: '😏', keywords: 'smirk smug' },
      { char: '😌', keywords: 'relieved peaceful calm' },
      { char: '😴', keywords: 'sleeping tired zzz' },
      { char: '🤤', keywords: 'drool hungry' },
      { char: '😷', keywords: 'mask sick' },
      { char: '🤒', keywords: 'sick fever ill' },
      { char: '🥳', keywords: 'party celebrate birthday' },
      { char: '😎', keywords: 'cool sunglasses awesome' },
      { char: '🤓', keywords: 'nerd glasses smart' },
      { char: '🧐', keywords: 'monocle inspect curious' },
      { char: '😕', keywords: 'confused unsure' },
      { char: '😟', keywords: 'worried concerned' },
      { char: '😮', keywords: 'wow surprised open mouth' },
      { char: '😲', keywords: 'astonished shocked wow' },
      { char: '😳', keywords: 'flushed embarrassed shy' },
      { char: '🥺', keywords: 'pleading puppy eyes please' },
      { char: '🥹', keywords: 'holding back tears touched proud' },
      { char: '😢', keywords: 'cry sad tear' },
      { char: '😭', keywords: 'sobbing crying loud sad' },
      { char: '😱', keywords: 'scream shocked scared' },
      { char: '😤', keywords: 'huffing frustrated proud' },
      { char: '😡', keywords: 'angry mad rage' },
      { char: '🤯', keywords: 'mind blown shocked explode' },
      { char: '💀', keywords: 'skull dead laughing' },
      { char: '🤡', keywords: 'clown funny' },
      { char: '👻', keywords: 'ghost spooky boo' },
      { char: '💩', keywords: 'poop funny' },
      { char: '🙈', keywords: 'see no evil monkey shy' },
    ],
  },
  {
    id: 'gestures',
    label: 'Gestures & People',
    icon: '👋',
    emojis: [
      { char: '👋', keywords: 'wave hello hi bye' },
      { char: '🤚', keywords: 'raised hand stop' },
      { char: '👌', keywords: 'ok perfect nice' },
      { char: '✌️', keywords: 'peace victory two' },
      { char: '🤞', keywords: 'crossed fingers luck hope' },
      { char: '🫰', keywords: 'finger heart money snap' },
      { char: '🤟', keywords: 'love you hand rock' },
      { char: '🤘', keywords: 'rock on metal' },
      { char: '🤙', keywords: 'call me shaka chill' },
      { char: '👈', keywords: 'point left' },
      { char: '👉', keywords: 'point right' },
      { char: '👆', keywords: 'point up' },
      { char: '👇', keywords: 'point down' },
      { char: '👍', keywords: 'thumbs up yes like good ok' },
      { char: '👎', keywords: 'thumbs down no bad dislike' },
      { char: '✊', keywords: 'fist power solidarity' },
      { char: '👊', keywords: 'fist bump punch bro' },
      { char: '👏', keywords: 'clap applause bravo congrats' },
      { char: '🙌', keywords: 'raised hands celebrate hooray' },
      { char: '🫶', keywords: 'heart hands love appreciate' },
      { char: '👐', keywords: 'open hands hug' },
      { char: '🤝', keywords: 'handshake deal agree' },
      { char: '🙏', keywords: 'pray please thanks namaste' },
      { char: '💪', keywords: 'muscle strong gym flex' },
      { char: '🫂', keywords: 'people hugging comfort' },
      { char: '👀', keywords: 'eyes looking watching' },
      { char: '🧠', keywords: 'brain smart idea' },
      { char: '💃', keywords: 'dance party woman' },
      { char: '🕺', keywords: 'dance party man' },
      { char: '🤦', keywords: 'facepalm sigh' },
      { char: '🤷', keywords: 'shrug dunno whatever' },
      { char: '🙋', keywords: 'raising hand me hi' },
    ],
  },
  {
    id: 'hearts',
    label: 'Hearts & Symbols',
    icon: '❤️',
    emojis: [
      { char: '❤️', keywords: 'red heart love' },
      { char: '🧡', keywords: 'orange heart love' },
      { char: '💛', keywords: 'yellow heart love' },
      { char: '💚', keywords: 'green heart love' },
      { char: '💙', keywords: 'blue heart love' },
      { char: '💜', keywords: 'purple heart love' },
      { char: '🖤', keywords: 'black heart' },
      { char: '🤍', keywords: 'white heart pure' },
      { char: '🩷', keywords: 'pink heart cute' },
      { char: '💔', keywords: 'broken heart sad' },
      { char: '❤️‍🔥', keywords: 'heart on fire passion' },
      { char: '💕', keywords: 'two hearts love' },
      { char: '💞', keywords: 'revolving hearts' },
      { char: '💓', keywords: 'beating heart' },
      { char: '💖', keywords: 'sparkling heart' },
      { char: '💘', keywords: 'cupid arrow heart' },
      { char: '💯', keywords: 'hundred perfect 100 agree' },
      { char: '🔥', keywords: 'fire lit hot awesome' },
      { char: '✨', keywords: 'sparkles magic shine' },
      { char: '⭐', keywords: 'star favorite' },
      { char: '🌟', keywords: 'glowing star shine' },
      { char: '⚡', keywords: 'lightning bolt fast energy' },
      { char: '💥', keywords: 'boom explosion bang' },
      { char: '💫', keywords: 'dizzy star' },
      { char: '✅', keywords: 'check mark yes done' },
      { char: '❌', keywords: 'cross no cancel' },
      { char: '❓', keywords: 'question mark' },
      { char: '❗', keywords: 'exclamation important' },
    ],
  },
  {
    id: 'activities',
    label: 'Activities & Celebration',
    icon: '🎉',
    emojis: [
      { char: '🎉', keywords: 'party popper congrats celebrate' },
      { char: '🎊', keywords: 'confetti celebrate' },
      { char: '🎈', keywords: 'balloon birthday party' },
      { char: '🎁', keywords: 'gift present birthday' },
      { char: '🎂', keywords: 'birthday cake celebrate' },
      { char: '🏆', keywords: 'trophy win champion' },
      { char: '🥇', keywords: 'first place gold medal win' },
      { char: '🎯', keywords: 'bullseye target goal' },
      { char: '🎮', keywords: 'video game controller play' },
      { char: '🎲', keywords: 'dice game luck' },
      { char: '🎵', keywords: 'music note song' },
      { char: '🎶', keywords: 'music notes melody' },
      { char: '🎤', keywords: 'microphone sing karaoke' },
      { char: '🎧', keywords: 'headphones music listen' },
      { char: '🎬', keywords: 'movie film action' },
      { char: '📸', keywords: 'camera photo flash' },
      { char: '⚽', keywords: 'soccer football sport' },
      { char: '🏀', keywords: 'basketball sport' },
      { char: '🏏', keywords: 'cricket bat sport' },
      { char: '🏸', keywords: 'badminton sport' },
      { char: '♟️', keywords: 'chess strategy game' },
      { char: '🎨', keywords: 'art paint palette' },
      { char: '📚', keywords: 'books study read' },
      { char: '💻', keywords: 'laptop work code computer' },
    ],
  },
  {
    id: 'food',
    label: 'Food & Drink',
    icon: '☕',
    emojis: [
      { char: '☕', keywords: 'coffee tea morning cafe' },
      { char: '🍵', keywords: 'green tea chai cup' },
      { char: '🧋', keywords: 'boba bubble tea' },
      { char: '🥤', keywords: 'soda drink cup' },
      { char: '🍻', keywords: 'cheers beer drinks' },
      { char: '🥂', keywords: 'champagne cheers toast' },
      { char: '🍕', keywords: 'pizza food slice' },
      { char: '🍔', keywords: 'burger food' },
      { char: '🍟', keywords: 'fries snacks' },
      { char: '🌮', keywords: 'taco food' },
      { char: '🍜', keywords: 'noodles ramen soup' },
      { char: '🍛', keywords: 'curry rice food' },
      { char: '🍣', keywords: 'sushi food' },
      { char: '🍩', keywords: 'donut sweet dessert' },
      { char: '🍪', keywords: 'cookie snack sweet' },
      { char: '🍰', keywords: 'cake slice dessert' },
      { char: '🍫', keywords: 'chocolate sweet' },
      { char: '🍦', keywords: 'ice cream dessert' },
      { char: '🍿', keywords: 'popcorn movie snack' },
      { char: '🍎', keywords: 'apple fruit' },
      { char: '🍓', keywords: 'strawberry fruit' },
      { char: '🥭', keywords: 'mango fruit' },
      { char: '🍉', keywords: 'watermelon fruit' },
      { char: '🥑', keywords: 'avocado food' },
    ],
  },
  {
    id: 'nature',
    label: 'Nature & Travel',
    icon: '🌍',
    emojis: [
      { char: '☀️', keywords: 'sun sunny morning bright' },
      { char: '🌤️', keywords: 'sun cloud weather' },
      { char: '🌧️', keywords: 'rain weather' },
      { char: '🌈', keywords: 'rainbow colors' },
      { char: '🌙', keywords: 'moon night goodnight' },
      { char: '🌸', keywords: 'cherry blossom flower pink' },
      { char: '🌹', keywords: 'rose flower romance' },
      { char: '🌻', keywords: 'sunflower bright' },
      { char: '🌿', keywords: 'leaf plant nature' },
      { char: '🍀', keywords: 'four leaf clover luck' },
      { char: '🐶', keywords: 'dog puppy pet' },
      { char: '🐱', keywords: 'cat kitty pet' },
      { char: '🐼', keywords: 'panda cute bear' },
      { char: '🦊', keywords: 'fox animal' },
      { char: '🦋', keywords: 'butterfly nature' },
      { char: '🌍', keywords: 'earth world globe' },
      { char: '✈️', keywords: 'airplane travel flight' },
      { char: '🚗', keywords: 'car drive travel' },
      { char: '🚀', keywords: 'rocket launch space fast' },
      { char: '🏖️', keywords: 'beach vacation summer' },
      { char: '🏔️', keywords: 'mountain hike travel' },
      { char: '🏠', keywords: 'home house' },
      { char: '⏰', keywords: 'alarm clock time' },
      { char: '💡', keywords: 'lightbulb idea bright' },
    ],
  },
];

function loadRecentEmojis(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_EMOJIS_KEY);
    if (!raw) return ['😂', '❤️', '👍', '🔥', '🙏', '😊', '🎉', '😍'];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((x): x is string => typeof x === 'string').slice(0, 16);
    }
  } catch {
    // Ignore storage issues
  }
  return ['😂', '❤️', '👍', '🔥', '🙏', '😊', '🎉', '😍'];
}

function saveRecentEmojis(list: string[]): void {
  try {
    window.localStorage.setItem(RECENT_EMOJIS_KEY, JSON.stringify(list.slice(0, 16)));
  } catch {
    // Ignore storage issues
  }
}

interface StickersGifsModalProps {
  isOpen: boolean;
  initialTab?: PickerTab;
  draftText?: string;
  customStickers: CustomSticker[];
  onClose: () => void;
  onInsertEmoji?: (emoji: string) => void;
  onBackspaceEmoji?: () => void;
  onSendDraft?: () => void;
  onSendGif: (gifId: string) => void;
  onSendSticker: (sticker: StickerPayload) => void;
  onCreateCustomSticker: (data: {
    kind: StickerKind;
    shape: StickerShape;
    label: string;
    colorHex: string;
    imageDataUrl?: string;
  }) => Promise<void>;
  onDeleteCustomSticker: (id: string) => Promise<void>;
}

export const StickerGraphic: React.FC<{ sticker: StickerPayload; size?: 'sm' | 'lg' }> = ({
  sticker,
  size = 'lg',
}) => {
  const isSmall = size === 'sm';
  const shapeClass =
    sticker.shape === 'round'
      ? 'rounded-full aspect-square'
      : sticker.shape === 'pill'
      ? 'rounded-full px-4'
      : 'rounded-2xl px-3.5';

  if (sticker.kind === 'photo' && sticker.imageDataUrl) {
    return (
      <div
        className={`relative overflow-hidden border-2 border-white/80 shadow-sm inline-flex items-center justify-center bg-[var(--nook-surface-muted)] ${
          sticker.shape === 'round'
            ? 'rounded-full'
            : sticker.shape === 'pill'
            ? 'rounded-full aspect-[16/10]'
            : 'rounded-2xl'
        } ${isSmall ? 'w-14 h-14' : 'w-28 h-28'}`}
      >
        <img
          src={sticker.imageDataUrl}
          alt={sticker.label || 'Photo sticker'}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        {sticker.label ? (
          <span
            className="absolute bottom-1 inset-x-1 text-center text-[10px] font-bold text-white px-1.5 py-0.5 rounded-full truncate"
            style={{ backgroundColor: sticker.colorHex || 'rgba(0,0,0,0.65)' }}
          >
            {sticker.label}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center justify-center font-display font-bold text-white shadow-sm select-none ${shapeClass} ${
        isSmall ? 'min-w-[64px] h-10 text-xs' : 'min-w-[96px] min-h-[52px] py-2.5 text-sm'
      }`}
      style={{ backgroundColor: sticker.colorHex || '#C85A32' }}
    >
      <span className="truncate max-w-[140px]">{sticker.label || 'Nook'}</span>
    </div>
  );
};

export const StickersGifsModal: React.FC<StickersGifsModalProps> = ({
  isOpen,
  initialTab = 'emojis',
  draftText = '',
  customStickers,
  onClose,
  onInsertEmoji,
  onBackspaceEmoji,
  onSendDraft,
  onSendGif,
  onSendSticker,
  onCreateCustomSticker,
  onDeleteCustomSticker,
}) => {
  const [tab, setTab] = useState<PickerTab>(initialTab);
  const [emojiSearch, setEmojiSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('recent');
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => loadRecentEmojis());

  const [kind, setKind] = useState<StickerKind>('badge');
  const [shape, setShape] = useState<StickerShape>('pill');
  const [label, setLabel] = useState('');
  const [colorHex, setColorHex] = useState(BADGE_THEMES[0].swatch);
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const emojiScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setEmojiSearch('');
    }
  }, [isOpen, initialTab]);

  const filteredSearchEmojis = useMemo(() => {
    const q = emojiSearch.trim().toLowerCase();
    if (!q) return [];
    const seen = new Set<string>();
    const matches: EmojiEntry[] = [];
    for (const cat of EMOJI_CATEGORIES) {
      for (const item of cat.emojis) {
        if (seen.has(item.char)) continue;
        if (item.keywords.includes(q) || item.char.includes(q)) {
          seen.add(item.char);
          matches.push(item);
        }
      }
    }
    return matches;
  }, [emojiSearch]);

  if (!isOpen) return null;

  const handlePickEmoji = (emoji: string) => {
    onInsertEmoji?.(emoji);
    setRecentEmojis((prev) => {
      const next = [emoji, ...prev.filter((e) => e !== emoji)].slice(0, 16);
      saveRecentEmojis(next);
      return next;
    });
  };

  const jumpToEmojiSection = (catId: string) => {
    setActiveCategory(catId);
    setEmojiSearch('');
    const container = emojiScrollRef.current;
    if (!container) return;
    const section = container.querySelector(`[data-emoji-cat="${catId}"]`) as HTMLElement | null;
    if (section) {
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 300, 0.76, 150000);
      setImageDataUrl(compressed);
    } catch {
      setError('Could not process image file.');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = label.trim();
    if (kind === 'badge' && trimmed.length < 1) {
      setError('Enter a short sticker label.');
      return;
    }
    if (kind === 'photo' && !imageDataUrl) {
      setError('Upload a photo for your photo sticker.');
      return;
    }
    setCreating(true);
    try {
      await onCreateCustomSticker({
        kind,
        shape,
        label: trimmed.slice(0, 24),
        colorHex,
        ...(kind === 'photo' && imageDataUrl ? { imageDataUrl } : {}),
      });
      setLabel('');
      setImageDataUrl('');
      setTab('stickers');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save custom sticker.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/55 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg h-[76dvh] sm:h-auto sm:max-h-[84dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 sm:py-3.5 border-b border-[var(--nook-border)] shrink-0">
          <div className="flex items-center gap-2">
            <Smile className="w-5 h-5 text-[var(--nook-primary)]" />
            <h2 className="font-display font-bold text-sm sm:text-base">
              Emojis, GIFs &amp; Stickers
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer"
            aria-label="Close picker"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* WhatsApp-Style Top Mode Tabs: Emojis | GIFs | Stickers | Custom */}
        <div className="px-3 sm:px-5 py-2 border-b border-[var(--nook-border)] flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => setTab('emojis')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0 transition-colors ${
              tab === 'emojis'
                ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)]'
                : 'bg-[var(--nook-surface-muted)] text-[var(--nook-text-muted)] hover:text-[var(--nook-text)]'
            }`}
          >
            <Smile className="w-3.5 h-3.5" />
            Emojis
          </button>
          <button
            type="button"
            onClick={() => setTab('gifs')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0 transition-colors ${
              tab === 'gifs'
                ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)]'
                : 'bg-[var(--nook-surface-muted)] text-[var(--nook-text-muted)] hover:text-[var(--nook-text)]'
            }`}
          >
            GIFs ({BUILTIN_GIFS.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('stickers')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0 transition-colors ${
              tab === 'stickers'
                ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)]'
                : 'bg-[var(--nook-surface-muted)] text-[var(--nook-text-muted)] hover:text-[var(--nook-text)]'
            }`}
          >
            Stickers ({BUILTIN_STICKERS.length + customStickers.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('create')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0 transition-colors ${
              tab === 'create'
                ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)]'
                : 'bg-[var(--nook-surface-muted)] text-[var(--nook-text-muted)] hover:text-[var(--nook-text)]'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            Custom
          </button>
        </div>

        {/* Emojis Tab (WhatsApp-style Search + Categories + Multi-tap Insert + Send Bar) */}
        {tab === 'emojis' ? (
          <div className="flex-1 flex flex-col min-h-0">
            {/* Search & Category Quick Bar */}
            <div className="px-3 sm:px-5 pt-2.5 pb-2 border-b border-[var(--nook-border)]/70 space-y-2 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--nook-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={emojiSearch}
                  onChange={(e) => setEmojiSearch(e.target.value)}
                  placeholder="Search emojis (e.g. laugh, heart, fire, coffee)…"
                  className="w-full h-9 pl-8 pr-8 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
                />
                {emojiSearch ? (
                  <button
                    type="button"
                    onClick={() => setEmojiSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--nook-text-muted)] hover:text-[var(--nook-text)] cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : null}
              </div>

              {!emojiSearch.trim() ? (
                <div className="flex items-center justify-between gap-1 overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() => jumpToEmojiSection('recent')}
                    className={`h-8 px-2.5 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      activeCategory === 'recent'
                        ? 'bg-[var(--nook-primary-soft)] text-[var(--nook-primary)]'
                        : 'text-[var(--nook-text-muted)] hover:bg-[var(--nook-surface-muted)]'
                    }`}
                    title="Recently used"
                    aria-label="Recently used emojis"
                  >
                    <Clock className="w-4 h-4" />
                  </button>
                  {EMOJI_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => jumpToEmojiSection(cat.id)}
                      className={`h-8 px-2.5 rounded-lg inline-flex items-center justify-center text-base transition-colors cursor-pointer shrink-0 ${
                        activeCategory === cat.id
                          ? 'bg-[var(--nook-primary-soft)] ring-1 ring-[var(--nook-primary)]/35'
                          : 'hover:bg-[var(--nook-surface-muted)] opacity-80 hover:opacity-100'
                      }`}
                      title={cat.label}
                      aria-label={cat.label}
                    >
                      {cat.icon}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Scrollable Emoji Grid */}
            <div
              ref={emojiScrollRef}
              className="flex-1 overflow-y-auto nook-scroll px-3 sm:px-5 py-3 space-y-4"
            >
              {emojiSearch.trim() ? (
                filteredSearchEmojis.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--nook-text-muted)]">
                      Search results ({filteredSearchEmojis.length})
                    </p>
                    <div className="grid grid-cols-7 sm:grid-cols-8 gap-1">
                      {filteredSearchEmojis.map((item) => (
                        <button
                          key={item.char}
                          type="button"
                          onClick={() => handlePickEmoji(item.char)}
                          className="h-10 rounded-xl flex items-center justify-center text-2xl hover:bg-[var(--nook-surface-muted)] active:scale-90 transition-transform cursor-pointer select-none"
                          aria-label={`Insert ${item.char}`}
                        >
                          {item.char}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="py-10 text-center text-xs text-[var(--nook-text-muted)]">
                    No emojis matched “{emojiSearch.trim()}”.
                  </div>
                )
              ) : (
                <>
                  {/* Recently Used */}
                  {recentEmojis.length > 0 ? (
                    <div data-emoji-cat="recent" className="space-y-1.5 scroll-mt-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--nook-text-muted)]">
                        Recently Used
                      </p>
                      <div className="grid grid-cols-7 sm:grid-cols-8 gap-1">
                        {recentEmojis.map((char) => (
                          <button
                            key={`recent-${char}`}
                            type="button"
                            onClick={() => handlePickEmoji(char)}
                            className="h-10 rounded-xl flex items-center justify-center text-2xl hover:bg-[var(--nook-surface-muted)] active:scale-90 transition-transform cursor-pointer select-none"
                            aria-label={`Insert ${char}`}
                          >
                            {char}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {/* Categorized Sections */}
                  {EMOJI_CATEGORIES.map((cat) => (
                    <div key={cat.id} data-emoji-cat={cat.id} className="space-y-1.5 scroll-mt-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--nook-text-muted)]">
                        {cat.label}
                      </p>
                      <div className="grid grid-cols-7 sm:grid-cols-8 gap-1">
                        {cat.emojis.map((item) => (
                          <button
                            key={`${cat.id}-${item.char}`}
                            type="button"
                            onClick={() => handlePickEmoji(item.char)}
                            className="h-10 rounded-xl flex items-center justify-center text-2xl hover:bg-[var(--nook-surface-muted)] active:scale-90 transition-transform cursor-pointer select-none"
                            aria-label={`Insert ${item.char}`}
                          >
                            {item.char}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>

            {/* Live Message Preview + Backspace & Send Bar (WhatsApp-style) */}
            <div className="px-3 sm:px-5 py-2.5 border-t border-[var(--nook-border)] bg-[var(--nook-surface)] flex items-center gap-2 shrink-0 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
              <div className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] flex items-center">
                {draftText ? (
                  <span className="text-sm text-[var(--nook-text)] truncate">{draftText}</span>
                ) : (
                  <span className="text-xs text-[var(--nook-text-muted)] truncate">
                    Tap emojis to add to your message…
                  </span>
                )}
              </div>

              {draftText && onBackspaceEmoji ? (
                <button
                  type="button"
                  onClick={onBackspaceEmoji}
                  className="w-10 h-10 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] flex items-center justify-center text-[var(--nook-text-muted)] hover:text-[var(--nook-text)] cursor-pointer shrink-0"
                  title="Remove last emoji"
                  aria-label="Backspace"
                >
                  <Delete className="w-4 h-4" />
                </button>
              ) : null}

              {draftText.trim() && onSendDraft ? (
                <button
                  type="button"
                  onClick={onSendDraft}
                  className="h-10 px-3.5 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-95 active:scale-95 transition-transform cursor-pointer shrink-0"
                  title="Send message now"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 px-3.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold hover:opacity-85 cursor-pointer shrink-0"
                >
                  Done
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="p-4 sm:p-5 overflow-y-auto nook-scroll flex-1">
            {tab === 'gifs' && (
              <div className="grid grid-cols-2 gap-3">
                {BUILTIN_GIFS.map((gif) => (
                  <button
                    key={gif.id}
                    type="button"
                    onClick={() => {
                      onSendGif(gif.id);
                      onClose();
                    }}
                    className="group rounded-2xl p-4 text-white text-left flex flex-col justify-between h-28 shadow-xs hover:scale-[1.02] transition-transform cursor-pointer"
                    style={{
                      background: `linear-gradient(135deg, ${gif.bgFrom}, ${gif.bgTo})`,
                    }}
                  >
                    <div className="flex items-center justify-between">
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
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-black/25">
                        GIF
                      </span>
                    </div>
                    <div>
                      <p className="font-display font-bold text-sm leading-tight">{gif.caption}</p>
                      <p className="text-[11px] opacity-85">{gif.label}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {tab === 'stickers' && (
              <div className="space-y-5">
                {customStickers.length > 0 ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-[var(--nook-text-muted)]">
                      <span className="font-semibold">Your 24h Custom Stickers</span>
                      <Sparkles className="w-3.5 h-3.5 text-[var(--nook-primary)]" />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {customStickers.map((stk) => (
                        <div
                          key={stk.id}
                          className="relative rounded-2xl p-3 bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] flex items-center justify-center group"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onSendSticker({
                                id: stk.id,
                                kind: stk.kind,
                                shape: stk.shape,
                                label: stk.label,
                                colorHex: stk.colorHex,
                                ...(stk.imageDataUrl ? { imageDataUrl: stk.imageDataUrl } : {}),
                              });
                              onClose();
                            }}
                            className="cursor-pointer hover:scale-105 transition-transform"
                          >
                            <StickerGraphic sticker={stk} size="sm" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteCustomSticker(stk.id)}
                            className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/50 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity cursor-pointer"
                            title="Delete sticker"
                            aria-label="Delete custom sticker"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[var(--nook-text-muted)]">
                    Built-in Stickers
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {BUILTIN_STICKERS.map((stk) => (
                      <button
                        key={stk.id}
                        type="button"
                        onClick={() => {
                          onSendSticker(stk);
                          onClose();
                        }}
                        className="rounded-2xl p-3 bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] flex items-center justify-center hover:opacity-90 cursor-pointer"
                      >
                        <StickerGraphic sticker={stk} size="sm" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'create' && (
              <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
                <p className="text-xs text-[var(--nook-text-muted)]">
                  Create a custom Badge or Photo sticker. Custom stickers stay saved for 24 hours.
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setKind('badge')}
                    className={`h-9 rounded-xl text-xs font-semibold border cursor-pointer ${
                      kind === 'badge'
                        ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-transparent'
                        : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)]'
                    }`}
                  >
                    Badge Sticker
                  </button>
                  <button
                    type="button"
                    onClick={() => setKind('photo')}
                    className={`h-9 rounded-xl text-xs font-semibold border cursor-pointer ${
                      kind === 'photo'
                        ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-transparent'
                        : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)]'
                    }`}
                  >
                    Photo Sticker
                  </button>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-semibold">Shape</span>
                  <div className="grid grid-cols-3 gap-2">
                    {(['pill', 'round', 'badge'] as StickerShape[]).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setShape(s)}
                        className={`h-9 rounded-xl text-xs font-semibold capitalize border cursor-pointer ${
                          shape === s
                            ? 'bg-[var(--nook-primary-soft)] border-[var(--nook-primary)] text-[var(--nook-primary)]'
                            : 'bg-[var(--nook-surface-muted)] border-transparent'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold" htmlFor="sticker-label">
                    Label {kind === 'photo' ? '(optional)' : '(required)'}
                  </label>
                  <input
                    id="sticker-label"
                    type="text"
                    maxLength={24}
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="e.g. Good Morning!"
                    className="w-full h-10 px-3 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
                  />
                </div>

                {kind === 'photo' ? (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="w-full h-11 rounded-xl border border-dashed border-[var(--nook-border)] bg-[var(--nook-surface-muted)] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ImagePlus className="w-4 h-4 text-[var(--nook-primary)]" />
                      {imageDataUrl ? 'Change sticker photo' : 'Upload sticker photo'}
                    </button>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handlePhotoUpload(e)}
                    />
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <span className="text-xs font-semibold">Color</span>
                  <div className="flex items-center gap-2">
                    {BADGE_THEMES.map((t) => (
                      <button
                        key={t.index}
                        type="button"
                        onClick={() => setColorHex(t.swatch)}
                        className={`w-8 h-8 rounded-full border-2 cursor-pointer ${
                          colorHex === t.swatch
                            ? 'border-[var(--nook-text)] scale-110'
                            : 'border-transparent'
                        }`}
                        style={{ backgroundColor: t.swatch }}
                        aria-label={t.name}
                      />
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl p-4 bg-[var(--nook-surface-muted)] flex flex-col items-center justify-center gap-2">
                  <span className="text-[11px] text-[var(--nook-text-muted)]">Preview</span>
                  <StickerGraphic
                    sticker={{
                      kind,
                      shape,
                      label: label.trim() || (kind === 'badge' ? 'Preview' : ''),
                      colorHex,
                      imageDataUrl,
                    }}
                  />
                </div>

                {error ? <p className="text-xs text-red-600 dark:text-red-400">{error}</p> : null}

                <button
                  type="submit"
                  disabled={creating}
                  className="w-full h-11 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-sm font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  {creating ? 'Saving…' : 'Save 24h Custom Sticker'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
