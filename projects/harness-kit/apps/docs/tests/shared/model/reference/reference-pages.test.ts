import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import type { GeneratedPage } from '@microeinhundert/docs/shared/model/markdown.ts';
import { Array, Effect, Function, pipe, Record, String } from 'effect';

import { harnessKitReference } from '#src/shared/lib/generated-pages.ts';
import type { HarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';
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

  it.effect('lists each definition the operations share once, which their Schemas reference instead of repeating it', () => {
    return Effect.gen(function* () {
      const { pages } = yield* generated;
      const text = yield* pageText(pages, 'reference/protocol.mdx');

      const names = [
        'ChangedFileEncoded',
        'FoundIssue',
        'ForgeCommentEncoded',
        'ForgeCommitEncoded',
        'IssueCommentEncoded',
        'IssueDetailsEncoded',
        'IssueLink',
        'IssueStatus',
        'IssueType',
        'PersonEncoded',
        'ReviewThread',
        'Sprint',
        'TrackerCapabilitiesEncoded',
      ];

      const sections = Array.map(names, (name) => {
        return Array.length(String.split(text, `\n### \`${name}\`\n`)) - 1;
      });

      // Effect 4.1.6 inlines `Person` where an `encodeKeys` record holds it (`IssueDetails`, `IssueComment`); the page
      // still refers to the one definition there, since the inlined part equals it.
      const personReferences = Array.length(String.split(text, '"$ref": "#/$defs/PersonEncoded"')) - 1;

      assert.deepStrictEqual(sections, Array.map(names, Function.constant(1)));
      assert.isAtLeast(personReferences, 4);
      assert.include(text, '"$ref": "#/$defs/ReviewThread"');
      assert.notInclude(text, '"$defs":');
      assert.notInclude(text, '"$schema":');
    });
  });

  it.effect('stops on two definitions of one name that differ, which one shared section cannot show', () => {
    return Effect.gen(function* () {
      const { reference } = yield* generated;

      const conflicting: HarnessKitReference = {
        ...reference,
        protocol: {
          ...reference.protocol,
          refusal: {
            $defs: {
              ReviewThread: {
                type: 'string',
              },
            },
            type: 'object',
          },
        },
      };

      const failure = yield* Effect.flip(referencePages(conflicting));

      assert.include(failure.message, 'ReviewThread');
    });
  });

  it.effect('gives every built-in Policy a section of the Policies page, and every preset one of the presets page', () => {
    return Effect.gen(function* () {
      const { pages, reference } = yield* generated;
      const policies = yield* pageText(pages, 'reference/policies.mdx');
      const presets = yield* pageText(pages, 'reference/presets.mdx');

      const names = Array.map(reference.policies, (policy) => {
        return policy.name;
      });

      const commandPresets = Array.map(reference.presets.command, (preset) => {
        return preset.name;
      });

      assert.includeMembers(names, ['self-protection', 'command-policy', 'keep-awake', 'stop-command']);
      assert.deepStrictEqual(withoutHeading(policies, '##', names), []);
      assert.includeMembers(commandPresets, ['kubectl', 'package-manager']);
      assert.deepStrictEqual(withoutHeading(presets, '###', commandPresets), []);
      assert.include(presets, '| `prettier` |');
      assert.include(presets, '"id": "branch-name"');
    });
  });

  it.effect('lists the generated pages in the sidebar in a fixed order', () => {
    return Effect.gen(function* () {
      const { pages } = yield* generated;
      const meta = yield* pageText(pages, 'reference/meta.json');

      assert.include(meta, '"pages": [\n    "cli",\n    "configuration",\n    "protocol",\n    "policies",\n    "presets"\n  ]');
    });
  });
});
