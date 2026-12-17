import { assert, describe, it } from '@effect/vitest';
import { Effect, type Schema } from 'effect';

import { AGENTS, checkMarkdownComponents, COMMANDS, type MarkdownKind, OUTPUT_STYLES } from '#src/features/claude/model/markdown-components.ts';
import { briefOf, CLAUDE_MANIFEST, expectEqual } from '#tests/helpers/claude-check.ts';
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

describe('Markdown components', () => {
  it.effect('reads nothing of a plugin without the folders', () => {
    return Effect.gen(function* () {
      yield* expectEqual(check(COMMANDS, {}), {
        brief: [],
        names: [],
      });
      yield* expectEqual(check(AGENTS, {}), {
        brief: [],
        names: [],
      });
      yield* expectEqual(check(OUTPUT_STYLES, {}), {
        brief: [],
        names: [],
      });
    });
  });

  it.effect('ignores a file in the folder that is no Markdown, and a file where the folder should be', () => {
    return Effect.gen(function* () {
      yield* expectEqual(
        check(COMMANDS, {
          'commands/notes.txt': 'x',
        }),
        {
          brief: [],
          names: [],
        },
      );
      yield* expectEqual(
        check(COMMANDS, {
          commands: 'x',
        }),
        {
          brief: [],
          names: [],
        },
      );
    });
  });

  describe('commands', () => {
    it.effect('names a command by its path below the folder with a colon between folders', () => {
      return Effect.gen(function* () {
        const result = yield* check(COMMANDS, {
          'commands/hello.md': DESCRIBED,
          'commands/team/review.md': DESCRIBED,
        });

        assert.deepStrictEqual(result, {
          brief: [],
          names: ['hello', 'team:review'],
        });
      });
    });

    it.effect('warns of a command without front matter and keeps it', () => {
      return Effect.gen(function* () {
        const result = yield* check(COMMANDS, {
          'commands/hello.md': 'Say hello',
        });

        assert.deepStrictEqual(result, {
          brief: ['warning command_frontmatter_missing commands/hello.md'],
          names: ['hello'],
        });
      });
    });

    it.effect('warns of front matter it cannot read and keeps the command', () => {
      return Effect.gen(function* () {
        const unclosed = yield* check(COMMANDS, {
          'commands/a.md': '---\ndescription: x\nBody',
        });

        const malformed = yield* check(COMMANDS, {
          'commands/a.md': '---\n: [\n---\nBody',
        });

        const notMapping = yield* check(COMMANDS, {
          'commands/a.md': '---\n- a\n---\nBody',
        });

        assert.deepStrictEqual(unclosed, {
          brief: ['warning command_frontmatter_unclosed commands/a.md'],
          names: ['a'],
        });
        assert.deepStrictEqual(malformed, {
          brief: ['warning command_frontmatter_yaml_malformed commands/a.md'],
          names: ['a'],
        });
        assert.deepStrictEqual(notMapping, {
          brief: ['warning command_frontmatter_wrong_type commands/a.md'],
          names: ['a'],
        });
      });
    });

    it.effect('refuses a file that is no UTF-8 text and leaves it out', () => {
      return Effect.gen(function* () {
        const result = yield* check(COMMANDS, {
          'commands/a.md': new Uint8Array([0xff, 0xfe]),
        });

        assert.deepStrictEqual(result, {
          brief: ['error command_invalid_utf8 commands/a.md'],
          names: [],
        });
      });
    });

    it.effect('refuses allowed-tools that is no string or list of strings and leaves the command out', () => {
      return Effect.gen(function* () {
        const bad = yield* check(COMMANDS, {
          'commands/a.md': '---\nallowed-tools: 1\n---\nx',
        });

        const good = yield* check(COMMANDS, {
          'commands/a.md': '---\nallowed-tools:\n  - Bash\n---\nx',
          'commands/b.md': '---\nallowed-tools: Bash\n---\nx',
        });

        assert.deepStrictEqual(bad, {
          brief: ['error command_allowed_tools_wrong_type commands/a.md'],
          names: [],
        });
        assert.deepStrictEqual(good, {
          brief: [],
          names: ['a', 'b'],
        });
      });
    });

    it.effect('reads a declared file or folder beside the default folder, each file once', () => {
      return Effect.gen(function* () {
        const result = yield* check(
          COMMANDS,
          {
            'commands/a.md': DESCRIBED,
            'extra/b.md': DESCRIBED,
            'single.md': DESCRIBED,
          },
          {
            commands: ['./commands', './extra', './single.md'],
          },
        );

        assert.deepStrictEqual(result, {
          brief: [],
          names: ['a', 'b', 'single'],
        });
      });
    });

    it.effect('refuses a declared file that is no Markdown, and a path the plugin lacks', () => {
      return Effect.gen(function* () {
        const result = yield* check(
          COMMANDS,
          {
            'note.txt': 'x',
          },
          {
            commands: ['./note.txt', './nope'],
          },
        );

        assert.deepStrictEqual(result, {
          brief: [`error component_path_not_found ${CLAUDE_MANIFEST}`, `error command_path_not_markdown ${CLAUDE_MANIFEST}`],
          names: [],
        });
      });
    });
  });
});
