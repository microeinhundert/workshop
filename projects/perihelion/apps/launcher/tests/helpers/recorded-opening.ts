import { AnnouncementId } from '@microeinhundert/perihelion-remote-control';
import { Array, Effect, Function, Layer, Option, Ref, Stream, String } from 'effect';

import type { AnnouncedArtist } from '#src/features/announcement/model/announced-artist.ts';
import { Announcements } from '#src/features/announcement/model/announcements.ts';
import { OpeningNotKept } from '#src/features/opening/model/opening-failures.ts';
import { OpeningSetting } from '#src/features/opening/model/opening-setting.ts';

/**
 * What the recorded Opening is: where it writes down what it was told, and whether a choice can be kept.
 */
interface RecordedOpening {
  readonly calls: Ref.Ref<readonly string[]>;
  readonly isRefusing?: boolean;
}

/**
 * What the Stage asks for every recorded announcement by.
 */
export const RECORDED_ANNOUNCEMENT = AnnouncementId.make(String.repeat('5f', 32));

/**
 * Whom an announcement is for, in words.
 */
const announcedWords = (artist: Option.Option<AnnouncedArtist>): string => {
  return Option.match(artist, {
    onNone: Function.constant('announce nobody'),
    onSome: ({ name, sayAs }) => {
      return `announce ${name}, said as ${Option.getOrElse(sayAs, Function.constant('written'))}`;
    },
  });
};

/**
 * Announcements that only write down whom they were for, begin the Show, and write down whether that surely failed.
 */
const announcementsLayer = ({ calls }: RecordedOpening) => {
  return Layer.succeed(
    Announcements,
    Announcements.of({
      announce: Effect.fnUntraced(function* (artist, { begin, isRefused }) {
        yield* Ref.update(calls, Array.append(announcedWords(artist)));
        yield* begin(RECORDED_ANNOUNCEMENT).pipe(
          Effect.tapError((failure) => {
            return Ref.update(calls, Array.append(isRefused(failure) ? 'surely not begun' : 'may have begun'));
          }),
        );

        return RECORDED_ANNOUNCEMENT;
      }),
      beginUnannounced: (begin) => {
        return Effect.andThen(Ref.update(calls, Array.append('begin unannounced')), begin);
      },
      stageVariables: {},
      voice: Stream.succeed('ready'),
    }),
  );
};

/**
 * A setting that only writes down what was chosen, or cannot keep it.
 */
const settingLayer = ({ calls, isRefusing = false }: RecordedOpening) => {
  return Layer.succeed(
    OpeningSetting,
    OpeningSetting.of({
      changes: Stream.succeed(true),
      choose: (isPlayed) => {
        if (isRefusing) {
          return Effect.failSync(() => {
            return OpeningNotKept.make({
              cause: new Error('a disk is full'),
            });
          });
        }

        return Ref.update(calls, Array.append(`Opening played: ${isPlayed}`));
      },
    }),
  );
};

/**
 * What stands behind the Opening, which only writes down what it is told.
 */
export const recordedOpeningLayer = (opening: RecordedOpening) => {
  return Layer.merge(announcementsLayer(opening), settingLayer(opening));
};
