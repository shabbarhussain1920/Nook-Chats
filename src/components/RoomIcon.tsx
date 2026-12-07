import React from 'react';
import { Code2, Coffee, Heart, MessageCircle, Music, Sparkles, Trophy } from 'lucide-react';
import { RoomIconType } from '../types/nook';

export const ROOM_ICONS: { id: RoomIconType; label: string }[] = [
  { id: 'chat', label: 'Chat' },
  { id: 'code', label: 'Tech' },
  { id: 'music', label: 'Music' },
  { id: 'coffee', label: 'Coffee' },
  { id: 'heart', label: 'Dating' },
  { id: 'sparkles', label: 'Vibe' },
  { id: 'sports', label: 'Sports' },
];

export const RoomIcon: React.FC<{ icon: RoomIconType; className?: string }> = ({
  icon,
  className = 'w-5 h-5',
}) => {
  switch (icon) {
    case 'code':
      return <Code2 className={className} />;
    case 'music':
      return <Music className={className} />;
    case 'coffee':
      return <Coffee className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'sports':
      return <Trophy className={className} />;
    case 'chat':
    default:
      return <MessageCircle className={className} />;
  }
};
