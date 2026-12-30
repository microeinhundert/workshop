// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { ProgrammerChannel } from '@microeinhundert/perihelion-remote-control';
import { Array, Console, Effect, Function } from 'effect';
import { Command, Flag } from 'effect/cli';

import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';

/**
 * What `release` is given: the channels to release, every channel where none is named.
 */
interface ReleaseFlags extends ConnectionFlags {
  readonly channels: readonly ProgrammerChannel[];
}

/**
 * Releases the channels named, or every channel, so playback plays them again.
 */
const release = Effect.fn('release')(function* ({ channels, webSocket }: ReleaseFlags) {
  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.release(
      Array.match(channels, {
        onEmpty: Function.constant({}),
        onNonEmpty: (named) => {
          return {
            channels: named,
          };
        },
      }),
    );
  });
  yield* Console.log(Array.isReadonlyArrayNonEmpty(channels) ? `released ${Array.join(channels, ', ')}` : 'released every channel');
});

/**
 * `remote release`: releases the programmer's values on some or all channels.
 */
export const releaseCommand = Command.make(
  'release',
  {
    channels: wordFlag('channel', ProgrammerChannel.literals).pipe(Flag.atLeast(0), Flag.withDescription('A channel to release (show, fixtures, trusses, lasers, strobes, pixel-lines or screens); repeatable; every channel when none is named')),
    webSocket: webSocketFlag,
  },
  release,
).pipe(Command.withDescription('Release the programmer’s values, so playback plays those channels again from the transport’s moment'));
