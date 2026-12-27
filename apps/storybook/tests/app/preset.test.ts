import { assert, describe, it } from '@effect/vitest';
import { Array, Function, pipe, String } from 'effect';
import { Channel } from 'storybook/internal/channels';
import { REQUEST_WHATS_NEW_DATA, SAVE_STORY_REQUEST } from 'storybook/internal/core-events';

import { experimental_serverChannel, managerEntries } from '#src/app/preset.ts';

describe('The shell as an addon', () => {
  it('adds its module after those of the other addons', () => {
    const names = Array.map(managerEntries(['/other/manager.js']), (entry) => {
      return pipe(entry, String.split('/'), Array.takeRight(2), Array.join('/'));
    });

    assert.deepStrictEqual(names, ['other/manager.js', 'ui/manager.ts']);
  });

  it('leaves the question for news without an answer, and every other one with its own', () => {
    const channel = new Channel({});

    channel.on(REQUEST_WHATS_NEW_DATA, Function.constVoid);
    channel.on(SAVE_STORY_REQUEST, Function.constVoid);
    experimental_serverChannel(channel);

    assert.deepStrictEqual([channel.listenerCount(REQUEST_WHATS_NEW_DATA), channel.listenerCount(SAVE_STORY_REQUEST)], [0, 1]);
  });
});
