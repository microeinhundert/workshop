// @vitest-environment happy-dom

import { HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { COUNT_RANGE_MESSAGE } from '#src/features/drafts/model/group-request-count.ts';
import { ADDITION_COPY } from '#src/features/generations/model/group-addition.ts';
import { Owner } from '#tests/helpers/group-addition-count-owner.ts';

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
 * The error of the count.
 */
const ERROR = Locator.attr('role', 'alert');

/**
 * What the count last reported to its owner.
 */
const REPORTED = Locator.tag('output');

/**
 * A scene of the count holding the given entry, unlocked unless said otherwise.
 */
const countScene = (entry: string, isLocked = false, isLeft = false) => {
  return HtmlScene.make(Owner, {
    entry,
    isLeft,
    isLocked,
  });
};

describe('Group addition count', () => {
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

  it.effect('waits to show the error of a refused count until the field is left', () => {
    return Effect.gen(function* () {
      const scene = yield* countScene('0');

      scene.expect(ERROR).toBeAbsent().blur(FIELD).expect(REPORTED).toHaveText('left');
    });
  });

  it.effect('shows the error of a refused count once it was left, marking the field invalid', () => {
    return Effect.gen(function* () {
      const scene = yield* countScene('0', false, true);

      scene.expect(ERROR).toHaveText(COUNT_RANGE_MESSAGE).expect(FIELD).toHaveAttribute('aria-invalid', 'true');
    });
  });

  it.effect('locks the field and both steps while the count is locked', () => {
    return Effect.gen(function* () {
      const scene = yield* countScene('3', true);

      scene.expect(FIELD).toBeDisabled().expect(FEWER).toBeDisabled().expect(MORE).toBeDisabled();
    });
  });
});
