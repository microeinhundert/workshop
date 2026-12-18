import { causeProblem, withFixLine } from '@microeinhundert/kit-foundation';
import { Array, Console, Effect, Function, Match, Option, Ref } from 'effect';

import { settingsSyncPolicies } from '#src/features/config/lib/policy-source.ts';
import { HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Decision } from '#src/features/hook/model/decision.ts';
import type { Policy } from '#src/features/hook/model/policy.ts';
import { hookDrift, type SettingsFile } from '#src/features/settings/model/hook-settings.ts';
import { permissionDrift } from '#src/features/settings/model/permission-settings.ts';
import { SettingsConfigBroken } from '#src/features/settings/model/settings-failures.ts';
import { DryRun, DryRunDrift, reportedDrift } from '#src/shared/lib/dry-run.ts';

/**
 * The call a Policy that runs at `settings sync` answers: a session start in the project's root, of no session.
 */
const syncCall = (root: string) => {
  return HookInputSchema.cases.SessionStart.make({
    agentId: Option.none(),
    agentType: Option.none(),
    cwd: root,
    sessionId: SessionIdSchema.make('settings-sync'),
    transcriptPath: '',
  });
};

/**
 * What a Decision reports: the text of a context, nothing for any other answer.
 */
const decisionReport = (decision: Decision): readonly string[] => {
  return Match.value(decision).pipe(
    Match.tag('Context', (context) => {
      return [context.text];
    }),
    Match.tag('Allow', 'Ask', 'BlockStop', 'Deny', Function.constant([])),
    Match.exhaustive,
  );
};

/**
 * What one Policy reports for the project at the given root: the context it gives, or why it failed, crashed or did not
 * finish within its timeout. No fail mode answers at a sync, which decides nothing: the sync names the problem and goes
 * on with the next Policy. An interruption is no Policy's problem, and stops the sync. A Policy that did not finish
 * leaves its target unchecked, so `settings check` fails on it as on drift (`reportedDrift`).
 */
const policyReport = (root: string) => {
  return Effect.fnUntraced(
    function* (policy: Policy) {
      const decision = yield* Effect.timeoutOption(policy.run(syncCall(root)), policy.timeout);

      if (Option.isNone(decision)) {
        return yield* reportedDrift([`The entry ${policy.id} did not finish within its timeout.`]);
      }

      return decisionReport(decision.value);
    },
    (report, policy) => {
      return report.pipe(
        Effect.catch((error) => {
          return reportedDrift([`The entry ${policy.id} failed: ${causeProblem(error)}`]);
        }),
        Effect.catchDefect((defect) => {
          return reportedDrift([`The entry ${policy.id} crashed: ${causeProblem(defect)}`]);
        }),
      );
    },
  );
};

/**
 * What the given Policies report, run one after the other as at a sync in the project at the given root (each line one
 * context, problem or failure), in their order.
 */
export const policyReports = Effect.fnUntraced(function* (policies: readonly Policy[], root: string) {
  const reports = yield* Effect.forEach(policies, policyReport(root), {
    concurrency: 1,
  });

  return Array.flatten(reports);
});

/**
 * What the Policies of the configuration that run at `settings sync` (the `rules` entries) report for the project at
 * the given root, each line one context: what they wrote and the problems they met. Under `dryRun`, as
 * `settings check` runs them, they write nothing and report what they would change.
 */
export const syncPolicyReports = Effect.fn('syncPolicyReports')(function* (configFile: string, root: string, dryRun: boolean) {
  const policies = yield* settingsSyncPolicies(configFile).pipe(
    Effect.mapError((failure) => {
      return SettingsConfigBroken.make({
        message: withFixLine(failure),
      });
    }),
  );

  return yield* policyReports(policies, root).pipe(Effect.provideService(DryRun, dryRun));
}, Effect.scoped);

/**
 * Where a settings file's Policies run: its configuration file, the project's root, and the kit's protection rules,
 * which only a project's settings file has.
 */
interface ReportedPlace {
  readonly configFile: string;
  readonly protection: Option.Option<unknown>;
  readonly root: string;
}

/**
 * What the Policies that run at `settings sync` report for a settings file's project, as {@link syncPolicyReports}
 * does; none for a plugin's hook file, which belongs to no project.
 */
export const placeReports = (place: ReportedPlace, dryRun: boolean) => {
  if (Option.isNone(place.protection)) {
    return Effect.succeed(Array.empty<string>());
  }

  return syncPolicyReports(place.configFile, place.root, dryRun);
};

/**
 * Each way a settings file differs from the synced one: its hook entries by event, then its permission rules and its
 * sandbox; none when they match.
 */
export const settingsDrift = (current: SettingsFile, synced: SettingsFile) => {
  return Array.appendAll(hookDrift(current, synced), permissionDrift(current, synced));
};

/**
 * Prints lines, one at a time, with the given console method.
 */
export const printLines = (lines: readonly string[], print: (line: string) => Effect.Effect<void>) => {
  return Effect.forEach(
    lines,
    (line) => {
      return print(line);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * Prints the notes of the keys a plugin's configuration sets that only a project's settings hold, one each.
 */
export const printProjectOnly = (notes: readonly string[]) => {
  return printLines(notes, (note) => {
    return Console.log(note);
  });
};

/**
 * Prints what the Policies that run at `settings sync` report for a settings file's project, one line each.
 */
export const printedReports = Effect.fnUntraced(function* (place: ReportedPlace) {
  const reports = yield* placeReports(place, false);

  return yield* printLines(reports, (report) => {
    return Console.log(report);
  });
});

/**
 * What drifted for a settings file's project, as `settings check` reports it: the settings the configuration needs
 * ({@link settingsDrift}), then what the Policies that run at `settings sync` report out of date under a dry run
 * (`DryRunDrift`). Any other line they report, such as a rules folder that does not exist, is no drift: it is printed
 * on standard error and leaves the check passing.
 */
export const checkedDrift = Effect.fnUntraced(function* (place: ReportedPlace, current: SettingsFile, synced: SettingsFile) {
  const outOfDate = yield* Ref.make<readonly string[]>([]);
  const warnings = yield* placeReports(place, true).pipe(Effect.provideService(DryRunDrift, outOfDate));

  yield* printLines(warnings, (warning) => {
    return Console.error(warning);
  });

  const reported = yield* Ref.get(outOfDate);

  return Array.appendAll(settingsDrift(current, synced), reported);
});
