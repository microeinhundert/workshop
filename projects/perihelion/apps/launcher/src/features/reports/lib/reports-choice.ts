import { Cause, Context, Effect, FileSystem, Function, Option, Path, Predicate, Semaphore, SubscriptionRef } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { type KeptChoice, keptChoice } from '#src/features/reports/api/kept-choice.ts';
import { ReportService } from '#src/features/reports/model/report-service.ts';
import { ChoiceNotKept } from '#src/features/reports/model/reports-failures.ts';
import { ConsentIdSchema, REPORTS_STANDING, type ReportsStanding } from '#src/features/reports/model/reports-standing.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * What the choice is kept with, and what a yes gets its id from.
 */
export type ChoiceServices = FileSystem.FileSystem | LauncherFolder | Path.Path | SecureRandom.SecureRandom;

/**
 * What the Launcher goes by, now and from now on.
 */
type StandingRef = SubscriptionRef.SubscriptionRef<ReportsStanding>;

/**
 * An id no other yes has.
 */
const newConsentId = SecureRandom.SecureRandom.use(({ uuidV4 }) => {
  return Effect.map(uuidV4(), (id) => {
    return ConsentIdSchema.make(id);
  });
});

/**
 * Gives an id to a yes that was kept without one. Where it cannot be written down, the yes gets another one when the
 * Launcher is next opened, and a report the Stage still has is thrown away then instead of sent.
 */
const identified = Effect.gen(function* () {
  const consentId = yield* newConsentId;

  yield* keptChoice
    .write({
      areSent: true,
      consentId,
    })
    .pipe(
      Effect.catch(({ _tag }) => {
        return Effect.logWarning('reports_consent_unkept').pipe(Effect.annotateLogs('reason', _tag));
      }),
      // A disk with an error of its own is a defect to what writes the file, and no reason not to open.
      Effect.catchDefect((defect) => {
        return Effect.logWarning('reports_consent_unkept').pipe(Effect.annotateLogs('cause', Cause.pretty(Cause.die(defect))));
      }),
    );

  return REPORTS_STANDING.Agreed({
    consentId,
  });
});

/**
 * What the Launcher goes by after the choice that was kept.
 */
const standingAfter = ({ areSent, consentId }: KeptChoice): Effect.Effect<ReportsStanding, never, ChoiceServices> => {
  if (!areSent) {
    return Effect.succeed(REPORTS_STANDING.Declined());
  }

  if (Predicate.isUndefined(consentId)) {
    return identified;
  }

  return Effect.succeed(
    REPORTS_STANDING.Agreed({
      consentId,
    }),
  );
};

/**
 * What the Launcher goes by as it opens.
 */
export const keptStanding = Effect.gen(function* () {
  const kept = yield* keptChoice.read;

  if (Option.isNone(kept)) {
    return REPORTS_STANDING.Unasked();
  }

  return yield* standingAfter(kept.value);
});

/**
 * Carries out a yes, which sends nothing before it is kept, since nobody would know of it at the next start. A yes
 * after a yes is the same one still.
 */
const agree = Effect.fnUntraced(function* (standing: StandingRef) {
  const { turnOn } = yield* ReportService;
  const current = yield* SubscriptionRef.get(standing);
  const consentId = REPORTS_STANDING.$is('Agreed')(current) ? current.consentId : yield* newConsentId;

  yield* keptChoice.write({
    areSent: true,
    consentId,
  });
  yield* turnOn;
  yield* SubscriptionRef.set(
    standing,
    REPORTS_STANDING.Agreed({
      consentId,
    }),
  );
});

/**
 * What holds from a no on, before it is kept. One that was not kept before does not count as kept while it is tried
 * again.
 */
const declinedFrom = (current: ReportsStanding): ReportsStanding => {
  if (REPORTS_STANDING.$is('DeclinedUnkept')(current)) {
    return current;
  }

  return REPORTS_STANDING.Declined();
};

/**
 * Carries out a no, which holds before it is kept. Where it cannot be kept, a yes from before is at least forgotten,
 * and where that cannot be done either, the standing says so until a no is kept after all.
 */
const decline = Effect.fnUntraced(function* (standing: StandingRef) {
  const { turnOff } = yield* ReportService;

  yield* SubscriptionRef.update(standing, declinedFrom);
  yield* turnOff;
  yield* keptChoice
    .write({
      areSent: false,
    })
    .pipe(
      Effect.catch(Function.constant(keptChoice.forget)),
      // A defect too, such as an error of the disk's own: a yes from before may then still be there.
      Effect.tapCause(() => {
        return SubscriptionRef.set(standing, REPORTS_STANDING.DeclinedUnkept());
      }),
    );
  yield* SubscriptionRef.set(standing, REPORTS_STANDING.Declined());
});

/**
 * Makes what carries out one choice after the other, each to its end.
 */
export const chooseFor = Effect.fnUntraced(function* (standing: StandingRef) {
  const services = yield* Effect.map(Effect.context<ChoiceServices | ReportService>(), Context.pick(FileSystem.FileSystem, LauncherFolder, Path.Path, ReportService, SecureRandom.SecureRandom));
  const turns = yield* Semaphore.make(1);

  return (areSent: boolean) => {
    const carriedOut = areSent ? agree(standing) : decline(standing);

    return carriedOut.pipe(
      Effect.mapError((cause) => {
        return ChoiceNotKept.make({
          cause,
        });
      }),
      turns.withPermits(1),
      Effect.uninterruptible,
      Effect.provideContext(services),
    );
  };
});
