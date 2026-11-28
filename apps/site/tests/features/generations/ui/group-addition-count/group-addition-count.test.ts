// @vitest-environment happy-dom
import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlScene, ssr } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { Effect, Schema } from 'effect';

import { ADDITION_COPY } from '#src/features/generations/model/group-addition.ts';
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
 * An owner that draws the count and shows what the count last reported.
 */
const Owner = Html.component({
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

/**
 * The count field.
 */
const FIELD = Locator.attr('id', 'addition-count');

/**
 * The step of one image fewer.
 */
const FEWER = Locator.attr('id', 'addition-fewer');

/**
 * The step of one image more.
 */
const MORE = Locator.attr('id', 'addition-more');

/**
 * What the count last reported to its owner.
 */
const REPORTED = Locator.tag('output');

/**
 * A scene of the count holding the given entry, unlocked unless said otherwise.
 */
const countScene = (entry: string, isLocked = false) => {
  return HtmlScene.make(Owner, {
    entry,
    isLocked,
  });
};

layer(TestHost.layer())('Group addition count', (it) => {
  it.effect('holds the entry between its steps, the fewer step off at the least count', () => {
    return Effect.gen(function* () {
      const scene = yield* countScene(`${ADDITION_COPY.min}`);

      scene.expect(FIELD).toHaveValue(`${ADDITION_COPY.min}`).expect(FEWER).toBeDisabled().expect(MORE).toBeDisabled(false);
    });
  });

  it.effect('turns the more step off at the most count', () => {
    return Effect.gen(function* () {
      const scene = yield* countScene(`${ADDITION_COPY.max}`);

      scene.expect(MORE).toBeDisabled().expect(FEWER).toBeDisabled(false);
    });
  });

  it.effect('reports a step and the entry as typed to its owner', () => {
    return Effect.gen(function* () {
      const scene = yield* countScene('3');

      scene.click(MORE).expect(REPORTED).toHaveText('stepped 1').click(FEWER).expect(REPORTED).toHaveText('stepped -1').type(FIELD, '7').expect(REPORTED).toHaveText('entered 7');
    });
  });

  it.effect('locks the field and both steps while the count is locked', () => {
    return Effect.gen(function* () {
      const scene = yield* countScene('3', true);

      scene.expect(FIELD).toBeDisabled().expect(FEWER).toBeDisabled().expect(MORE).toBeDisabled();
    });
  });

  it.effect('passes every accessibility check, unlocked and locked', () => {
    return Effect.gen(function* () {
      const unlocked = yield* ssr(Owner, {
        entry: '3',
        isLocked: false,
      });

      const locked = yield* ssr(Owner, {
        entry: '3',
        isLocked: true,
      });

      const violations = [...(yield* accessibilityViolations(unlocked.container)), ...(yield* accessibilityViolations(locked.container))];

      assert.deepStrictEqual(violations, []);
    });
  });
});
