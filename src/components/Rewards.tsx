import { Star } from 'lucide-react';
import type { CSSProperties } from 'react';

export function Stars({ earned, total, size = 26 }: { earned: number; total: number; size?: number }) {
  return (
    <span className="stars" role="img" aria-label={`${earned} of ${total} stars`}>
      {Array.from({ length: total }, (_, index) => (
        <Star key={index} size={size} data-earned={index < earned} aria-hidden="true"
          style={{ '--order': index } as CSSProperties} />
      ))}
    </span>
  );
}

const confettiColours = ['#ff7f6b', '#ffca3a', '#45c48d', '#62b5f5', '#a88cf0'];

export function Confetti({ pieces = 44 }: { pieces?: number }) {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: pieces }, (_, index) => (
        <span key={index} style={{
          '--x': `${(index * 37) % 100}%`,
          '--drift': `${((index * 53) % 90) - 45}px`,
          '--spin': `${360 + (index * 71) % 540}deg`,
          '--delay': `${((index * 29) % 100) / 90}s`,
          '--fall': `${2.4 + ((index * 17) % 10) / 7}s`,
          background: confettiColours[index % confettiColours.length],
          borderRadius: index % 3 ? '2px' : '50%',
        } as CSSProperties} />
      ))}
    </div>
  );
}
