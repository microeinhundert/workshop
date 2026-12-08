import { Effect, Function, Option, Record, Ref, Struct } from 'effect';

import { Changesets } from '#src/shared/api/changesets.ts';
import { Git, type GitPort } from '#src/shared/api/git.ts';
import { GitHub, type GitHubPort } from '#src/shared/api/github.ts';
import { Npm, type NpmPort } from '#src/shared/api/npm.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { fakeChangesets } from '#tests/helpers/fake-changesets.ts';
import { fakeGit } from '#tests/helpers/fake-git.ts';
import { fakeGitHub } from '#tests/helpers/fake-github.ts';
import { worldNpm } from '#tests/helpers/fake-npm.ts';
import type { FakeWorld, RunnerReport, World } from '#tests/helpers/fake-world.ts';
import { reportingRunner } from '#tests/helpers/recorded-runner.ts';

/**
 * A run's report before it reported anything.
 */
const EMPTY_REPORT: RunnerReport = {
  annotations: [],
  notices: [],
  outputs: {},
  summary: '',
  warnings: [],
};

/**
 * The world with one run's report changed.
 */
const reported = (run: string, change: (current: RunnerReport) => RunnerReport) => {
  return (state: World) => {
    const current = Option.getOrElse(Record.get(state.reports, run), Function.constant(EMPTY_REPORT));

    return Struct.assign(state, {
      reports: Record.set(state.reports, run, change(current)),
    });
  };
};

/**
 * The runner of one run over the world: its notices, annotations, outputs and summary go to the world's report of that run.
 * Reports are not writes: a run is never cut off by one.
 */
export const fakeRunner = (world: FakeWorld, run: string) => {
  return reportingRunner((change) => {
    return Ref.update(world.state, reported(run, change));
  });
};

/**
 * Operations of the fakes a case replaces, such as a probe that reads stale.
 */
export interface PortOverrides {
  readonly git?: Partial<GitPort>;
  readonly github?: Partial<GitHubPort>;
  readonly npm?: Partial<NpmPort>;
}

/**
 * A fake's operations with the case's replacements.
 */
const withOverrides = <Port extends object>(port: Port, replaced: Partial<Port> | undefined) => {
  // SAFETY: with `exactOptionalPropertyTypes` a key of `replaced` is either absent or an operation of `Port`'s type, so
  // the merge has every operation of `Port` with its type.
  return Struct.assign(port, replaced ?? {}) as Port;
};

/**
 * Runs an effect with the world's GitHub, npm and git (with the case's overrides), for a case that provides its own
 * runner and Changesets: a command run in-process, or the check over a checkout's own `.changeset/`.
 */
export const withWorldPlatforms = (world: FakeWorld, overrides: PortOverrides = {}) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return Effect.flatMap(worldNpm(world), (npm) => {
      return effect.pipe(
        Effect.provideService(GitHub, GitHub.of(withOverrides(fakeGitHub(world), overrides.github))),
        Effect.provideService(Npm, Npm.of(withOverrides(npm, overrides.npm))),
        Effect.provideService(Git, Git.of(withOverrides(fakeGit(world), overrides.git))),
      );
    });
  };
};

/**
 * Runs an effect as one run against the world: every platform service is the world's fake (with the case's overrides),
 * and the runner reports to the world under the run's name.
 */
export const inWorld = (world: FakeWorld, run: string, overrides: PortOverrides = {}) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return effect.pipe(Effect.provideService(Changesets, Changesets.of(fakeChangesets(world))), Effect.provideService(Runner, fakeRunner(world, run)), withWorldPlatforms(world, overrides));
  };
};
