import { assert, describe, it } from '@effect/vitest';
import { Effect, type Schema } from 'effect';

import { AGENTS, checkMarkdownComponents, type MarkdownKind, OUTPUT_STYLES } from '#src/features/claude/model/markdown-components.ts';
import { briefOf, CLAUDE_MANIFEST } from '#tests/helpers/claude-check.ts';
import { type SnapshotContent, snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

/**
 * Checks one kind of Markdown component of a plugin of the given files whose manifest holds the given fields.
 */
const check = (
  kind: MarkdownKind,
  files: {
    readonly [path: string]: SnapshotContent;
  },
  manifest: Schema.JsonObject = {},
) => {
  return Effect.map(snapshotOf(files), (snapshot) => {
    const result = checkMarkdownComponents(snapshot, manifest, kind);

    return {
      brief: briefOf(result.diagnostics),
      names: result.names,
    };
  });
};

/**
 * A document with the front matter every component needs.
 */
const DESCRIBED = '---\ndescription: Does a thing\n---\nBody';

describe('Markdown components (agents and output styles)', () => {
  describe('agents', () => {
    it.effect('names an agent by its front matter name, else by its file', () => {
      return Effect.gen(function* () {
        const result = yield* check(AGENTS, {
          'agents/a.md': '---\nname: Bad Name\ndescription: d\n---\nx',
          'agents/b.md': DESCRIBED,
          'agents/c.md': '---\nname: ""\ndescription: d\n---\nx',
          'agents/team/d.md': DESCRIBED,
        });

        assert.deepStrictEqual(result, {
          brief: [],
          names: ['Bad Name', 'b', 'c', 'd'],
        });
      });
    });

    it.effect('warns of an agent without a description, and keeps it', () => {
      return Effect.gen(function* () {
        const empty = yield* check(AGENTS, {
          'agents/a.md': '---\ndescription: ""\n---\nx',
          'agents/b.md': '---\ndescription: 1\n---\nx',
        });

        const bare = yield* check(AGENTS, {
          'agents/a.md': 'x',
        });

        assert.deepStrictEqual(empty, {
          brief: ['warning agent_description_missing agents/a.md', 'warning agent_description_missing agents/b.md'],
          names: ['a', 'b'],
        });
        assert.deepStrictEqual(bare, {
          brief: ['warning agent_frontmatter_missing agents/a.md', 'warning agent_description_missing agents/a.md'],
          names: ['a'],
        });
      });
    });

    it.effect('refuses a declared folder and reads declared files', () => {
      return Effect.gen(function* () {
        const result = yield* check(
          AGENTS,
          {
            'more/x.md': DESCRIBED,
            'one.md': DESCRIBED,
          },
          {
            agents: ['./more', './one.md'],
          },
        );

        assert.deepStrictEqual(result, {
          brief: [`error agent_path_not_file ${CLAUDE_MANIFEST}`],
          names: ['one'],
        });
      });
    });
  });

  describe('output styles', () => {
    it.effect('reads a style with no front matter without a diagnostic', () => {
      return Effect.gen(function* () {
        const result = yield* check(OUTPUT_STYLES, {
          'output-styles/named.md': '---\nname: Fancy\n---\nx',
          'output-styles/terse.md': 'Be terse',
        });

        assert.deepStrictEqual(result, {
          brief: [],
          names: ['Fancy', 'terse'],
        });
      });
    });

    it.effect('reads front matter it cannot read as a warning, and a declared folder or file', () => {
      return Effect.gen(function* () {
        const result = yield* check(
          OUTPUT_STYLES,
          {
            'broken.md': '---\nx',
            'styles/a.md': 'x',
          },
          {
            outputStyles: ['./styles', './broken.md'],
          },
        );

        assert.deepStrictEqual(result, {
          brief: ['warning output_style_frontmatter_unclosed broken.md'],
          names: ['a', 'broken'],
        });
      });
    });
  });
});
