import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Option, pipe, String } from 'effect';

import { makeProjectResolver } from '#src/features/project/lib/configured-resolver.ts';
import { DEFAULT_PROJECT_SETTINGS, ProjectSource } from '#src/features/project/model/project-settings.ts';
import { fileScope } from '#src/features/project/model/stacks.ts';
import { fixtureExecutable } from '#tests/helpers/fixture-executables.ts';
import { CATALOG, failureOf, repository, sourceSettings } from '#tests/helpers/project-repositories.ts';
import { withEnvironment } from '#tests/helpers/session-state.ts';

layer(NodeServices.layer)('ProjectResolver sources', (it) => {
  it.effect('reads the catalog from a JSON file', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'projects.json': CATALOG,
      });

      const root = yield* repository(Option.none());

      const resolver = yield* makeProjectResolver(
        sourceSettings(
          ProjectSource.File({
            path: `${folder}/projects.json`,
          }),
          'billing',
        ),
      );

      const project = yield* resolver.resolve(root);

      assert.deepStrictEqual(project.stack, Option.some('ruby'));
    });
  });

  it.effect('a catalog file that does not parse is named, and so is a missing one', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'projects.json': '{ "groups": ',
      });

      const root = yield* repository(Option.none());

      const unparsed = yield* failureOf(
        sourceSettings(
          ProjectSource.File({
            path: `${folder}/projects.json`,
          }),
          'api',
        ),
        root,
      );

      const missing = yield* failureOf(
        sourceSettings(
          ProjectSource.File({
            path: `${folder}/missing.json`,
          }),
          'api',
        ),
        root,
      );

      assert.deepStrictEqual(
        [unparsed.message, missing._tag, pipe(missing.message, String.startsWith(`The project catalog ${folder}/missing.json cannot be read`))],
        [`The project catalog ${folder}/projects.json does not parse as JSON.`, 'ProjectSourceFailed', true],
      );
    });
  });

  it.effect('a catalog with problems fails every resolve with all of them', () => {
    return Effect.gen(function* () {
      const root = yield* repository(Option.none());

      const failure = yield* failureOf(
        sourceSettings(
          ProjectSource.Catalog({
            catalog: {
              groups: {},
              kinds: {},
              projects: [
                {
                  group: 'platform',
                  kind: 'app',
                  name: 'api',
                },
              ],
            },
            label: 'the test catalog',
          }),
          'api',
        ),
        root,
      );

      assert.strictEqual(failure.message, 'The project catalog the test catalog has problems:\nproject api: the group platform is not declared in groups\nproject api: the kind app is not declared in kinds');
    });
  });

  it.effect('a project source command resolves the name it is given', () => {
    return Effect.gen(function* () {
      const external = yield* fixtureExecutable(
        `name=$(cat | sed 's/.*"name":"\\([^"]*\\)".*/\\1/'); printf '{"protocol":1,"output":{"name":"%s","group":"platform","kind":"app","stack":"node","deprecated":false,"gates":["npm test"],"deploy_branches":[],"review_gate":false,"tracker":{"projects":["PLAT"]},"docs":{},"notify":{"channel":"#platform"},"errors":{"project":null}}}' "$name"`,
      );

      const root = yield* repository(Option.none());

      const resolver = yield* makeProjectResolver(
        sourceSettings(
          ProjectSource.Command({
            external,
          }),
          'api',
        ),
      );

      const project = yield* resolver.resolve(root);

      assert.deepStrictEqual([project.name, project.gates, project.docs.space, project.notify.channel], ['api', ['npm test'], Option.none(), Option.some('#platform')]);
    });
  });

  it.effect('a project source command that answers not_found makes the repository NotListed', () => {
    return Effect.gen(function* () {
      const external = yield* fixtureExecutable(`cat > /dev/null; printf '{"protocol":1,"error":{"kind":"not_found","message":"no such project"}}'; exit 1`);
      const root = yield* repository(Option.none());

      const failure = yield* failureOf(
        sourceSettings(
          ProjectSource.Command({
            external,
          }),
          'api',
        ),
        root,
      );

      assert.strictEqual(failure._tag, 'NotListed');
    });
  });

  it.effect('a project source command that fails is ProjectSourceFailed, not NotListed', () => {
    return Effect.gen(function* () {
      const external = yield* fixtureExecutable(`cat > /dev/null; echo 'the CMDB token is missing' >&2; exit 2`);
      const root = yield* repository(Option.none());

      const failure = yield* failureOf(
        sourceSettings(
          ProjectSource.Command({
            external,
          }),
          'api',
        ),
        root,
      );

      assert.strictEqual(failure._tag, 'ProjectSourceFailed');
      assert.include(failure.message, 'the CMDB token is missing');
    });
  });

  it.effect('roots a scope from CLAUDE_PROJECT_DIR before the payload cwd, and the repository root likewise', () => {
    return Effect.gen(function* () {
      const root = yield* repository(Option.none(), {
        'web/pnpm-lock.yaml': '',
        'web/src/index.ts': '',
      });

      const resolver = yield* makeProjectResolver(DEFAULT_PROJECT_SETTINGS);

      const environment = withEnvironment({
        CLAUDE_PROJECT_DIR: `${root}/web/src`,
      });

      const scope = yield* resolver.scopeRoot(Option.some('/elsewhere'), fileScope('pnpm-lock.yaml')).pipe(environment);
      const repositoryRoot = yield* resolver.repositoryRoot(Option.some('/elsewhere')).pipe(environment);

      assert.deepStrictEqual([scope, repositoryRoot], [Option.some(`${root}/web`), root]);
    });
  });
});
