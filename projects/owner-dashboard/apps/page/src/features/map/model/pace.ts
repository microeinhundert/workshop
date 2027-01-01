import { DateTime, Duration, Function, Option } from 'effect';

import type { Session } from '#src/features/map/model/session.ts';
import { durationWords } from '#src/shared/model/duration-words.ts';

/**
 * How many times the usual time a session may take before it needs a look.
 */
const SLOW_FACTOR = 2;

/**
 * Nobody is told of less, as a session that has just started.
 */
const SHORTEST_WORK = Duration.minutes(1);

/**
 * How long the session has worked so far.
 */
const workedFor = ({ startedAt }: Session, now: DateTime.Zoned) => {
  return Option.map(startedAt, (start) => {
    return Duration.max(DateTime.distance(start, now), SHORTEST_WORK);
  });
};

/**
 * How long the session has worked, against the usual time where that is known.
 */
export const paceWords = (session: Session, now: DateTime.Zoned): Option.Option<string> => {
  return Option.map(workedFor(session, now), (worked) => {
    const usual = Option.match(session.usual, {
      onNone: Function.constant(''),
      onSome: (minutes) => {
        return `, usual is ${durationWords(Duration.minutes(minutes))}`;
      },
    });

    return `${durationWords(worked)} on it${usual}.`;
  });
};

/**
 * Why a session at work needs a look, where it does: it is stuck, or takes much longer than usual.
 */
export const paceWarning = (session: Session, now: DateTime.Zoned): Option.Option<string> => {
  const { health, healthNote, usual } = session;

  if (Option.contains(health, 'stuck')) {
    return Option.orElseSome(healthNote, Function.constant('It is stuck'));
  }

  const isSlow = Option.zipWith(workedFor(session, now), usual, (worked, minutes) => {
    return Duration.isGreaterThan(worked, Duration.minutes(SLOW_FACTOR * minutes));
  });

  if (!Option.contains(isSlow, true)) {
    return Option.none();
  }

  return Option.some('Takes much longer than usual');
};
