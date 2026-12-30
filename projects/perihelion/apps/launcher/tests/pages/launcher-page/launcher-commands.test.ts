import { assert, describe, it } from '@effect/vitest';

import type { ScreenCommand } from '#src/pages/launcher-page/screen-parts.ts';
import { type Asked, askedBy } from '#tests/helpers/asked-by.ts';

describe('doCommand', () => {
  it.each<{
    readonly asked: Asked;
    readonly command: ScreenCommand;
  }>([
    {
      asked: true,
      command: 'agree',
    },
    {
      asked: false,
      command: 'decline',
    },
    {
      asked: 'closed',
      command: 'close',
    },
    {
      asked: 'begun',
      command: 'begin',
    },
    {
      asked: {
        fields: {
          isPlaying: 'false',
          seconds: '0',
        },
        path: '/show/transport',
      },
      command: 'rewind',
    },
    {
      asked: {
        fields: {},
        path: '/show/skip-opening',
      },
      command: 'skip',
    },
    {
      asked: 'turned',
      command: 'pause',
    },
    {
      asked: 'turned',
      command: 'play',
    },
    {
      asked: {
        fields: {
          areSoftened: 'false',
        },
        path: '/show/flash-warning',
      },
      command: 'flash',
    },
    {
      asked: {
        fields: {
          areSoftened: 'true',
        },
        path: '/show/flash-warning',
      },
      command: 'soften',
    },
    {
      asked: {
        fields: {},
        path: '/launcher/restart',
      },
      command: 'restart',
    },
    {
      asked: {
        fields: {},
        path: '/launcher/move',
      },
      command: 'move',
    },
    {
      asked: {
        fields: {},
        path: '/install/retry',
      },
      command: 'retry',
    },
    {
      asked: {
        fields: {},
        path: '/stage/start',
      },
      command: 'start',
    },
    {
      asked: {
        fields: {},
        path: '/stage/stop',
      },
      command: 'stop',
    },
  ])('asks for one thing alone where $command is pressed', ({ asked, command }) => {
    assert.deepStrictEqual(askedBy(command), [asked]);
  });
});
