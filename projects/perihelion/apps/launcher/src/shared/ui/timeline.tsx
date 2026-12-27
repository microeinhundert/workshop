import type { ReactElement } from 'react';

import '#src/shared/ui/timeline.css';

/**
 * Props of {@link Timeline}: what it moves, the moment it shows and the last one there is, how that is read out, and
 * what follows the person's hand on it.
 */
interface TimelineProps {
  readonly end: number;
  readonly label: string;
  readonly now: number;
  readonly onHold: (moment: number) => void;
  readonly onRelease: () => void;
  readonly text: string;
}

/**
 * The line a hand moves over the name of a poster, whose light reaches as far as the line stands. It is told of every
 * moment on the way, and once when the hand lets go.
 */
export const Timeline = ({ end, label, now, onHold, onRelease, text }: TimelineProps): ReactElement => {
  return (
    <input
      aria-label={label}
      aria-valuetext={text}
      className="timeline"
      data-part={now / end}
      max={end}
      min={0}
      onBlur={onRelease}
      onChange={({ currentTarget }) => {
        onHold(currentTarget.valueAsNumber);
      }}
      onKeyUp={onRelease}
      onPointerUp={onRelease}
      step="any"
      type="range"
      value={now}
    />
  );
};
