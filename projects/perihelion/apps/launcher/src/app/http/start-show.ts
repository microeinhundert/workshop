import { formOf } from '@microeinhundert/effect-router';
import type { ArtistName } from '@microeinhundert/perihelion-remote-control';
import { Effect, Option, Predicate, Record } from 'effect';

import { Announcements } from '#src/features/announcement/model/announcements.ts';
import { openingOver } from '#src/features/playback/lib/opening-over.ts';
import { StageControl } from '#src/features/playback/model/stage-control.ts';
import { commandOutcome, ShowForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';

/**
 * Reads whom the Opening announces, and whether it plays.
 */
const readForm = formOf(ShowForm);

/**
 * Starts the Show with the Opening before it, which announces the artist where one is known.
 */
const openShow = Effect.fnUntraced(function* (artist: Option.Option<ArtistName>, sayAs: Option.Option<string>) {
  const announcements = yield* Announcements;
  const stageControl = yield* StageControl;

  const announced = Option.map(artist, (name) => {
    return {
      name,
      sayAs,
    };
  });

  yield* announcements.announce(announced, {
    begin: (announcement) => {
      return stageControl.startShow({
        ...Record.getSomes({
          artist,
        }),
        announcement,
        hasOpening: true,
      });
    },
    isRefused: Predicate.isTagged('StageCommandRefused'),
    over: openingOver(stageControl),
  });
});

/**
 * Starts the Show on its first beat.
 */
const startBare = Effect.gen(function* () {
  const { beginUnannounced } = yield* Announcements;
  const { startShow } = yield* StageControl;

  yield* beginUnannounced(
    startShow({
      hasOpening: false,
    }),
  );
});

/**
 * Starts the Show from its beginning.
 */
export const action = routes.handler((args) => {
  return commandOutcome(
    Effect.gen(function* () {
      const { artist, hasOpening, sayAs } = yield* readForm(args);

      if (hasOpening) {
        return yield* openShow(Option.fromUndefinedOr(artist), Option.fromUndefinedOr(sayAs));
      }

      return yield* startBare;
    }),
  );
});
