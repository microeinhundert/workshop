import type { ReactElement } from 'react';

import { SHOW_SECONDS, showTime } from '#src/pages/launcher-page/show-time.ts';

/**
 * Props of {@link ShowTimeline}: whether the Show plays, the moment the line shows, and what follows the person's hand
 * on it.
 */
interface ShowTimelineProps {
  readonly isPlaying: boolean;
  readonly onHold: (seconds: number) => void;
  readonly onRelease: () => void;
  readonly seconds: number;
}

/**
 * The 90 seconds of the Show on the line, whose knob moves the Show to where it is let go.
 */
export const ShowTimeline = ({ isPlaying, onHold, onRelease, seconds }: ShowTimelineProps): ReactElement => {
  return (
    <input
      aria-label="Moment of the Show"
      aria-valuetext={`${showTime(seconds)} of ${showTime(SHOW_SECONDS)}`}
      className="timeline"
      data-part={seconds / SHOW_SECONDS}
      data-playing={isPlaying}
      max={SHOW_SECONDS}
      min={0}
      onBlur={onRelease}
      onChange={({ currentTarget }) => {
        onHold(currentTarget.valueAsNumber);
      }}
      onKeyUp={onRelease}
      onPointerUp={onRelease}
      step="any"
      type="range"
      value={seconds}
    />
  );
};
