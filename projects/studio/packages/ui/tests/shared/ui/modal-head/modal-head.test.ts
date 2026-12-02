// @vitest-environment happy-dom

import { HtmlLocator } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { dialogScene } from '@microeinhundert/test-kit/features/views/lib/dialog-scene.ts';
import { Effect } from 'effect';

import { ModalHead } from '#src/shared/ui/modal-head/modal-head.ts';

import styles from '#src/shared/ui/modal-head/modal-head.module.css';

/**
 * The row of the head: its title and its close button.
 */
const HEAD = Locator.attr('class', styles.head);

describe('Modal head', () => {
  it.effect('draws the title and the named close button in one row', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene((h, dialog) => {
        return ModalHead(h, {
          parts: dialog,
          props: {
            closeLabel: 'Close settings',
            title: 'Settings',
          },
        });
      });

      scene
        .expect(
          Locator.inside(
            HEAD,
            HtmlLocator.role('heading', {
              name: 'Settings',
            }),
          ),
        )
        .toExist()
        .expect(
          Locator.inside(
            HEAD,
            HtmlLocator.role('button', {
              name: 'Close settings',
            }),
          ),
        )
        .toExist();
    });
  });
});
