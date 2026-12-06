import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, ConfigProvider, Context, Effect, Option, Path, Record, type Schema } from 'effect';

import { configuredPolicies } from '#src/features/config/lib/policy-source.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { HookPolicies } from '#src/features/hook/model/hook-policies.ts';
import { providePolicy } from '#src/features/hook/model/policy.ts';
import type { SessionVariables } from '#tests/helpers/protected-project.ts';

/**
 * The configurations of a project that extends a central one, each with the files that sit beside it.
 */
export interface ExtendingConfigs {
  readonly central: {
    readonly files?: FileTree;
    readonly policies: readonly Schema.Json[];
  };
  readonly local: {
    readonly files?: FileTree;
    readonly policies: readonly Schema.Json[];
  };
}

/**
 * A repository whose configuration extends a central one in a folder of its own, and the home folder of the user who
 * runs the session.
 */
export interface ExtendingProject {
  /**
   * The folder of the central configuration.
   */
  readonly central: string;
  readonly home: string;
  /**
   * The repository, a git working copy.
   */
  readonly root: string;
}

/**
 * The files of a tree under a folder of the temporary root.
 */
const under = (folder: string, files: FileTree | undefined) => {
  return Record.mapKeys(files ?? {}, (name) => {
    return `${folder}/${name}`;
  });
};

/**
 * A repository at `repository/` whose `harness.config.json` extends `central/harness.config.json` (both given their
 * Policies and the files beside them), and a home folder of its own.
 */
export const extendingProject = Effect.fnUntraced(function* (configs: ExtendingConfigs) {
  const path = yield* Path.Path;

  const base = yield* temporaryDirectory({
    'central/harness.config.json': {
      policies: configs.central.policies,
    },
    ...under('central', configs.central.files),
    'repository/.git/HEAD': 'ref: refs/heads/main\n',
    'repository/harness.config.json': {
      extend: '../central/harness.config.json',
      policies: configs.local.policies,
    },
    ...under('repository', configs.local.files),
  });

  const project: ExtendingProject = {
    central: path.join(base, 'central'),
    home: yield* temporaryDirectory(),
    root: path.join(base, 'repository'),
  };

  return project;
});

/**
 * The Policies of the project's local configuration (and the central one it extends), loaded and run as a hook in the
 * project loads and runs them: with `CLAUDE_PROJECT_DIR` and `HOME` set for the project and the given variables.
 */
export const extendingPolicies = Effect.fnUntraced(function* (project: ExtendingProject, variables: SessionVariables = {}) {
  const environment = ConfigProvider.fromUnknown({
    CLAUDE_PROJECT_DIR: project.root,
    HOME: project.home,
    TMPDIR: project.home,
    ...variables,
  });

  const list = yield* configuredPolicies(BUILT_IN_CONSTRUCTORS, Option.some(`${project.root}/harness.config.json`)).pipe(Effect.provideService(ConfigProvider.ConfigProvider, environment));

  return HookPolicies.of({
    policies: Array.map(list.policies, (policy) => {
      return providePolicy(policy, Context.make(ConfigProvider.ConfigProvider, environment));
    }),
  });
});
