// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Effect, Layer } from 'effect';

import { GroupAddition } from '#src/features/generations/ui/group-addition/group-addition.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * The test host, with the Studio RPC client the addition submits through.
 */
const additionLayer = studioClientLayer.pipe(Layer.provideMerge(TestHost.layer()));

/*
 * The open dialog is checked in the dialog's own tests, from its server markup: happy-dom cannot open a modal dialog,
 * so the addition cannot be hydrated with it open.
 */

/**
 * The addition of the group at the given address, rendered on the server and hydrated.
 */
const renderedAddition = ssr(GroupAddition, {
  group: generationRef('draft', 'group'),
});

layer(additionLayer)('Group addition', (it) => {
  it.effect('draws "Add images" with its dialog closed, and passes every accessibility check', () => {
    return Effect.gen(function* () {
      const page = yield* renderedAddition;
      const action = page.container.querySelector('button')?.getAttribute('aria-label');
      const dialog = page.container.querySelector('dialog');

      const violations = yield* accessibilityViolations(page.container);

      assert.deepStrictEqual([action, dialog, violations], ['Add images', null, []]);
    });
  });
});
