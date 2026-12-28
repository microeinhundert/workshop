import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Option } from 'effect';

import { afterEdit, editedIn, formatConfig, formatOutcome, formatProject } from '#tests/helpers/format-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration that formats every file with the repository's Prettier.
 */
const PRETTIER_CONFIG = formatConfig([
  {
    preset: 'prettier',
  },
]);

/**
 * The repository's own Prettier.
 */
const PRETTIER = 'node_modules/.bin/prettier';

/**
 * A Node source file the cases edit.
 */
const SOURCE = {
  'src/app.ts': 'export {}\n',
};

layer(SESSION_STATE_LAYER)('format-on-edit for Node', (it) => {
  it.effect("Prettier runs from the repository's node_modules with exactly --write --ignore-unknown --log-level warn and the file", () => {
    return Effect.gen(function* () {
      const outcome = yield* afterEdit(
        PRETTIER_CONFIG,
        {
          files: SOURCE,
          inRepository: [PRETTIER],
        },
        'src/app.ts',
      );

      assert.deepStrictEqual(outcome.calls, [`prettier in ${outcome.root}: --write --ignore-unknown --log-level warn ${outcome.root}/src/app.ts`]);
      assert.deepStrictEqual(outcome.stderr, []);
    });
  });

  it.effect('a Write and a MultiEdit are formatted too, a NotebookEdit and a Bash call are not', () => {
    return Effect.gen(function* () {
      const project = yield* formatProject(PRETTIER_CONFIG, {
        files: SOURCE,
        inRepository: [PRETTIER],
      });

      yield* formatOutcome(project, editedIn(project.root, 'src/app.ts', 'Write'));
      yield* formatOutcome(project, editedIn(project.root, 'src/app.ts', 'NotebookEdit'));
      yield* formatOutcome(project, editedIn(project.root, 'src/app.ts', 'Bash'));

      const outcome = yield* formatOutcome(project, editedIn(project.root, 'src/app.ts', 'MultiEdit'));

      assert.lengthOf(outcome.calls, 2);
    });
  });

  it.effect('a repository without node_modules tells the agent that Prettier is missing and names the install command, and leaves the file', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const outcome = yield* afterEdit(
        PRETTIER_CONFIG,
        {
          files: SOURCE,
        },
        'src/app.ts',
      );

      const text = yield* fileSystem.readFileString(`${outcome.root}/src/app.ts`);

      assert.deepStrictEqual(outcome.verdict.context, Option.some('format-on-edit: node_modules/.bin/prettier is missing, so the edited file was not formatted; run `npm ci`; a fresh worktree has no node_modules.'));
      assert.strictEqual(text, 'export {}\n');
    });
  });

  it.effect('Prettier runs from pnpm’s hidden module folder, and a missing one names pnpm’s install command', () => {
    return Effect.gen(function* () {
      const installed = yield* afterEdit(
        PRETTIER_CONFIG,
        {
          files: {
            ...SOURCE,
            'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
          },
          inRepository: ['node_modules/.pnpm/node_modules/.bin/prettier'],
        },
        'src/app.ts',
      );

      const missing = yield* afterEdit(
        PRETTIER_CONFIG,
        {
          files: {
            ...SOURCE,
            'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
          },
        },
        'src/app.ts',
      );

      assert.deepStrictEqual(installed.calls, [`prettier in ${installed.root}: --write --ignore-unknown --log-level warn ${installed.root}/src/app.ts`]);
      assert.deepStrictEqual(missing.verdict.context, Option.some('format-on-edit: node_modules/.bin/prettier is missing, so the edited file was not formatted; run `pnpm install --frozen-lockfile`; a fresh worktree has no node_modules.'));
    });
  });

  it.effect('a missing Prettier names the project’s install command in words, with the reason, where the package manager cannot be named', () => {
    return Effect.gen(function* () {
      const outcome = yield* afterEdit(
        PRETTIER_CONFIG,
        {
          files: {
            ...SOURCE,
            'bun.lock': '{}',
            'package-lock.json': '{}',
          },
        },
        'src/app.ts',
      );

      assert.deepStrictEqual(
        outcome.verdict.context,
        Option.some(
          `format-on-edit: node_modules/.bin/prettier is missing, so the edited file was not formatted; run the project's install command (${outcome.root} holds the lockfiles of several package managers (bun.lock, package-lock.json), so harness-kit cannot tell which one the project uses.); a fresh worktree has no node_modules.`,
        ),
      );
    });
  });

  it.effect('a Prettier entry scoped to the node stack stays silent in a Rails repository, and notes a missing Prettier in a Node one', () => {
    return Effect.gen(function* () {
      const config = formatConfig(
        [
          {
            preset: 'prettier',
          },
        ],
        {
          stack: 'node',
        },
      );

      const rails = yield* afterEdit(
        config,
        {
          files: {
            'app.rb': '',
            Gemfile: "source 'https://rubygems.org'\n",
          },
        },
        'app.rb',
      );

      const node = yield* afterEdit(
        config,
        {
          files: {
            'app.ts': '',
            'package.json': {
              name: 'app',
            },
          },
        },
        'app.ts',
      );

      assert.deepStrictEqual([rails.verdict.context, rails.stderr], [Option.none(), []]);
      assert.isTrue(Option.isSome(node.verdict.context));
    });
  });

  it.effect('a stack-scoped entry of a session in a package formats in the package folder, the program and the whenFile read from there', () => {
    return Effect.gen(function* () {
      const config = formatConfig(
        [
          {
            preset: 'prettier',
            whenFile: '.prettierrc',
          },
        ],
        {
          stack: 'node',
        },
      );

      const project = yield* formatProject(config, {
        files: {
          'web/.prettierrc': '{}\n',
          'web/package.json': {
            name: 'web',
          },
          'web/src/app.ts': '',
        },
        inRepository: [`web/${PRETTIER}`],
      });

      const inWeb = {
        ...project,
        variables: {
          ...project.variables,
          CLAUDE_PROJECT_DIR: `${project.root}/web`,
        },
      };

      const outcome = yield* formatOutcome(inWeb, editedIn(`${project.root}/web`, 'src/app.ts'));

      assert.deepStrictEqual(outcome.calls, [`prettier in ${project.root}/web: --write --ignore-unknown --log-level warn ${project.root}/web/src/app.ts`]);
    });
  });

  it.effect('a node-stack entry formats a file of a Node package in a monorepo whose session starts at a root of no stack, in that package', () => {
    return Effect.gen(function* () {
      const config = formatConfig(
        [
          {
            preset: 'prettier',
          },
        ],
        {
          stack: 'node',
        },
      );

      const project = yield* formatProject(config, {
        files: {
          'api/app.rb': '',
          'api/Gemfile': "source 'https://rubygems.org'\n",
          'web/package.json': {
            name: 'web',
          },
          'web/src/app.ts': '',
        },
        inRepository: [`web/${PRETTIER}`],
      });

      yield* formatOutcome(project, editedIn(project.root, 'api/app.rb'));

      const outcome = yield* formatOutcome(project, editedIn(project.root, 'web/src/app.ts'));

      assert.deepStrictEqual(outcome.calls, [`prettier in ${project.root}/web: --write --ignore-unknown --log-level warn ${project.root}/web/src/app.ts`]);
      assert.deepStrictEqual(outcome.stderr, []);
    });
  });
});
