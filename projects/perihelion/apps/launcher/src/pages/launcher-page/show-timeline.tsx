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
 * The 90 seconds of the Show as a line, whose knob moves the Show to where it is let go.
 */
export const ShowTimeline = ({ onHold, onRelease, seconds }: ShowTimelineProps): ReactElement => {
  return (
    <>
      <input
        aria-label="Moment of the Show"
        aria-valuetext={`${showTime(seconds)} of ${showTime(SHOW_SECONDS)}`}
        className="timeline"
        data-part={seconds / SHOW_SECONDS}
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
      <p aria-hidden="true" className="line-words">
        <span>{showTime(seconds)}</span>
        <span>{showTime(SHOW_SECONDS)}</span>
      </p>
    </>
  );
};
