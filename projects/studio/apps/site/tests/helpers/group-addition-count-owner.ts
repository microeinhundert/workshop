import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Schema } from 'effect';

import { GroupAdditionCount } from '#src/features/generations/ui/group-addition-count/group-addition-count.ts';
import { AdditionValidation } from '#src/features/generations/ui/group-addition/group-addition-state.ts';

/**
 * What the owner of the count hears: the entry as typed, leaving the field and a step.
 */
const OwnerMessage = UiSchema.TaggedEnum({
  EnteredCount: {
    entry: Schema.String,
  },
  LeftCount: {},
  SteppedCount: {
    step: Schema.Literals([-1, 1]),
  },
});

/**
 * What the owner draws the count with: the entry, whether it was left and whether the count is locked.
 */
const OwnerProps = Schema.Struct({
  entry: Schema.String,
  isLeft: Schema.Boolean,
  isLocked: Schema.Boolean,
});

/**
 * The validation state of the count the owner draws: the entry, recorded as left when its props say so.
 */
const shown = (props: typeof OwnerProps.Type) => {
  const form = AdditionValidation.init({
    count: props.entry,
  });

  if (props.isLeft) {
    return AdditionValidation.blur(form, 'count');
  }

  return form;
};

/**
 * An owner that draws the group addition count from its props and keeps in its Model only what the count last
 * reported.
 */
export const Owner = Html.component({
  message: OwnerMessage,
  model: Schema.Struct({
    reported: Schema.String,
  }),
  name: 'Owner',
  props: OwnerProps,
}).make({
  init: () => {
    return {
      reported: '',
    };
  },
  update: {
    EnteredCount: ($, { entry }) => {
      return $.evolve({
        reported: `entered ${entry}`,
      });
    },
    LeftCount: ($) => {
      return $.evolve({
        reported: 'left',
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
        onLeave: OwnerMessage.LeftCount(),
        onStep: (step) => {
          return OwnerMessage.SteppedCount({
            step,
          });
        },
        props: {
          field: AdditionValidation.validate(shown(h.props)).fields.count,
          isLocked: h.props.isLocked,
        },
      }),
      h.output.children(model.reported),
    );
  },
});
