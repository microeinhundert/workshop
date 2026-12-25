import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Option, Path, type Schema } from 'effect';

import { DEFAULT_PROJECT_SETTINGS, type ProjectSettings, ProjectSource } from '#src/features/project/model/project-settings.ts';
import { fileTextsBelow, gitRepository, rulesStart } from '#tests/helpers/rules-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The rules of a harness: an always-on rule, a rule per stack and the variants of the group `platform`.
 */
const HARNESS_RULES = {
  'rules/always/writing.md': 'always: writing\n',
  'rules/groups/platform/node/review.md': 'platform: review\n',
  'rules/groups/platform/node/typescript.md': 'platform: typescript\n',
  'rules/stacks/node/typescript.md': 'node: typescript\n',
  'rules/stacks/ruby/rails.md': 'ruby: rails\n',
};

/**
 * The options that copy the always-on rules flat, each stack's rules into its own subfolder and the group variants over
 * the stack rules.
 */
const scopedFrom = (harness: string): Schema.Json => {
  return {
    sources: [
      {
        from: `${harness}/rules/groups/{group}/{stack}`,
        into: '{stack}',
        scope: 'group',
      },
      {
        from: `${harness}/rules/stacks/{stack}`,
        into: '{stack}',
        scope: 'stack',
      },
      {
        from: `${harness}/rules/always`,
        scope: 'always',
      },
    ],
  };
};

/**
 * A catalog of two groups: `api` is a Node project of `platform`, `shop` one of `storefront`, `billing` a Ruby project.
 */
const catalogFor = (name: string): ProjectSettings => {
  return {
    ...DEFAULT_PROJECT_SETTINGS,
    identity: {
      explicit: name,
    },
    source: Option.some(
      ProjectSource.Catalog({
        catalog: {
          groups: {
            platform: {},
            storefront: {},
          },
          kinds: {
            app: {},
          },
          projects: [
            {
              group: 'platform',
              kind: 'app',
              name: 'api',
              stack: 'node',
            },
            {
              group: 'storefront',
              kind: 'app',
              name: 'shop',
              stack: 'node',
            },
            {
              group: 'platform',
              kind: 'app',
              name: 'billing',
              stack: 'ruby',
            },
          ],
        },
        label: 'the test catalog',
      }),
    ),
  };
};

/**
 * The rule files the sync wrote below the project folder's target, each as `<path>: <text>`.
 */
const writtenRules = Effect.fnUntraced(function* (cwd: string) {
  const path = yield* Path.Path;

  return yield* fileTextsBelow(path.join(cwd, '.claude', 'rules', 'harness'));
});

layer(SESSION_STATE_LAYER)('RULES_CONSTRUCTOR stacks and groups', (it) => {
  it.effect('a working copy of a stack receives its stack rules in their subfolder and nothing of another stack', () => {
    return Effect.gen(function* () {
      const harness = yield* temporaryDirectory(HARNESS_RULES);

      const node = yield* gitRepository({
        '.gitignore': '.claude/\n',
        'pnpm-lock.yaml': '',
      });

      const ruby = yield* gitRepository({
        '.gitignore': '.claude/\n',
        Gemfile: '',
        'package.json': '{}',
      });

      const context = yield* rulesStart(scopedFrom(harness), {
        cwd: node,
      });

      yield* rulesStart(scopedFrom(harness), {
        cwd: ruby,
      });

      const nodeRules = yield* writtenRules(node);
      const rubyRules = yield* writtenRules(ruby);

      assert.include(context, 'Wrote the new or changed rules ');
      assert.deepStrictEqual(nodeRules, ['node/typescript.md: node: typescript', 'writing.md: always: writing']);
      assert.deepStrictEqual(rubyRules, ['ruby/rails.md: ruby: rails', 'writing.md: always: writing']);
    });
  });

  it.effect('removes the rules it wrote for a stack the repository no longer has', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const harness = yield* temporaryDirectory(HARNESS_RULES);

      const cwd = yield* gitRepository({
        '.gitignore': '.claude/\n',
        'package.json': '{}',
      });

      yield* rulesStart(scopedFrom(harness), {
        cwd,
      });
      yield* fileSystem.remove(path.join(cwd, 'package.json'));
      yield* fileSystem.writeFileString(path.join(cwd, 'Gemfile'), '');
      yield* rulesStart(scopedFrom(harness), {
        cwd,
      });

      const written = yield* writtenRules(cwd);

      assert.deepStrictEqual(written, ['ruby/rails.md: ruby: rails', 'writing.md: always: writing']);
    });
  });

  it.effect("the catalog's stack outranks the files, in both directions", () => {
    return Effect.gen(function* () {
      const harness = yield* temporaryDirectory(HARNESS_RULES);

      const nodeFiles = yield* gitRepository({
        '.gitignore': '.claude/\n',
        'package.json': '{}',
      });

      const rubyFiles = yield* gitRepository({
        '.gitignore': '.claude/\n',
        Gemfile: '',
      });

      yield* rulesStart(scopedFrom(harness), {
        cwd: nodeFiles,
        projects: catalogFor('billing'),
      });
      yield* rulesStart(scopedFrom(harness), {
        cwd: rubyFiles,
        projects: catalogFor('shop'),
      });

      const listedRuby = yield* writtenRules(nodeFiles);
      const listedNode = yield* writtenRules(rubyFiles);

      assert.deepStrictEqual(listedRuby, ['ruby/rails.md: ruby: rails', 'writing.md: always: writing']);
      assert.deepStrictEqual(listedNode, ['node/typescript.md: node: typescript', 'writing.md: always: writing']);
    });
  });

  it.effect('a group variant replaces the stack rule of its name and adds its own', () => {
    return Effect.gen(function* () {
      const harness = yield* temporaryDirectory(HARNESS_RULES);

      const cwd = yield* gitRepository({
        '.gitignore': '.claude/\n',
        'package.json': '{}',
      });

      const context = yield* rulesStart(scopedFrom(harness), {
        cwd,
        projects: catalogFor('api'),
      });

      const written = yield* writtenRules(cwd);

      assert.include(context, 'Wrote the new or changed rules ');
      assert.deepStrictEqual(written, ['node/review.md: platform: review', 'node/typescript.md: platform: typescript', 'writing.md: always: writing']);
    });
  });

  it.effect('another group, or an unlisted repository, gets the stack-wide rules only', () => {
    return Effect.gen(function* () {
      const harness = yield* temporaryDirectory(HARNESS_RULES);

      const other = yield* gitRepository({
        '.gitignore': '.claude/\n',
      });

      const unlisted = yield* gitRepository({
        '.gitignore': '.claude/\n',
        'package.json': '{}',
      });

      yield* rulesStart(scopedFrom(harness), {
        cwd: other,
        projects: catalogFor('shop'),
      });
      yield* rulesStart(scopedFrom(harness), {
        cwd: unlisted,
        projects: catalogFor('unknown'),
      });

      const otherGroup = yield* writtenRules(other);
      const unlistedRules = yield* writtenRules(unlisted);

      assert.deepStrictEqual(otherGroup, ['node/typescript.md: node: typescript', 'writing.md: always: writing']);
      assert.deepStrictEqual(unlistedRules, ['node/typescript.md: node: typescript', 'writing.md: always: writing']);
    });
  });

  it.effect('a project that cannot be resolved gets the always-on rules and says why', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const harness = yield* temporaryDirectory(HARNESS_RULES);

      const cwd = yield* gitRepository({
        '.gitignore': '.claude/\n',
        'package.json': '{}',
      });

      const projects: ProjectSettings = {
        ...DEFAULT_PROJECT_SETTINGS,
        source: Option.some(
          ProjectSource.File({
            path: path.join(harness, 'missing.json'),
          }),
        ),
      };

      const context = yield* rulesStart(scopedFrom(harness), {
        cwd,
        projects,
      });

      const written = yield* writtenRules(cwd);

      assert.include(context, `The stack and group rules were not written, since the project of ${cwd} cannot be resolved:`);
      assert.deepStrictEqual(written, ['writing.md: always: writing']);
    });
  });

  it.effect('a repository with no stack marker gets the always-on rules only', () => {
    return Effect.gen(function* () {
      const harness = yield* temporaryDirectory(HARNESS_RULES);

      const cwd = yield* gitRepository({
        '.gitignore': '.claude/\n',
      });

      const context = yield* rulesStart(scopedFrom(harness), {
        cwd,
      });

      const written = yield* writtenRules(cwd);

      assert.include(context, 'Wrote the new or changed rules ');
      assert.deepStrictEqual(written, ['writing.md: always: writing']);
    });
  });
});
