import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { BUSY, IDLE } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { ByteSize, Number, Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { RepeatProgress } from '#src/features/results/model/repeat-display.ts';
import { ResultRepeat } from '#src/features/results/ui/result-repeat/result-repeat.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * The detail page of the finished repeat.
 */
export const REPEAT_PAGE = '/results/draft/repeat';

/**
 * A repeat that is ready.
 */
export const READY: RepeatProgress = AsyncResult.success({
  draftId: DraftIdSchema.make('draft'),
  polling: {
    continuePolling: false,
  },
  requestId: RequestIdSchema.make('repeat'),
  resolution: '2k',
  result: {
    available: true,
    downloadUrl: '/download/draft/repeat',
    mime: 'image/png',
    size: ByteSize.toNumberUnsafe(ByteSize.mebibytes(2)),
    viewUrl: REPEAT_PAGE,
  },
  status: 'Ready',
});

/**
 * Whether a repeat is submitting, and whether one is ready.
 */
export const RepeatHostProps = Schema.Struct({
  isReady: Schema.Boolean,
  isSubmitting: Schema.Boolean,
});

/**
 * The message the control sends when it is pressed.
 */
export const RepeatHostMessage = UiSchema.TaggedEnum({
  ClickedRepeat: {},
});

/**
 * A component that draws the repeat control and counts its presses.
 */
export const RepeatHost = Html.component({
  message: RepeatHostMessage,
  model: Schema.Struct({
    presses: Schema.Finite,
  }),
  name: 'RepeatHost',
  props: RepeatHostProps,
}).make({
  init: () => {
    return {
      presses: 0,
    };
  },
  update: {
    ClickedRepeat: ($) => {
      return $.evolve({
        presses: Number.increment,
      });
    },
  },
  view: (h, model) => {
    return h.main.children(
      h.p.children(`Pressed ${model.presses} times`),
      ResultRepeat(h, {
        onRepeat: RepeatHostMessage.ClickedRepeat(),
        props: {
          progress: h.props.isReady ? Option.some(READY) : Option.none(),
          submission: h.props.isSubmitting ? BUSY : IDLE,
        },
      }),
    );
  },
});
