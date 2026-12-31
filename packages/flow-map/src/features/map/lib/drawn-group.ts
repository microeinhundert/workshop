import { Array, Match, Option, String } from 'effect';

import { drawnDetail, drawnText } from '#src/features/map/lib/drawn-text.ts';
import type { Frame } from '#src/features/map/lib/frame.ts';
import type { MapGroup, MapProgress, MapStep, StepProgress } from '#src/features/map/model/flow-map-description.ts';
import type { Look } from '#src/features/map/model/look.ts';
import { stepInWords } from '#src/features/map/model/map-words.ts';
import { type Piece, piled, withRoom } from '#src/features/map/model/piece.ts';
import { clipped, surface } from '#src/features/map/model/shapes.ts';

/**
 * The colour of a step in the bar.
 */
const stepColor = ({ color }: Look, progress: StepProgress) => {
  return Match.value(progress).pipe(
    Match.when('active', () => {
      return color('color-working');
    }),
    Match.when('done', () => {
      return color('color-ink');
    }),
    Match.when('open', () => {
      return color('color-track');
    }),
    Match.exhaustive,
  );
};

/**
 * One piece for each step, the whole with round ends.
 */
const bar = ({ look, width }: Frame, steps: readonly MapStep[]): Piece => {
  const gap = look.size('space-piece');
  const height = look.size('meter-height');
  const step = (width - gap * (steps.length - 1)) / steps.length;

  const pieces: Piece = {
    draw: (left, top) => {
      const drawn = Array.map(steps, ({ progress }, index) => {
        return surface({
          color: stepColor(look, progress),
          height,
          left: left + index * (step + gap),
          radius: 0,
          top,
          width: step,
        });
      });

      return Array.join(drawn, '');
    },
    height,
    width,
  };

  return clipped(pieces, height / 2);
};

/**
 * How far a group is, in words and as a bar.
 */
const progressBar = (frame: Frame, { steps, summary }: MapProgress): Piece => {
  const { color, size } = frame.look;

  const count = drawnText(frame, summary, {
    color: color('color-ink'),
    step: 'detail',
    weight: 500,
  });

  return withRoom(piled([count, bar(frame, steps)], size('space-word')), {
    above: size('space-word'),
    below: size('space-word'),
  });
};

/**
 * The steps, each with its state in words, which the component shows at a press.
 */
const stepList = (frame: Frame, { steps }: MapProgress): readonly Piece[] => {
  const { color, size } = frame.look;

  return Array.map(steps, (step) => {
    return withRoom(drawnDetail(frame, stepInWords(step), color('color-ink')), {
      above: size('space-line'),
    });
  });
};

/**
 * Covers the lines that run past a summary, a bit further than its words reach. The place of the summary stays.
 */
const onSummaryGround = ({ look, width }: Frame, summary: Piece): Piece => {
  const reach = look.size('space-line');

  return {
    ...summary,
    draw: (left, top) => {
      const ground = surface({
        color: look.color('color-ground-tinted'),
        height: summary.height + 2 * reach,
        left: left - reach,
        radius: 0,
        top: top - reach,
        width: width + 2 * reach,
      });

      return String.concat(ground, summary.draw(left, top));
    },
  };
};

/**
 * What a group is for and how far it is.
 */
export const drawnGroup = (frame: Frame, { progress, text, title }: MapGroup): Piece => {
  const { color } = frame.look;

  const name = drawnText(frame, title, {
    color: color('color-ink'),
    spacing: 'spacing-title',
    step: 'title',
    weight: 700,
  });

  const under = Array.getSomes([
    Option.map(progress, (shown) => {
      return progressBar(frame, shown);
    }),
    Option.map(text, (words) => {
      return drawnDetail(frame, words, color('color-ink-quiet'));
    }),
  ]);

  const steps = Array.flatMap(Option.toArray(progress), (shown) => {
    return Array.filter(stepList(frame, shown), () => {
      return frame.isOpen;
    });
  });

  return onSummaryGround(frame, piled([name, ...under, ...steps]));
};
