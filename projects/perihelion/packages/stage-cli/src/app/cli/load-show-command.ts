// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { MOST_TRACKS, type ShowLoad, ShowTrack } from '@microeinhundert/perihelion-remote-control';
import { Array, Console, Effect } from 'effect';
import { Command, Flag } from 'effect/cli';

import { jsonFlag } from '#src/app/cli/json-flag.ts';
import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';

/**
 * Has the stage play the Show to several Tracks, one after the other.
 */
const loadShow = Effect.fn('loadShow')(function* ({ tracks, webSocket }: ConnectionFlags & ShowLoad) {
  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.loadShow({
      tracks,
    });
  });
  yield* Console.log(`asked for a Show to Tracks: ${Array.length(tracks)}. get-state says when it is taken`);
});

/**
 * `remote load-show`: has the stage play the Show to a list of Tracks.
 */
export const loadShowCommand = Command.make(
  'load-show',
  {
    tracks: jsonFlag('track', ShowTrack).pipe(
      Flag.between(1, MOST_TRACKS),
      Flag.withDescription(
        'A Track of the Show as JSON, such as {"track":"<id>","pauseSeconds":4}: its track by the ID of its sound, and where wanted its music and its score by theirs, and the pauseSeconds the Stage stays dark after it. Repeat it for each Track, in the order they play, up to 90 minutes with the pauses',
      ),
    ),
    webSocket: webSocketFlag,
  },
  loadShow,
).pipe(Command.withDescription('Have the Stage play the Show to several Tracks, one after the other. It is the whole list each time: where the Track that plays is in it, it plays on, and what comes after it is replaced'));
