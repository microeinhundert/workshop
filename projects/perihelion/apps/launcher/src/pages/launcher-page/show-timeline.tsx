import type { ReactElement } from 'react';

import { SHOW_SECONDS, showTime } from '#src/pages/launcher-page/show-time.ts';

/**
 * Props of {@link ShowTimeline}: the moment it shows, and what follows the person's hand on it.
 */
interface ShowTimelineProps {
  readonly onHold: (seconds: number) => void;
  readonly onRelease: () => void;
  readonly seconds: number;
}

/**
 * The 90 seconds of the Show, which are the name itself: its light reaches as far as the Show has come, and what is
 * still to come waits in the shade. The edge of the light is the slider's knob, so the light is what a hand moves.
 */
export const ShowTimeline = ({ onHold, onRelease, seconds }: ShowTimelineProps): ReactElement => {
  const part = seconds / SHOW_SECONDS;

  return (
    <div className="timeline">
      <div className="timeline-shade" data-part={part} />
      <input
        aria-label="Moment of the Show"
        aria-valuetext={`${showTime(seconds)} of ${showTime(SHOW_SECONDS)}`}
        data-part={part}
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
    </div>
  );
};
