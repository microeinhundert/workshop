import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Schema } from 'effect';

import { GroupAdditionCount } from '#src/features/generations/ui/group-addition-count/group-addition-count.ts';

/**
 * What the owner of the count hears: the entry as typed and a step.
 */
const OwnerMessage = UiSchema.TaggedEnum({
  EnteredCount: {
    entry: Schema.String,
  },
  SteppedCount: {
    step: Schema.Literals([-1, 1]),
  },
});

/**
 * What the owner draws the count with: the entry and whether the count is locked.
 */
const OwnerProps = Schema.Struct({
  entry: Schema.String,
  isLocked: Schema.Boolean,
});

/**
 * An owner that draws the group addition count and shows what the count last reported.
 */
export const Owner = Html.component({
  message: OwnerMessage,
  model: Schema.Struct({
    ...OwnerProps.fields,
    reported: Schema.String,
  }),
  name: 'Owner',
  props: OwnerProps,
}).make({
  init: ($) => {
    return {
      ...$.props,
      reported: '',
    };
  },
  update: {
    EnteredCount: ($, { entry }) => {
      return $.evolve({
        reported: `entered ${entry}`,
      });
    },
    SteppedCount: ($, { step }) => {
      return $.evolve({
        reported: `stepped ${step}`,
      });
    },
  },
  view: (h, model) => {
    return h.div.children(
      GroupAdditionCount(h, {
        onEnter: (entry) => {
          return OwnerMessage.EnteredCount({
            entry,
          });
        },
        onStep: (step) => {
          return OwnerMessage.SteppedCount({
            step,
          });
        },
        props: model,
      }),
      h.output.children(model.reported),
    );
  },
});
