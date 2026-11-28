// @vitest-environment happy-dom
import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { layer } from '@effect/vitest';
import { Effect } from 'effect';

import { HeroHost, heroOf, LOADED_GROUP } from '#tests/helpers/group-hero-host.ts';

layer(TestHost.layer())('Group hero, pressed', (it) => {
  it.effect('reports the presses of "Delete group" and "Refresh status"', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(HeroHost, heroOf(LOADED_GROUP));

      yield* play.click(
        HtmlLocator.role('button', {
          name: 'Delete group',
        }),
      );
      yield* play.expect(Locator.attr('id', 'pressed')).toHaveText('Pressed delete');
      yield* play.click(
        HtmlLocator.role('button', {
          name: 'Refresh status',
        }),
      );
      yield* play.expect(Locator.attr('id', 'pressed')).toHaveText('Pressed refresh');
    });
  });
});
