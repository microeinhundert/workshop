import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { missingStory, shownStories, tellsOfDrawnStory } from '#src/shared/model/embedded-story.ts';
import { storyId } from '#tests/helpers/story-id.ts';

describe('the stories of a page', () => {
  it('are read from its HTML, each once', () => {
    const html = '<figure class="a" data-story="parts-button--main"></figure><p>data-story</p><figure data-story="parts-link--main"></figure><figure data-story="parts-button--main"></figure>';

    assert.deepStrictEqual(shownStories(html), [storyId('parts-button--main'), storyId('parts-link--main')]);
    assert.deepStrictEqual(shownStories('<p>No story</p>'), []);
  });

  it('name, for one that is missing, the others of its part', () => {
    const known = Array.map(['parts-button--main', 'parts-button--off', 'parts-button-row--main'], storyId);

    assert.strictEqual(missingStory('docs/index.html', storyId('parts-button--on'), known), 'docs/index.html shows the story parts-button--on, which no workspace has; the stories of that part are parts-button--main, parts-button--off');
    assert.strictEqual(missingStory('docs/index.html', storyId('parts-label--main'), known), 'docs/index.html shows the story parts-label--main, which no workspace has, and none has another of that part');
  });

  it('are drawn once the Storybook says so, and by no other message', () => {
    assert.isTrue(tellsOfDrawnStory('{"key":"storybook-channel","event":{"type":"storyRendered","args":["parts-button--main"]}}'));
    assert.isFalse(tellsOfDrawnStory('{"key":"storybook-channel","event":{"type":"storyMissing","args":["parts-button--main"]}}'));
    assert.isFalse(tellsOfDrawnStory('{"key":"another-channel","event":{"type":"storyRendered"}}'));
  });
});
