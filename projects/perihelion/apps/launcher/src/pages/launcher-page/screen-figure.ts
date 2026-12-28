import { Function, Option } from 'effect';

import { ScreenProgress } from '#src/pages/launcher-page/screen-parts.ts';
import { openingPart, SHOW_SECONDS, showTime } from '#src/pages/launcher-page/show-time.ts';

/**
 * How far something is: as a part, from 0 to 1, and as it is written.
 */
export interface ScreenFigure {
  readonly part: number;
  readonly text: string;
}

/**
 * How far what goes on is, where that is known.
 */
export const figureOf = ScreenProgress.match({
  Download: ({ part, percent }) => {
    return Option.some<ScreenFigure>({
      part,
      text: percent,
    });
  },
  None: Function.constant(Option.none<ScreenFigure>()),
  Opening: ({ secondsLeft }) => {
    return Option.some<ScreenFigure>({
      part: openingPart(secondsLeft),
      text: showTime(Math.round(secondsLeft)),
    });
  },
  Show: ({ seconds }) => {
    return Option.some<ScreenFigure>({
      part: seconds / SHOW_SECONDS,
      text: showTime(seconds),
    });
  },
  Work: Function.constant(Option.none<ScreenFigure>()),
});
