import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import type { FileTree } from '@microeinhundert/workspace-checks/testing';
import { Array, Effect } from 'effect';

import { SUPPRESSION_REASONS_CONSTRUCTOR } from '#src/features/workspace/lib/suppression-reasons-constructor.ts';
import { newViolations } from '#tests/helpers/new-violations.ts';

/**
 * The messages of the Check over a repository of the given files.
 */
const messagesOf = Effect.fn('messagesOf')(function* (files: FileTree) {
  const violations = yield* newViolations(SUPPRESSION_REASONS_CONSTRUCTOR, {
    'package.json': {
      name: 'root',
    },
    ...files,
  });

  return Array.map(violations, ({ message }) => {
    return message;
  });
});

/**
 * The message of a directive that gives no reason.
 */
const unreasoned = (path: string, line: number, directive: string) => {
  return `Line ${line} of ${path} silences a tool with \`${directive}\` and gives no reason.`;
};

layer(NodeServices.layer)('Suppression reasons', (it) => {
  it.effect('says how the reason is given', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(SUPPRESSION_REASONS_CONSTRUCTOR, {
        'package.json': {
          name: 'root',
        },
        'scripts/a.sh': 'true\n# shellcheck disable=SC2016\necho "$1"\n',
      });

      const fixes = Array.map(violations, ({ fix, subject }) => {
        return {
          fix,
          subject,
        };
      });

      assert.deepStrictEqual(fixes, [
        {
          fix: 'Write `shellcheck disable=SC2016 # <reason>`. Better, fix what the tool reports.',
          subject: 'scripts/a.sh:2',
        },
      ]);
    });
  });

  it.effect.each([
    {
      directive: 'NOLINTNEXTLINE',
      line: 1,
      path: 'src/a.cpp',
      text: '// NOLINTNEXTLINE(misc-const-correctness)\nint A = 1;\n',
    },
    {
      directive: 'NOLINT',
      line: 1,
      path: 'src/b.h',
      text: 'int B = 1; // The width. NOLINT\n',
    },
    {
      directive: 'NOLINTBEGIN',
      line: 2,
      path: 'src/c.ush',
      text: '\n/* NOLINTBEGIN(a-check): a check */\nint C;\n/* NOLINTEND(a-check) */\n',
    },
    {
      directive: 'clang-format off',
      line: 2,
      path: 'src/D.Build.cs',
      text: 'string D = "// no comment";\n// clang-format off\nint E;\n// clang-format on\n',
    },
    {
      directive: 'shellcheck disable=SC2086,SC2016',
      line: 3,
      path: '.github/workflows/e.yml',
      text: 'steps:\n  - run: |\n      # shellcheck disable=SC2086,SC2016\n      echo $A\n',
    },
    {
      directive: 'prettier-ignore',
      line: 3,
      path: 'f.yaml',
      text: '# The list.\n\n# prettier-ignore\na:   [1]\n',
    },
    {
      directive: 'oxfmt-ignore',
      line: 1,
      path: 'g.toml',
      text: '# oxfmt-ignore\na   = 1\n',
    },
    {
      directive: 'oxfmt-ignore',
      line: 2,
      path: 'src/h.css',
      text: 'a {\n  /* oxfmt-ignore */\n  color  : red;\n}\n',
    },
    {
      directive: 'oxfmt-ignore',
      line: 2,
      path: 'tsconfig.json',
      text: '{\n  // oxfmt-ignore\n  "files":   []\n}\n',
    },
    {
      directive: 'prettier-ignore-start',
      line: 1,
      path: 'docs/i.md',
      text: '<!-- prettier-ignore-start -->\n| a | b |\n<!-- prettier-ignore-end -->\n',
    },
    {
      directive: 'oxfmt-ignore',
      line: 1,
      path: 'docs/j.mdx',
      text: '{/* oxfmt-ignore */}\n| a | b |\n',
    },
    {
      directive: 'oxfmt-ignore',
      line: 4,
      path: 'docs/k.md',
      text: 'A list:\n\n```ts\n// oxfmt-ignore\nconst a   = 1;\n```\n',
    },
    {
      directive: 'prettier-ignore',
      line: 2,
      path: 'docs/n.md',
      text: '```typescript\n// prettier-ignore\nconst a   = 1;\n```\n',
    },
    {
      directive: 'oxfmt-ignore',
      line: 2,
      path: 'docs/o.md',
      text: '```html\n<!-- oxfmt-ignore -->\n<b   ></b>\n```\n',
    },
    {
      directive: 'prettier-ignore',
      line: 3,
      path: 'docs/l.mdx',
      text: '---\ntitle: A page\n# prettier-ignore\ntags:   [a]\n---\n',
    },
    {
      directive: 'react-doctor-disable-line',
      line: 1,
      path: 'tooling/m.mjs',
      text: 'export const m = <b />; // react-doctor-disable-line\n',
    },
  ])('reports $directive without a reason in $path', ({ directive, line, path, text }) => {
    return Effect.gen(function* () {
      const messages = yield* messagesOf({
        [path]: text,
      });

      assert.deepStrictEqual(messages, [unreasoned(path, line, directive)]);
    });
  });

  it.effect('passes the same comments with a reason', () => {
    return Effect.gen(function* () {
      const messages = yield* messagesOf({
        '.github/workflows/e.yml': 'steps:\n  - run: |\n      # shellcheck disable=SC2086 # the words are split on purpose\n      echo $A\n',
        'a.css': 'a {\n  /* The columns line up. */\n  /* oxfmt-ignore */\n  color  : red;\n}\n',
        'a.md': '<!-- The columns line up. -->\n<!-- prettier-ignore-start -->\n| a | b |\n<!-- prettier-ignore-end -->\n',
        'a.toml': '# The columns line up,\n# as in the sheet.\n# oxfmt-ignore\na   = 1\n',
        'src/a.cpp': '// NOLINTNEXTLINE(misc-const-correctness): the engine hands it over as mutable\nint A = 1;\n',
        'src/b.cpp': '// clang-format off: the columns line up\nint   B  = 1;\n// clang-format on\n',
      });

      assert.deepStrictEqual(messages, []);
    });
  });

  it.effect('passes what no tool reads: an example in a document, a string and a vendored skill', () => {
    return Effect.gen(function* () {
      const messages = yield* messagesOf({
        '.agents/skills/vendored/a.sh': '# shellcheck disable=SC2016\necho "$1"\n',
        'docs/a.md': 'Write `<!-- oxfmt-ignore -->`:\n\n```md\n<!-- oxfmt-ignore -->\n```\n\n```ts\n// @ts-ignore\n```\n\n```sh\n# oxfmt-ignore\n```\n',
        'skills-lock.json': {
          skills: {
            vendored: {},
          },
        },
        'src/a.cpp': 'const char* A = "// clang-format off";\nconst char* B = R"(\n// clang-format off\n)";\nconst char C = \'"\'; // The mark.\n',
        'src/a.css': 'a { content: "/* oxfmt-ignore */"; }\n',
        'src/a.txt': '# oxfmt-ignore\n',
      });

      assert.deepStrictEqual(messages, []);
    });
  });

  it.effect('reports a script outside the workspaces that does not parse', () => {
    return Effect.gen(function* () {
      const messages = yield* messagesOf({
        'tooling/broken.ts': '// @ts-ignore\nconst = 1;\n',
      });

      assert.deepStrictEqual(messages, ['tooling/broken.ts does not parse, so nothing reads its comments.']);
    });
  });

  it.effect('leaves the TypeScript of a workspace to lint, but for a file whose comments silence the lint rule', () => {
    return Effect.gen(function* () {
      const messages = yield* messagesOf({
        'package.json': {
          name: 'root',
          workspaces: ['packages/*'],
        },
        'packages/kit/package.json': {
          name: 'kit',
        },
        'packages/kit/src/bare.ts': '/* oxlint-disable */\n// @ts-ignore\nexport const a: string = 1;\n',
        'packages/kit/src/linted.ts': unindent`
          // oxlint-disable-next-line no-console
          console.log('/* oxlint-disable */');
        `,
        'packages/kit/src/named.mjs': '// oxlint-disable-next-line house/require-suppression-reason\nexport const b = 1;\n',
        'packages/kit/src/reasoned.tsx': '/* oxlint-disable -- a table kept as it came */\nexport const c = <b>{/* react-doctor-disable-line */}</b>;\n',
        'tooling/unlinted.ts': "// @ts-nocheck\nexport const d = '// @ts-ignore';\n",
      });

      assert.deepStrictEqual(messages, [
        unreasoned('packages/kit/src/bare.ts', 1, 'oxlint-disable'),
        unreasoned('packages/kit/src/bare.ts', 2, '@ts-ignore'),
        unreasoned('packages/kit/src/named.mjs', 1, 'oxlint-disable-next-line'),
        unreasoned('packages/kit/src/reasoned.tsx', 2, 'react-doctor-disable-line'),
        unreasoned('tooling/unlinted.ts', 1, '@ts-nocheck'),
      ]);
    });
  });
});
