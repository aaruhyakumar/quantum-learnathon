import React, { useEffect, useState } from 'react';
import './LoadingScreen.css';

interface LoadingScreenProps {
  onComplete: () => void;
}

interface StrokeSpec {
  id: string;
  d: string;
  delay: string;
  duration: string;
}

/**
 * Precision single-stroke geometric sans-serif paths for "QUALUTION".
 * Uniform grid: cap-top = 24, cap-bottom = 104, height = 80.
 * Visual horizontal bounds: x ≈ 26 to 766 -> mathematically centered in viewBox 0..792.
 */
const WORDMARK_STROKES: StrokeSpec[] = [
  // Q — oval + signature diagonal tail
  {
    id: 'q-oval',
    d: 'M 60 24 A 34 40 0 1 1 59.99 24',
    delay: '0.15s',
    duration: '0.46s',
  },
  {
    id: 'q-tail',
    d: 'M 68 82 L 96 110',
    delay: '0.48s',
    duration: '0.20s',
  },
  // U
  {
    id: 'u-1',
    d: 'M 128 24 L 128 74 A 30 30 0 0 0 188 74 L 188 24',
    delay: '0.60s',
    duration: '0.40s',
  },
  // A — continuous apex stroke + crossbar
  {
    id: 'a-legs',
    d: 'M 216 104 L 251 24 L 286 104',
    delay: '0.90s',
    duration: '0.40s',
  },
  {
    id: 'a-bar',
    d: 'M 230 76 L 272 76',
    delay: '1.16s',
    duration: '0.18s',
  },
  // L
  {
    id: 'l-1',
    d: 'M 318 24 L 318 104 L 366 104',
    delay: '1.28s',
    duration: '0.30s',
  },
  // U
  {
    id: 'u-2',
    d: 'M 394 24 L 394 74 A 30 30 0 0 0 454 74 L 454 24',
    delay: '1.50s',
    duration: '0.40s',
  },
  // T — top bar + stem
  {
    id: 't-bar',
    d: 'M 480 24 L 540 24',
    delay: '1.80s',
    duration: '0.20s',
  },
  {
    id: 't-stem',
    d: 'M 510 24 L 510 104',
    delay: '1.92s',
    duration: '0.24s',
  },
  // I
  {
    id: 'i-1',
    d: 'M 572 24 L 572 104',
    delay: '2.08s',
    duration: '0.22s',
  },
  // O
  {
    id: 'o-1',
    d: 'M 638 24 A 34 40 0 1 1 637.99 24',
    delay: '2.22s',
    duration: '0.42s',
  },
  // N
  {
    id: 'n-1',
    d: 'M 706 104 L 706 24 L 766 104 L 766 24',
    delay: '2.50s',
    duration: '0.44s',
  },
];

// Timeline: strokes finish ~2.94s -> tagline reveals 3.05s..3.70s -> hold -> fade 3.90s..4.50s
const FADE_START_MS = 3900;
const COMPLETE_MS = 4500;

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ onComplete }) => {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const fadeDelay = prefersReducedMotion ? 1100 : FADE_START_MS;
    const doneDelay = prefersReducedMotion ? 1700 : COMPLETE_MS;

    const fadeTimer = window.setTimeout(() => {
      setExiting(true);
    }, fadeDelay);

    const completeTimer = window.setTimeout(() => {
      onComplete();
    }, doneDelay);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(completeTimer);
    };
  }, [onComplete]);

  return (
    <div
      className={`qualution-intro${exiting ? ' qualution-intro--exiting' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="QUALUTION — Where quantum possibilities begin."
    >
      <div className="qualution-intro__content">
        <svg
          className="qualution-intro__wordmark"
          viewBox="0 0 792 132"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id="qualution-indigo-violet"
              x1="26"
              y1="0"
              x2="766"
              y2="0"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#1E1B4B" />
              <stop offset="55%" stopColor="#312E81" />
              <stop offset="100%" stopColor="#5B21B6" />
            </linearGradient>
          </defs>
          {WORDMARK_STROKES.map((stroke) => (
            <path
              key={stroke.id}
              d={stroke.d}
              pathLength={1}
              className="qualution-intro__stroke"
              style={{
                animationDelay: stroke.delay,
                animationDuration: stroke.duration,
              }}
            />
          ))}
        </svg>
        <p className="qualution-intro__tagline">
          WHERE QUANTUM POSSIBILITIES BEGIN.
        </p>
      </div>
    </div>
  );
};
