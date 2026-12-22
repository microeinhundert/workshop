import { Console, Effect, Schema } from 'effect';

import { readProfile } from '#src/features/profile/lib/read-profile.ts';
import { BenchReport, requireBenchReport } from '#src/features/profile/model/bench-report.ts';
import { requireSettingsApplied } from '#src/features/profile/model/bench-settings.ts';
import type { BenchRequest } from '#src/features/profile/model/bench-variant.ts';
import { afterFirstRound, gpuReport } from '#src/features/profile/model/gpu-report.ts';

/**
 * Encodes a report as its JSON text, indented by two spaces.
 */
const encodeReport = Schema.encodeEffect(
  Schema.fromJsonString(BenchReport, {
    space: 2,
  }),
);

/**
 * Reads what a bench's run left in its profile, given its log, but for the round it warmed up in. Fails with
 * `BenchSettingUnset` where the log does not say that the run set every variable of the variants, with
 * `ProfileUnreadable` where the profile is not whole, and with `BenchIncomplete` where it does not hold every round of
 * every variant.
 */
export const readBench = Effect.fn('readBench')(function* (file: string, request: BenchRequest, log: string) {
  yield* Effect.fromResult(requireSettingsApplied(request.variants, log));

  const profile = yield* readProfile(file);

  return yield* Effect.fromResult(requireBenchReport(file, gpuReport(afterFirstRound(profile)), request));
});

/**
 * Prints a bench's report as JSON.
 */
export const printBench = Effect.fn('printBench')(function* (report: BenchReport) {
  const text = yield* encodeReport(report);

  yield* Console.log(text);
});
