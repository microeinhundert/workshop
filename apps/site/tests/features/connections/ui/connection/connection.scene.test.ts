// @vitest-environment happy-dom
import { HtmlScene } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { layer } from '@effect/vitest';
import { Effect } from 'effect';

import { ClearKeyForm } from '#src/features/connections/ui/connection-key-form/connection-key-form.ts';
import { ConnectionPageNoDeps } from '#src/features/connections/ui/connection/connection.ts';
import { KEY_FORM } from '#tests/helpers/connection-harness.ts';

layer(TestHost.layer())('Connection page scene', (it) => {
  it.effect('clears the key form once for each submitted key', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(ConnectionPageNoDeps, {});

      scene
        .loaded('status', {
          connected: false,
        })
        .expectMount(
          ClearKeyForm({
            submittedKeys: 0,
          }),
        )
        .submit(KEY_FORM)
        .expectMount(
          ClearKeyForm({
            submittedKeys: 1,
          }),
        );
    });
  });
});
