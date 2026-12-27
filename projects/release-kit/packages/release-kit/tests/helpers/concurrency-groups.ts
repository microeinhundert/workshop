import { Deferred, Effect, Function, Option, Record, Ref, Semaphore, Tuple } from 'effect';

/**
 * A concurrency group of the world: the turn one job has at a time, and what cancels the job waiting for it, where the
 * group keeps only one.
 */
interface WorldGroup {
  readonly turn: Semaphore.Semaphore;
  readonly waiting: Ref.Ref<Option.Option<Deferred.Deferred<void>>>;
}

/**
 * The concurrency groups a world's jobs ran in so far, by name.
 */
export type ConcurrencyGroups = Ref.Ref<{ readonly [Name in string]: WorldGroup }>;

/**
 * No group, as in a world no job ran in.
 */
export const noGroups: Effect.Effect<ConcurrencyGroups> = Ref.make({});

/**
 * The concurrency group a job names: by which name, and whether every job waits for its turn there (`queue: max`) or
 * GitHub keeps only the last one that came waiting and cancels the one before it (`single`, its default).
 */
export interface JobGroup {
  readonly name: string;
  readonly queue: 'max' | 'single';
}

/**
 * Runs a job once it is its turn in a group that keeps one job waiting: the job that waited before it is cancelled,
 * and so is this one where another comes before its turn.
 */
const replacingWaiting = Effect.fnUntraced(function* <Value, Failure, Requirements>({ turn, waiting }: WorldGroup, job: Effect.Effect<Value, Failure, Requirements>) {
  const replaced = yield* Deferred.make<void>();
  const before = yield* Ref.getAndSet(waiting, Option.some(replaced));

  yield* Option.match(before, {
    onNone: Function.constant(Effect.void),
    onSome: (earlier) => {
      return Deferred.succeed(earlier, undefined);
    },
  });

  const started = Effect.andThen(Ref.set(waiting, Option.none()), job);

  return yield* Effect.raceFirst(turn.withPermits(1)(started), Effect.andThen(Deferred.await(replaced), Effect.interrupt));
});

/**
 * Runs a job inside one of the world's concurrency groups: one job of a group at a time, in the order they came, as
 * GitHub Actions runs the jobs sharing a `concurrency.group`. A group is made the first time a job names it.
 */
export const inGroup = (groups: ConcurrencyGroups, { name, queue }: JobGroup) => {
  return Effect.fnUntraced(function* <Value, Failure, Requirements>(job: Effect.Effect<Value, Failure, Requirements>) {
    const fresh: WorldGroup = {
      turn: yield* Semaphore.make(1),
      waiting: yield* Ref.make(Option.none<Deferred.Deferred<void>>()),
    };

    const group = yield* Ref.modify(groups, (known) => {
      const made = Option.getOrElse(Record.get(known, name), Function.constant(fresh));

      return Tuple.make(made, Record.set(known, name, made));
    });

    if (queue !== 'max') {
      return yield* replacingWaiting(group, job);
    }

    return yield* group.turn.withPermits(1)(job);
  });
};
