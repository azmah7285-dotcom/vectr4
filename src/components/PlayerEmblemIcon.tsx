import React from 'react';
import {
  Crosshair,
  Crown,
  Flame,
  Shield,
  Skull,
  Star,
  Swords,
  Zap,
} from 'lucide-react';
import { PlayerEmblemId } from '../types/game';

interface PlayerEmblemIconProps {
  emblemId: PlayerEmblemId;
  className?: string;
  style?: React.CSSProperties;
}

export const PlayerEmblemIcon: React.FC<PlayerEmblemIconProps> = ({
  emblemId,
  className = 'w-4 h-4',
  style,
}) => {
  switch (emblemId) {
    case 'skull':
      return <Skull className={className} style={style} />;
    case 'flame':
      return <Flame className={className} style={style} />;
    case 'crown':
      return <Crown className={className} style={style} />;
    case 'zap':
      return <Zap className={className} style={style} />;
    case 'shield':
      return <Shield className={className} style={style} />;
    case 'star':
      return <Star className={className} style={style} />;
    case 'swords':
      return <Swords className={className} style={style} />;
    default:
      return <Crosshair className={className} style={style} />;
  }
};
