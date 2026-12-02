import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Function, Option, Record, Schema } from 'effect';

import { makeProjectResolver } from '#src/features/project/lib/configured-resolver.ts';
import { PolicyRoot, type PolicyServices } from '#src/features/project/model/policy-root.ts';
import { NotListed, type ProjectUnresolved } from '#src/features/project/model/project-failures.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import { DEFAULT_PROJECT_SETTINGS, type ProjectIdentity, type ProjectSettings, ProjectSource } from '#src/features/project/model/project-settings.ts';

/**
 * A catalog with one group, an application kind with defaults, a stackless tool kind and three projects.
 */
export const CATALOG: Schema.Json = {
  groups: {
    platform: {
      docs: {
        space: 'PLAT',
      },
      errors: {
        project: 'platform-api',
      },
      notify: {
        channel: '#platform',
      },
      tracker: {
        projects: ['PLAT', 'OPS'],
      },
    },
  },
  kinds: {
    app: {
      deploy_branches: ['release/*'],
      gates: ['npm test', 'npm run lint'],
      stack: 'node',
    },
    tool: {
      stackless: true,
    },
  },
  projects: [
    {
      group: 'platform',
      kind: 'app',
      name: 'api',
      review_gate: true,
    },
    {
      gates: ['bundle exec rspec'],
      group: 'platform',
      kind: 'app',
      name: 'billing',
      stack: 'ruby',
    },
    {
      deprecated: true,
      group: 'platform',
      kind: 'tool',
      name: 'scripts',
    },
  ],
};

/**
 * Settings that look projects up in {@link CATALOG} with the given identity.
 */
export const catalogSettings = (identity: ProjectIdentity): ProjectSettings => {
  return {
    ...DEFAULT_PROJECT_SETTINGS,
    identity,
    source: Option.some(
      ProjectSource.Catalog({
        catalog: CATALOG,
        label: 'the test catalog',
      }),
    ),
  };
};

/**
 * Settings that look projects up in the given source by their explicit name.
 */
export const sourceSettings = (source: ProjectSource, name: string): ProjectSettings => {
  return {
    ...DEFAULT_PROJECT_SETTINGS,
    identity: {
      explicit: name,
    },
    source: Option.some(source),
  };
};

/**
 * A git repository in a folder named `checkout`, with the given `origin` URL (none when not given) and files, as git
 * reads it; its root.
 */
export const repository = Effect.fnUntraced(function* (origin: Option.Option<string>, files: FileTree = {}) {
  const remote = Option.match(origin, {
    onNone: Function.constant(''),
    onSome: (url) => {
      return `[remote "origin"]\n\turl = ${url}\n`;
    },
  });

  const parent = yield* temporaryDirectory({
    'checkout/.git/config': `[core]\n\trepositoryformatversion = 0\n${remote}`,
    'checkout/.git/HEAD': 'ref: refs/heads/main\n',
    'checkout/.git/objects/.keep': '',
    'checkout/.git/refs/heads/.keep': '',
    ...Record.mapKeys(files, (name) => {
      return `checkout/${name}`;
    }),
  });

  return `${parent}/checkout`;
});

/**
 * The project the given settings resolve the repository at the given root to, or its failure.
 */
export const resolved = Effect.fnUntraced(function* (settings: ProjectSettings, root: string) {
  const resolver = yield* makeProjectResolver(settings);

  return yield* Effect.result(resolver.resolve(root));
});

/**
 * The `_tag` of the failure the given settings resolve the repository at the given root with.
 */
export const failureOf = Effect.fnUntraced(function* (settings: ProjectSettings, root: string) {
  const resolver = yield* makeProjectResolver(settings);

  return yield* Effect.flip(resolver.resolve(root));
});

/**
 * Whether a failure is `NotListed`.
 */
const isNotListed = Schema.is(NotListed);

/**
 * The failure as `NotListed`, if it is one.
 */
export const unlisted = (failure: NotListed | ProjectUnresolved) => {
  return Option.liftPredicate(failure, isNotListed);
};

/**
 * The repository name a failure names when it is `NotListed`, else its tag.
 */
export const unlistedName = (failure: NotListed | ProjectUnresolved) => {
  return Option.match(unlisted(failure), {
    onNone: () => {
      return failure._tag;
    },
    onSome: (found) => {
      return found.repository;
    },
  });
};

/**
 * Runs part of a configured Policy as the kit does, working in the given folder, with a resolver of no catalog.
 */
export const placedAt = (root: string) => {
  return Effect.fnUntraced(function* <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, PolicyServices | Requirements>) {
    const resolver = yield* makeProjectResolver(DEFAULT_PROJECT_SETTINGS);

    return yield* effect.pipe(
      Effect.provideService(
        PolicyRoot,
        PolicyRoot.of({
          root,
        }),
      ),
      Effect.provideService(ProjectResolver, resolver),
    );
  });
};
