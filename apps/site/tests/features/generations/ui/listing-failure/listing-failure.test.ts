// @vitest-environment happy-dom
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { renderedView } from '@studio/test-kit/rendered-view.ts';
import { Effect } from 'effect';

import { ListingFailure } from '#src/features/generations/ui/listing-failure/listing-failure.ts';

import styles from '#src/features/generations/ui/listing-content/listing-content.module.css';

layer(TestHost.layer())('Listing failure', (it) => {
  it.effect('announces the failure as an alert in the listing content', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.main.children(
          ListingFailure(h, {
            props: {
              message: 'The listing could not load.',
            },
          }),
        );
      });

      assert.strictEqual(view.querySelector(`.${styles.content} [role="alert"]`)?.textContent, 'The listing could not load.');
    });
  });
});
