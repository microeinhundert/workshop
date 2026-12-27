import { assert, layer } from '@effect/vitest';
import { BROWSER_CASE_TIMEOUT } from '@microeinhundert/test-kit/browsers';
import { Effect } from 'effect';
import type { Page } from 'playwright';

import { fixtureStorybookLayer } from '#tests/helpers/fixture-storybook.ts';
import { opened, previewOf } from '#tests/helpers/shown-storybook.ts';

/**
 * Puts a story into the page, in a frame with the attribute given or none, behind a field that has the focus.
 */
const embed = (page: Page, attribute: string) => {
  return Effect.promise(() => {
    return page.setContent(`<input autofocus><iframe ${attribute} name="storybook-preview-iframe" src="iframe.html?id=plain-note--main&viewMode=story"></iframe>`);
  });
};

/**
 * What has the focus of the page once the story in its frame is drawn and a script of it has focused its note.
 */
const focusedAfterStory = Effect.fn('focusedAfterStory')(function* (page: Page) {
  const story = yield* previewOf(page);

  yield* Effect.promise(() => {
    return story.getByText('Plain').evaluate((note) => {
      note.setAttribute('tabindex', '-1');
      note.focus();
    });
  });

  return yield* Effect.promise(() => {
    return page.evaluate(() => {
      return document.activeElement?.tagName;
    });
  });
});

// The live clock, so that the limits of the server and of the page waits run out.
layer(fixtureStorybookLayer, {
  excludeTestServices: true,
  timeout: BROWSER_CASE_TIMEOUT,
})('A story in a frame of another page', (it) => {
  it.effect.each([
    {
      attribute: 'inert',
      focused: 'INPUT',
      held: 'leaves the focus to a page that holds its frame inert',
    },
    {
      attribute: '',
      focused: 'IFRAME',
      held: 'takes the focus where its frame is not inert',
    },
  ])(
    '$held',
    ({ attribute, focused }) => {
      return Effect.gen(function* () {
        const { page } = yield* opened('index.json');

        yield* embed(page, attribute);

        const found = yield* focusedAfterStory(page);

        assert.strictEqual(found, focused);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );
});
