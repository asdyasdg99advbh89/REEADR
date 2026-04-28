import React from 'react';
import { splitWord } from '@/src/lib/reader-utils';
import { cn } from '@/lib/utils';

interface ORPDisplayProps {
  word: string;
  fontSize: number;
  fontFamily: string;
  className?: string;
}

export const ORPDisplay: React.FC<ORPDisplayProps> = ({ word, fontSize, fontFamily, className }) => {
  const { left, orp, right } = splitWord(word);

  return (
    <div 
      className={cn(
        "flex items-center relative w-full h-[400px] select-none tracking-[-0.04em] overflow-visible",
        className
      )}
      style={{ fontFamily, fontSize: `${fontSize}px` }}
    >
      {/* The 1/3 point is our reference anchor */}
      <div className="absolute left-1/3 flex items-center justify-center overflow-visible z-20">
        {/* Centering the ORP container itself exactly at the 1/3 line */}
        <div className="relative flex items-center justify-center -translate-x-1/2">
          <span className="text-primary relative inline-flex items-center justify-center tabular-nums">
            {orp}
            {/* Left part positioned to the left of ORP */}
            <span className="absolute right-full pr-[0.15em] text-foreground text-right whitespace-pre tabular-nums">
              {left}
            </span>
            {/* Right part positioned to the right of ORP */}
            <span className="absolute left-full pl-[0.15em] text-foreground text-left whitespace-pre tabular-nums">
              {right}
            </span>
          </span>
        </div>
      </div>
    </div>
  );
};
