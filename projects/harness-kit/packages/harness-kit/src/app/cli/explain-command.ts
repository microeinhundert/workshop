// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Effect, Function } from 'effect';
import { Command } from 'effect/cli';

import { ConfigFlag } from '#src/app/cli/config-flag.ts';
import { explainedPolicies } from '#src/features/config/lib/policy-source.ts';
import { explainHook } from '#src/features/hook/lib/hook-explain.ts';
import { withoutStateWrites } from '#src/features/session/lib/state-dry-run.ts';
import { DryRun } from '#src/shared/lib/dry-run.ts';

/**
 * Explains the payload on standard input with the Policies of the configuration `--config` names, or the one at the
 * repository root, on a session state that writes nothing, with which every Policy, configured or the kit's own, is
 * built, and as a dry run (`DryRun`), under which a built-in Policy writes no file and starts only what it reads its
 * Decision from (git reads, `df`, the executable of an external Policy, the command of a `stop-command`, the linters of
 * `lint-on-stop`).
 */
const explainConfigured = Effect.gen(function* () {
  const configFlag = yield* ConfigFlag;
  const explained = yield* explainedPolicies(configFlag);

  return yield* explainHook(explained);
}).pipe(withoutStateWrites, Effect.provideService(DryRun, true), Effect.scoped);

/**
 * `explain`: what the hook would answer the payload on standard input, and why, without its side effects.
 */
export const explainCommand = Command.make('explain', {}, Function.constant(explainConfigured)).pipe(
  Command.withDescription('Print the Policies that run for the Claude Code payload on standard input, each Decision and its timing, and the merged answer, without writing session state'),
);
