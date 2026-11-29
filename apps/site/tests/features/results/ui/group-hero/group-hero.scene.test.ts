// @vitest-environment happy-dom

import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { HeroHost, heroOf, LOADED_GROUP } from '#tests/helpers/group-hero-host.ts';

/**
 * The press the host last heard.
 */
const PRESSED = Locator.attr('id', 'pressed');

describe('Group hero scene', () => {
  it.effect('reports the presses of "Delete group" and "Refresh status"', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(HeroHost, heroOf(LOADED_GROUP));

      scene
        .click(
          HtmlLocator.role('button', {
            name: 'Delete group',
          }),
        )
        .expect(PRESSED)
        .toHaveText('Pressed delete')
        .click(
          HtmlLocator.role('button', {
            name: 'Refresh status',
          }),
        )
        .expect(PRESSED)
        .toHaveText('Pressed refresh');
    });
  });
});
