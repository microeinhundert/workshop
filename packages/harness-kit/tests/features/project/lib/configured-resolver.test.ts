import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertNone } from '@effect/vitest/utils';
import { Effect, Option, Result } from 'effect';

import { projectResolverFor } from '#src/features/project/lib/configured-resolver.ts';
import { DEFAULT_PROJECT_SETTINGS, type ProjectIdentity } from '#src/features/project/model/project-settings.ts';
import { catalogSettings, failureOf, repository, resolved, unlisted, unlistedName } from '#tests/helpers/project-repositories.ts';

layer(NodeServices.layer)('ProjectResolver', (it) => {
  it.effect('resolves a listed project with its kind’s defaults and its group’s fields filled in', () => {
    return Effect.gen(function* () {
      const root = yield* repository(Option.some('https://example.com/team/api.git'));
      const resolver = yield* projectResolverFor(catalogSettings('origin-basename'));

      const project = yield* resolver.resolve(root);

      assert.deepStrictEqual(project, {
        deployBranches: ['release/*'],
        deprecated: false,
        docs: {
          space: Option.some('PLAT'),
        },
        errors: {
          project: Option.some('platform-api'),
        },
        gates: ['npm test', 'npm run lint'],
        group: 'platform',
        kind: 'app',
        name: 'api',
        notify: {
          channel: Option.some('#platform'),
        },
        reviewGate: true,
        stack: Option.some('node'),
        tracker: {
          projects: ['PLAT', 'OPS'],
        },
      });
    });
  });

  it.effect('names a repository by its origin remote, not by its folder', () => {
    return Effect.gen(function* () {
      const root = yield* repository(Option.some('git@example.com:team/billing.git'));
      const resolver = yield* projectResolverFor(catalogSettings('origin-basename'));

      const project = yield* resolver.resolve(root);

      assert.strictEqual(project.name, 'billing');
    });
  });

  it.effect('the kind default answers, and an entry’s stack beats the files', () => {
    return Effect.gen(function* () {
      const root = yield* repository(Option.none(), {
        Gemfile: '',
        'package.json': '{}',
      });

      const api = yield* projectResolverFor(
        catalogSettings({
          explicit: 'api',
        }),
      );

      const billing = yield* projectResolverFor(
        catalogSettings({
          explicit: 'billing',
        }),
      );

      const apiProject = yield* api.resolve(root);
      const billingProject = yield* billing.resolve(root);

      assert.deepStrictEqual([apiProject.stack, billingProject.stack, billingProject.gates], [Option.some('node'), Option.some('ruby'), ['bundle exec rspec']]);
    });
  });

  it.effect('a project of a stackless kind has no stack, and a deprecated project says so', () => {
    return Effect.gen(function* () {
      const root = yield* repository(Option.none(), {
        'package.json': '{}',
      });

      const resolver = yield* projectResolverFor(
        catalogSettings({
          explicit: 'scripts',
        }),
      );

      const project = yield* resolver.resolve(root);

      assertNone(project.stack);
      assert.deepStrictEqual([project.deprecated, project.gates], [true, []]);
    });
  });

  it.effect('an unlisted repository fails with NotListed, carrying the stack detected at its root', () => {
    return Effect.gen(function* () {
      const root = yield* repository(Option.some('https://example.com/team/web.git'), {
        'pnpm-lock.yaml': '',
      });

      const failure = yield* failureOf(catalogSettings('origin-basename'), root);

      assert.deepStrictEqual(
        Option.map(unlisted(failure), (found) => {
          return [found.repository, found.detectedStack];
        }),
        Option.some(['web', Option.some('node')]),
      );
    });
  });

  it.effect('a listed repository gives its group, an unlisted one none, and an escaping name matches no project', () => {
    return Effect.gen(function* () {
      const root = yield* repository(Option.none());

      const listed = yield* resolved(
        catalogSettings({
          explicit: 'api',
        }),
        root,
      );

      const unlistedFailure = yield* failureOf(
        catalogSettings({
          explicit: 'mobile',
        }),
        root,
      );

      const escaping = yield* failureOf(
        catalogSettings({
          explicit: '../api',
        }),
        root,
      );

      assert.deepStrictEqual(
        [
          Result.getOrUndefined(
            Result.map(listed, (project) => {
              return project.group;
            }),
          ),
          unlistedFailure._tag,
          escaping._tag,
        ],
        ['platform', 'NotListed', 'NotListed'],
      );
    });
  });

  it.effect('without a project source every repository is unlisted', () => {
    return Effect.gen(function* () {
      const root = yield* repository(Option.some('https://example.com/team/api.git'));

      const failure = yield* failureOf(DEFAULT_PROJECT_SETTINGS, root);

      assert.deepStrictEqual(
        Option.map(unlisted(failure), (found) => {
          return [found.repository, found.detectedStack];
        }),
        Option.some(['api', Option.none()]),
      );
    });
  });

  it.effect('names a repository by its folder, by its remote URL, or by an explicit name, and by its folder without an origin', () => {
    return Effect.gen(function* () {
      const withOrigin = yield* repository(Option.some('https://example.com/team/api.git'));
      const withoutOrigin = yield* repository(Option.none());

      const names = yield* Effect.forEach(
        [
          {
            identity: 'dirname',
            root: withOrigin,
          },
          {
            identity: 'remote-url',
            root: withOrigin,
          },
          {
            identity: {
              explicit: 'web',
            },
            root: withOrigin,
          },
          {
            identity: 'origin-basename',
            root: withoutOrigin,
          },
          {
            identity: 'remote-url',
            root: withoutOrigin,
          },
        ] satisfies readonly {
          readonly identity: ProjectIdentity;
          readonly root: string;
        }[],
        ({ identity, root }) => {
          return Effect.map(
            failureOf(
              {
                ...DEFAULT_PROJECT_SETTINGS,
                identity,
              },
              root,
            ),
            unlistedName,
          );
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(names, ['checkout', 'https://example.com/team/api.git', 'web', 'checkout', 'checkout']);
    });
  });
});
