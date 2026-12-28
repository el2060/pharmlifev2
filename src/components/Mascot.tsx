export type MascotMood = 'happy' | 'thinking' | 'cheer';

/** The capsule helper. Decorative only: the message beside it always carries the meaning. */
export function Mascot({ mood = 'happy', className = '' }: { mood?: MascotMood; className?: string }) {
  return (
    <svg className={`mascot ${className}`} data-mood={mood} viewBox="0 0 120 150" aria-hidden="true" focusable="false">
      <ellipse className="mascot-shadow" cx="60" cy="143" rx="31" ry="5.5" fill="#1d3f45" opacity=".16" />
      <g className="mascot-body">
        <g stroke="#1d3f45" strokeWidth="7" strokeLinecap="round" fill="none">
          <path className="mascot-arm-left" d={mood === 'cheer' ? 'M29 78 Q12 66 13 47' : 'M29 84 Q14 90 15 104'} />
          <path className="mascot-arm-right" d={mood === 'happy' || mood === 'cheer' ? 'M91 78 Q108 66 107 47' : 'M91 86 Q101 82 86 69'} />
          <path d="M48 126 V138 M72 126 V138" />
        </g>
        <path d="M28 70 V44 a32 32 0 0 1 64 0 V70 Z" fill="#ff7f6b" />
        <path d="M28 70 V98 a32 32 0 0 0 64 0 V70 Z" fill="#fffdf6" />
        <path d="M28 44 a32 32 0 0 1 64 0 V98 a32 32 0 0 1 -64 0 Z" fill="none" stroke="#1d3f45" strokeWidth="5" />
        <path d="M28 70 H92" stroke="#1d3f45" strokeWidth="4" />
        <path d="M39 53 V44 a21 21 0 0 1 10 -17" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" opacity=".75" />
        <g className="mascot-eyes" fill="#1d3f45">
          <ellipse cx="48" cy="87" rx="5" ry="6.5" /><ellipse cx="72" cy="87" rx="5" ry="6.5" />
          <circle cx="50" cy="84.5" r="1.8" fill="#fff" /><circle cx="74" cy="84.5" r="1.8" fill="#fff" />
        </g>
        <ellipse cx="40" cy="97" rx="5" ry="3" fill="#ffa99b" /><ellipse cx="80" cy="97" rx="5" ry="3" fill="#ffa99b" />
        {mood === 'thinking'
          ? <path d="M55 102 H65" stroke="#1d3f45" strokeWidth="4" strokeLinecap="round" />
          : <path d="M52 98 Q60 109 68 98 Z" fill="#c4432f" stroke="#1d3f45" strokeWidth="3" strokeLinejoin="round" />}
      </g>
    </svg>
  );
}
