import { Duration, Number, Option, pipe, String } from 'effect';

/**
 * How far a sweep has come with a session's folder it took: `swept` while the folder is set aside and neither removed
 * nor put back, `removing` once its removal is settled, from when on nothing in it is kept.
 */
type SweepStep = 'removing' | 'swept';

/**
 * What a sweep names a folder it takes by: the session whose state the folder holds,
 * the step, the moment (epoch milliseconds) and a token that no other sweep has.
 */
export interface SetAside {
  readonly now: number;
  readonly session: string;
  readonly step: SweepStep;
  readonly token: string;
}

/**
 * What the name of a folder a sweep took says.
 */
export interface SetAsideName {
  /**
   * Whether the folder's removal is settled.
   */
  readonly isRemoving: boolean;
  /**
   * The name of the session's own folder.
   */
  readonly session: string;
  /**
   * When the sweep gave the folder this name, in epoch milliseconds; none in a name that tells no time.
   */
  readonly time: Option.Option<number>;
}

/**
 * How long a folder a sweep took is left to that sweep, from the time its name tells. A sweep waits two seconds at most
 * (`sweepWithinDeadline`) and a removal under way ends with its hook's process, so a minute is a wide margin for both.
 */
const ASIDE_LEASE = Duration.minutes(1);

/**
 * The name of a folder a sweep took ({@link setAsideName}). A session's folder is a state name (`stateName`), which
 * holds no `.`, so no session's folder is ever taken for one of these.
 */
const SET_ASIDE_NAME = /^(?<session>[^.]+)\.(?<step>removing|swept)-(?:(?<time>[0-9]+)-)?/u;

/**
 * The name a sweep gives a session's folder at a step.
 */
export const setAsideName = ({ now, session, step, token }: SetAside) => {
  return `${session}.${step}-${now}-${token}`;
};

/**
 * What a folder's name says of the sweep that took it; none for any other folder, a session's own included.
 */
export const readSetAsideName = (name: string): Option.Option<SetAsideName> => {
  return pipe(
    name,
    String.match(SET_ASIDE_NAME),
    Option.map(({ groups = {} }) => {
      return {
        isRemoving: groups.step === 'removing',
        session: groups.session ?? name,
        time: Option.flatMap(Option.fromUndefinedOr(groups.time), Number.parse),
      };
    }),
  );
};

/**
 * Whether another sweep took a folder so short a time ago that it may still be at work on it
 * ({@link ASIDE_LEASE}). Node's removal takes entries that another process moved away for removed,
 * so a sweep that took over a folder being removed would leave both counting its session. A time
 * further ahead than that is of a clock set back since, and holds no other sweep off.
 */
export const isTaken = ({ time }: SetAsideName, now: number) => {
  return Option.exists(time, (takenAt) => {
    return Math.abs(now - takenAt) < Duration.toMillis(ASIDE_LEASE);
  });
};
