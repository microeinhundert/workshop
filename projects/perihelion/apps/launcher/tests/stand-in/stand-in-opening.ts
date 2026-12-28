import { AnnouncementId, OPENING_LENGTH, type ShowStart } from '@microeinhundert/perihelion-remote-control';
import { Duration, Effect, Function, Layer, Number, Option, pipe, Stream, String, SubscriptionRef } from 'effect';

import { Announcements } from '#src/features/announcement/model/announcements.ts';
import type { VoiceState } from '#src/features/announcement/model/voice-state.ts';
import { OpeningNotKept } from '#src/features/opening/model/opening-failures.ts';
import { OpeningSetting } from '#src/features/opening/model/opening-setting.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';

/**
 * What the Stage would ask for the announcement by.
 */
const ANNOUNCEMENT = AnnouncementId.make(String.repeat('5f', 32));

/**
 * Announcements nobody makes or hears, in a voice that stays as it is.
 */
export const standInAnnouncementsLayer = (voice: VoiceState) => {
  return Layer.succeed(
    Announcements,
    Announcements.of({
      announce: (_artist, { begin }) => {
        return Effect.as(begin(ANNOUNCEMENT), ANNOUNCEMENT);
      },
      beginUnannounced: Function.identity,
      stageVariables: {},
      voice: Stream.succeed(voice),
    }),
  );
};

/**
 * A setting that holds what is chosen and cannot keep it, as where the disk is full.
 */
export const unkeptSettingLayer = (isOpeningPlayed: boolean) => {
  return Layer.effect(
    OpeningSetting,
    Effect.map(SubscriptionRef.make(isOpeningPlayed), (isPlayed) => {
      return OpeningSetting.of({
        changes: SubscriptionRef.changes(isPlayed),
        choose: Effect.fnUntraced(function* (isChosen) {
          yield* SubscriptionRef.set(isPlayed, isChosen);

          return yield* OpeningNotKept.make({});
        }),
      });
    }),
  );
};

/**
 * How much of an Opening still plays once it is skipped, as on the Stage.
 */
const SKIPPED_REST = Duration.millis(900);

/**
 * A Stage that plays the Show from its beginning, its warning answered, with the Opening before it or without.
 */
export const startedRun = ({ hasOpening }: ShowStart): StageRun => {
  return StageRun.cases.Running.make({
    isFlashWarningGiven: true,
    isPlaying: true,
    openingSecondsLeft: Option.liftPredicate(Duration.toSeconds(OPENING_LENGTH), Function.constant(hasOpening)),
    seconds: 0,
  });
};

/**
 * What a running Stage does once its warning is answered: it goes on as it was told before.
 */
export const answeredRun = (run: StageRun): Option.Option<StageRun> => {
  return pipe(
    Option.liftPredicate(run, StageRun.guards.Running),
    Option.map((running) => {
      return {
        ...running,
        isFlashWarningGiven: true,
      };
    }),
  );
};

/**
 * What a running Stage does once it is told to skip its Opening, none where it plays none.
 */
export const skippedRun = (run: StageRun): Option.Option<StageRun> => {
  if (!StageRun.guards.Running(run) || Option.isNone(run.openingSecondsLeft)) {
    return Option.none();
  }

  return Option.some(
    StageRun.cases.Running.make({
      ...run,
      openingSecondsLeft: Option.some(Number.min(run.openingSecondsLeft.value, Duration.toSeconds(SKIPPED_REST))),
    }),
  );
};

/**
 * What is left of an Opening after so many seconds of it, none once the Show has begun.
 */
export const openingAfter = (left: Option.Option<number>, seconds: number): Option.Option<number> => {
  return left.pipe(Option.map(Number.subtract(seconds)), Option.filter(Number.isGreaterThan(0)));
};
