import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import type { GeneratedPage } from '@microeinhundert/docs/generators';
import { Array, Effect, Option, pipe, Record, String } from 'effect';

import { harnessKitReference } from '#src/shared/lib/harness-kit-sources.ts';
import { operationHeading } from '#src/shared/model/reference/protocol-page.ts';
import { referencePages } from '#src/shared/model/reference/reference-pages.ts';

/**
 * The text of the generated page at the given path below `content/docs/`.
 */
const pageText = (pages: readonly GeneratedPage[], file: string) => {
  return pipe(
    Array.findFirst(pages, (page) => {
      return page.file === file;
    }),
    Effect.fromOption,
    Effect.map((page) => {
      return page.text;
    }),
  );
};

/**
 * The names the given page has no heading of the given level for, each heading a name in code.
 */
const withoutHeading = (text: string, level: string, names: readonly string[]) => {
  return Array.filter(names, (name) => {
    return !pipe(text, String.includes(`\n${level} \`${name}\`\n`));
  });
};

/**
 * The reference harness-kit's build wrote, and the pages generated from it.
 */
const generated = Effect.gen(function* () {
  const reference = yield* harnessKitReference;
  const pages = yield* referencePages(reference);

  return {
    pages,
    reference,
  };
});

layer(NodeServices.layer)('referencePages', (it) => {
  it.effect('gives every command of the command line a section of the CLI page', () => {
    return Effect.gen(function* () {
      const { pages, reference } = yield* generated;
      const text = yield* pageText(pages, 'reference/cli.mdx');

      const lines = Array.map(reference.commands, (command) => {
        return Array.join(command.path, ' ');
      });

      assert.includeMembers(lines, ['harness-kit settings sync', 'harness-kit protocol schema', 'harness-kit config check']);
      assert.deepStrictEqual(withoutHeading(text, '##', lines), []);
      assert.include(text, '| `--plugin` | `directory` | no |');
    });
  });

  it.effect('gives every key of the configuration a section of the configuration page', () => {
    return Effect.gen(function* () {
      const { pages, reference } = yield* generated;
      const text = yield* pageText(pages, 'reference/configuration.mdx');

      const keys = Array.map(reference.configuration.keys, (key) => {
        return key.name;
      });

      assert.includeMembers(keys, ['policies', 'extend', 'hookBin', 'adapters']);
      assert.deepStrictEqual(withoutHeading(text, '##', keys), []);
    });
  });

  it.effect('gives every operation of every contract a section of the protocol page', () => {
    return Effect.gen(function* () {
      const { pages, reference } = yield* generated;
      const text = yield* pageText(pages, 'reference/protocol.mdx');

      const operations = Array.flatMap(Record.toEntries(reference.protocol.contracts), ([contract, messages]) => {
        return Array.map(Record.keys(messages), (operation) => {
          return operationHeading(contract, operation);
        });
      });

      const missing = Array.filter(operations, (operation) => {
        return !pipe(text, String.includes(`\n### ${operation}\n`));
      });

      assert.includeMembers(operations, ['policy decide', 'tracker get_issue', 'forge pr_get', 'adapter capabilities', 'tracker capabilities']);
      assert.deepStrictEqual(missing, []);
    });
  });

  it.effect('gives every built-in Policy a page of its own, linked from the Policies index, and every preset a section of the presets page', () => {
    return Effect.gen(function* () {
      const { pages, reference } = yield* generated;
      const index = yield* pageText(pages, 'reference/policies/index.mdx');
      const presets = yield* pageText(pages, 'reference/presets.mdx');

      const names = Array.map(reference.policies, (policy) => {
        return policy.name;
      });

      const permissionPresets = Array.map(reference.presets.permissions, (preset) => {
        return preset.name;
      });

      const toolPresets = Array.map([...reference.presets.formatter, ...reference.presets.linter], (preset) => {
        return preset.name;
      });

      assert.includeMembers(names, ['external', 'keep-awake', 'stop-command', 'rules']);

      const unpaged = yield* Effect.filter(
        names,
        (name) => {
          return Effect.map(Effect.option(pageText(pages, `reference/policies/${name}.mdx`)), Option.isNone);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(unpaged, []);
      assert.include(index, '[`stop-command`](/docs/reference/policies/stop-command)');
      assert.includeMembers(permissionPresets, ['GIT_SAFETY', 'KUBECTL_READ_ONLY', 'PUBLISHING']);
      assert.includeMembers(toolPresets, ['prettier', 'eslint']);
      assert.deepStrictEqual(withoutHeading(presets, '###', [...permissionPresets, ...toolPresets]), []);
      assert.include(presets, "'Bash(git reset --hard*)'");
      assert.notInclude(presets, 'GIT_CONVENTIONS');
    });
  });

  it.effect('makes the reference a sidebar tab of its own, its pages in a fixed order and the Policies by area', () => {
    return Effect.gen(function* () {
      const { pages } = yield* generated;
      const meta = yield* pageText(pages, 'reference/meta.json');
      const policies = yield* pageText(pages, 'reference/policies/meta.json');

      assert.include(meta, '"root": true');
      assert.include(meta, '"pages": [\n    "cli",\n    "configuration",\n    "presets",\n    "protocol",\n    "---Built-in Policies---",\n    "...policies"\n  ]');
      assert.include(policies, '"---Stop checks and hand-off---",\n    "stop-command",\n    "work-saved"');
    });
  });
});
