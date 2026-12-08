import { Effect, Function, Option, Record, Ref, Result, String, Struct } from 'effect';

import { Changesets } from '#src/shared/api/changesets.ts';
import { Git, type GitPort } from '#src/shared/api/git.ts';
import { GitHub, type GitHubPort } from '#src/shared/api/github.ts';
import { Npm, type NpmPort } from '#src/shared/api/npm.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { fakeChangesets } from '#tests/helpers/fake-changesets.ts';
import { fakeGitHub } from '#tests/helpers/fake-github.ts';
import { worldNpm } from '#tests/helpers/fake-npm.ts';
import { type FakeWorld, leaves, readWorld, type RunnerReport, type World, type WorldBranch, writeWorld } from '#tests/helpers/fake-world.ts';

/**
 * Pushes the world's checkout as a branch made on top of its commit, replacing the branch's earlier push.
 */
const pushBranch = (name: string, message: string) => {
  return (state: World) => {
    const branch: WorldBranch = {
      changesets: state.changesets,
      message,
      parent: state.commit,
      workspaces: state.workspaces,
    };

    return Result.succeed(
      leaves(
        Struct.assign(state, {
          branches: Record.set(state.branches, name, branch),
        }),
      ),
    );
  };
};

/**
 * git over the world: the checkout is on the world's commit, and a pushed branch holds the checkout as it was pushed.
 */
export const fakeGit = (world: FakeWorld): GitPort => {
  return {
    head: readWorld(world, Struct.get('commit')),
    pushBranch: (name, message) => {
      return writeWorld(world, pushBranch(name, message));
    },
  };
};

/**
 * A run's report before it reported anything.
 */
const EMPTY_REPORT: RunnerReport = {
  notices: [],
  outputs: {},
  summary: '',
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
 * Changes the world's report of one run.
 */
const report = (world: FakeWorld, run: string, change: (current: RunnerReport) => RunnerReport) => {
  return Ref.update(world.state, reported(run, change));
};

/**
 * The runner of one run over the world: its notices, outputs and summary go to the world's report of that run. Reports
 * are not writes: a run is never cut off by one.
 */
export const fakeRunner = (world: FakeWorld, run: string) => {
  return Runner.of({
    notice: (message) => {
      return report(world, run, (current) => {
        return Struct.assign(current, {
          notices: [...current.notices, message],
        });
      });
    },
    output: (name, value) => {
      return report(world, run, (current) => {
        return Struct.assign(current, {
          outputs: Record.set(current.outputs, name, value),
        });
      });
    },
    summary: (markdown) => {
      return report(world, run, (current) => {
        return Struct.assign(current, {
          summary: String.concat(current.summary, markdown),
        });
      });
    },
  });
};

/**
 * Operations of the fakes a case replaces, such as a probe that reads stale.
 */
export interface PortOverrides {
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
 * Runs an effect as one run against the world: every platform service is the world's fake (with the case's overrides),
 * and the runner reports to the world under the run's name.
 */
export const inWorld = (world: FakeWorld, run: string, overrides: PortOverrides = {}) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return Effect.flatMap(worldNpm(world), (npm) => {
      return effect.pipe(
        Effect.provideService(GitHub, GitHub.of(withOverrides(fakeGitHub(world), overrides.github))),
        Effect.provideService(Npm, Npm.of(withOverrides(npm, overrides.npm))),
        Effect.provideService(Git, Git.of(fakeGit(world))),
        Effect.provideService(Changesets, Changesets.of(fakeChangesets(world))),
        Effect.provideService(Runner, fakeRunner(world, run)),
      );
    });
  };
};
