// @vitest-environment happy-dom

import { Component } from '@effect/ui';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { COMPOSITION_COPY } from '#src/features/results/model/group-composition.ts';
import { GroupCompositionNoDeps, RefetchMemberInfo } from '#src/features/results/ui/group-composition/group-composition.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { group } from '#tests/helpers/group-states.ts';
import { finishedGroup, finishedResult } from '#tests/helpers/page-views.ts';

/**
 * The group whose composition the scenes show.
 */
const ADDRESS = generationRef('draft', 'group');

/**
 * The ready member the composition reads its details from.
 */
const MEMBER = generationRef('draft', 'member');

/**
 * What the composition reports under its prompt.
 */
const NOTICE = Locator.attr('id', 'group-composition-notice');

/**
 * The retry of a failed load.
 */
const RETRY = HtmlLocator.role('button', {
  name: COMPOSITION_COPY.retry,
});

/**
 * A scene of the composition of the given group, shown as no stand-in.
 */
const compositionScene = (shown: typeof GroupStateSchema.Type) => {
  return HtmlScene.make(GroupCompositionNoDeps, {
    group: shown,
    isPlaceholder: false,
  });
};

describe('Group composition', () => {
  it.effect('awaits its references and layout while no image of the group is ready', () => {
    return Effect.gen(function* () {
      const scene = yield* compositionScene(group());

      scene.expect(NOTICE).toHaveText(COMPOSITION_COPY.awaiting).expect(RETRY).toBeAbsent();
    });
  });

  it.effect('reports nothing once the details of its member loaded', () => {
    return Effect.gen(function* () {
      const scene = yield* compositionScene(finishedGroup(ADDRESS));

      scene.loaded('info', finishedResult(MEMBER)).expect(NOTICE).toHaveText('').expect(RETRY).toBeAbsent();
    });
  });

  it.effect('loads the details of its member again once the user retries a failed load', () => {
    return Effect.gen(function* () {
      const scene = yield* compositionScene(finishedGroup(ADDRESS));

      scene
        .loadFailed(
          'info',
          OperationError.make({
            message: 'Studio could not load the details',
          }),
        )
        .click(RETRY)
        .expectExact(RefetchMemberInfo.make(MEMBER))
        .resolve(RefetchMemberInfo, Component.noop);
    });
  });
});
