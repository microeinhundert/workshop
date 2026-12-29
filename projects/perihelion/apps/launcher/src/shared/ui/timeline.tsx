import { type ReactElement, useRef } from 'react';

import { type TimelineProps, useTimeline } from '#src/shared/ui/use-timeline.ts';

import '#src/shared/ui/timeline.css';

/**
 * The line a hand moves over the name of a poster, whose light reaches as far as the
 * line stands. It is told of every moment on the way, and once when the hand lets go.
 */
export const Timeline = (props: TimelineProps): ReactElement => {
  const { end, label, now } = props;
  const inputRef = useRef<HTMLInputElement>(null);
  const railRef = useRef<HTMLDivElement>(null);

  const { inputProps, isFocusVisible, knobProps, lineProps } = useTimeline(props, {
    inputRef,
    railRef,
  });

  return (
    <div {...lineProps} className="timeline" data-part={now / end} style={undefined}>
      <div className="timeline-rail" ref={railRef}>
        <div {...knobProps} className="timeline-knob" data-focused={isFocusVisible} style={undefined}>
          <input
            {...inputProps}
            // The library names a knob after the group it is in. The
            // only knob needs no group, which would say the name twice.
            aria-label={label}
            aria-labelledby={undefined}
            className="timeline-input"
            ref={inputRef}
            step="any"
          />
        </div>
      </div>
    </div>
  );
};
