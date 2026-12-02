// @vitest-environment happy-dom

import { Component } from '@effect/ui';
import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Effect } from 'effect';

import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { GroupCompositionNoDeps, RefetchMemberInfo } from '#src/features/results/ui/group-composition/group-composition.ts';
import { STAND_IN_GROUP } from '#src/pages/groups/group-page/group-page-stand-in.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { CITING_RESULT } from '#tests/helpers/citing-result.ts';
import { finishedGroup } from '#tests/helpers/page-views.ts';

/**
 * The composition, its member's details answered with a result that cites its references and places the outfit.
 */
const CitingComposition = GroupCompositionNoDeps.pipe(
  Component.provide([
    RefetchMemberInfo.layer,
    ResultInfo.toLayer(
      Effect.succeed(() => {
        return Effect.succeed(CITING_RESULT);
      }),
    ),
  ]),
);

/**
 * The composition of a finished group, or of the page's stand-in while it loads.
 */
const renderedComposition = (isPlaceholder: boolean) => {
  return ssr(CitingComposition, {
    group: isPlaceholder ? STAND_IN_GROUP.value : finishedGroup(generationRef('draft', 'group')),
    isPlaceholder,
  });
};

layer(TestHost.layer(), {
  buildPerTest: true,
})('Group composition', (it) => {
  it.effect('loads no details for the stand-in of a loading group', () => {
    return Effect.gen(function* () {
      const page = yield* renderedComposition(true);

      assert.lengthOf(page.root.fetches(), 0);
    });
  });

  it.effect('passes every accessibility check, loading and loaded with its references and layout', () => {
    return Effect.gen(function* () {
      const pages = yield* Effect.forEach([true, false], renderedComposition, {
        concurrency: 1,
      });

      const violations = yield* Effect.forEach(
        pages,
        ({ container }) => {
          return accessibilityViolations(container);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        {
          notice: pages[1]?.container.querySelector('#group-composition-notice')?.textContent,
          violations: violations.flat(),
        },
        {
          notice: '',
          violations: [],
        },
      );
    });
  });
});
