import { assert, layer } from '@effect/vitest';
import type { GeneratedPage } from '@microeinhundert/docs/generators';
import { PRINT_TIMEOUT } from '@microeinhundert/docs/testing';
import { type PlacedField, placedFields, requireStageFields, STAGE_FUNCTIONS, type StageFunctionReference, StageValue } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Effect, Function, Option, pipe, Result, String } from 'effect';

import { functionSlug } from '#src/shared/model/reference/function-page.ts';
import { referencePages } from '#src/shared/model/reference/reference-pages.ts';
import { isExactly, type PrintedRange, printedRange, requireNumberFields } from '#tests/helpers/number-fields.ts';
import { channelRowAt, rowAt } from '#tests/helpers/page-rows.ts';
import { PrintedCommandLine } from '#tests/helpers/printed-reference.ts';

/**
 * The text of the generated page at a path below `content/docs/reference/`.
 */
const textOf = (pages: readonly GeneratedPage[], file: string) => {
  return pipe(
    pages,
    Array.findFirst((page) => {
      return page.file === `reference/${file}`;
    }),
    Option.map((page) => {
      return page.text;
    }),
    Effect.fromOption,
  );
};

/**
 * Every field of a function's command and answer by its path, the channels of a colour not among them.
 */
const requireFields = ({ answers, takes }: StageFunctionReference) => {
  const structs = Array.map([...Option.toArray(takes), ...Option.toArray(answers)], requireStageFields);

  return Result.map(Result.all(structs), (fields) => {
    return placedFields(Array.flatten(fields), '');
  });
};

/**
 * A path below a channel: the channel's own, and the rest from there on (`.Phaser.Beats`).
 */
interface ChannelPath {
  readonly channel: string;
  readonly rest: string;
}

/**
 * Where a path lies below one of the channels, none for one that lies below none.
 */
const channelPath = (path: string, fields: readonly PlacedField[]) => {
  return pipe(
    fields,
    Array.findFirst(({ field, path: channel }) => {
      return StageValue.$is('Channel')(field.value) && pipe(path, String.startsWith(`${channel}.`));
    }),
    Option.map((placed): ChannelPath => {
      return {
        channel: placed.path,
        rest: pipe(path, String.slice(String.length(placed.path))),
      };
    }),
  );
};

/**
 * The row a page has for a field: at its own place, or in the section all channels share for one below a channel.
 */
const rowFor = (text: string, path: string, fields: readonly PlacedField[]) => {
  return Option.match(channelPath(path, fields), {
    onNone: () => {
      return rowAt(text, path);
    },
    onSome: ({ rest }) => {
      return channelRowAt(text, rest);
    },
  });
};

/**
 * Every field of a function its page has no row for that says what it is, as `<function>: <path>`. The first sentence
 * of its description stands in for the whole, since a cell escapes some characters.
 */
const unwrittenFields = Effect.fnUntraced(function* (pages: readonly GeneratedPage[], stageFunction: StageFunctionReference) {
  const fields = yield* Effect.fromResult(requireFields(stageFunction));
  const text = yield* textOf(pages, `${functionSlug(stageFunction.name)}.mdx`);

  return Array.flatMap(fields, ({ field, path }) => {
    const sentence = pipe(field.description, String.split(/[.:<{|]/u), Array.headNonEmpty);

    const isWritten = Option.exists(rowFor(text, path, fields), (row) => {
      // What a swing's step adds stands after what a phaser's shows, in the same row.
      return pipe(row, String.toLowerCase, String.includes(String.toLowerCase(sentence)));
    });

    if (isWritten) {
      return [];
    }

    return [`${stageFunction.name}: ${path}`];
  });
});

/**
 * The range a row prints as what its field takes, none for one that prints another.
 */
const rangeIn = (row: Option.Option<string>) => {
  return pipe(row, Option.map(String.split(' | ')), Option.flatMap(Array.get(1)), Option.flatMap(printedRange));
};

/**
 * As far as a range is wide, either way, which is what a swing adds at most; any number for an open range.
 */
const swungRange = ({ highest, lowest }: PrintedRange): PrintedRange => {
  const width = Option.map(Option.all([highest, lowest]), ([high, low]) => {
    return high - low;
  });

  return {
    highest: width,
    isWhole: false,
    lowest: Option.map(width, (span) => {
      return -span;
    }),
  };
};

/**
 * Where a channel holds what a step of its swing adds.
 */
const SWUNG_VALUE = '.Swing.Steps[].Value';

/**
 * The range a page prints for a field: that of its row, or for a value of a channel that of the channel's own row, by
 * the rule the shared section gives.
 */
const printedFor = (text: string, path: string, fields: readonly PlacedField[]) => {
  const own = rangeIn(rowFor(text, path, fields));

  const ofChannel = Option.flatMap(channelPath(path, fields), ({ channel, rest }) => {
    const range = rangeIn(rowAt(text, channel));

    const swung = Option.liftPredicate(range, () => {
      return rest === SWUNG_VALUE;
    });

    return Option.match(swung, {
      onNone: Function.constant(range),
      onSome: Option.map(swungRange),
    });
  });

  return Option.orElse(own, Function.constant(ofChannel));
};

/**
 * The fields of a function that take a number, and those of them whose row on its page prints another range than their
 * schema takes, as `<function>: <path>`.
 */
const checkedRanges = Effect.fnUntraced(function* (pages: readonly GeneratedPage[], stageFunction: StageFunctionReference) {
  const numbers = yield* Effect.fromResult(requireNumberFields(stageFunction));
  const fields = yield* Effect.fromResult(requireFields(stageFunction));
  const text = yield* textOf(pages, `${functionSlug(stageFunction.name)}.mdx`);

  const misprinted = Array.filter(numbers, (number) => {
    return !Option.exists(printedFor(text, number.path, fields), (range) => {
      return isExactly(number, range);
    });
  });

  return {
    fields: numbers,
    misprinted: Array.map(misprinted, ({ path }) => {
      return `${stageFunction.name}: ${path}`;
    }),
  };
});

layer(PrintedCommandLine.layer, {
  timeout: PRINT_TIMEOUT,
})('referencePages', (it) => {
  it.effect('gives every function of the stage actor a page, listed in the sidebar’s API reference tab', () => {
    return Effect.gen(function* () {
      const printedCommandLine = yield* PrintedCommandLine;
      const pages = yield* referencePages(printedCommandLine);
      const meta = yield* textOf(pages, 'meta.json');

      const missing = Array.filter(STAGE_FUNCTIONS, ({ name }) => {
        const slug = pipe(name, String.pascalToSnake, String.snakeToKebab);

        const isListed = pipe(meta, String.includes(`"${slug}"`));

        const isWritten = Array.some(pages, ({ file }) => {
          return file === `reference/${slug}.mdx`;
        });

        return !isListed || !isWritten;
      });

      assert.deepStrictEqual(missing, []);
      assert.include(meta, '"root": true');
      assert.include(meta, '"title": "API reference"');
    });
  });

  it.effect('gives every field of every command and answer a row with what it is', () => {
    return Effect.gen(function* () {
      const printedCommandLine = yield* PrintedCommandLine;
      const pages = yield* referencePages(printedCommandLine);

      const unwritten = yield* Effect.forEach(
        STAGE_FUNCTIONS,
        (stageFunction) => {
          return unwrittenFields(pages, stageFunction);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(Array.flatten(unwritten), []);
    });
  });

  it.effect('writes a number’s range, a whole number, a default and the words a field takes from the client’s schemas', () => {
    return Effect.gen(function* () {
      const printedCommandLine = yield* PrintedCommandLine;
      const pages = yield* referencePages(printedCommandLine);
      const transport = yield* textOf(pages, 'set-transport.mdx');
      const view = yield* textOf(pages, 'set-view.mdx');
      const fixtures = yield* textOf(pages, 'set-fixtures.mdx');
      const release = yield* textOf(pages, 'release.mdx');

      assert.match(transport, /\| `Rate` \| 0 to 8 \| `1` \|/u);
      assert.match(transport, /\| `Seconds` \| any number \| `2\.8` \|/u);
      assert.match(transport, /\| `bIsPlaying` \| `true` or `false` \| `true` \|/u);
      assert.match(view, /\| `View` \| \[a value of `View`\]\(#values-of-view\) \| `"Floor"` \|/u);
      assert.match(view, /\| `InCrowd` \|/u);
      assert.match(fixtures, /\| `Pan` \| \[channel\]\(#channels\): -270 to 270 \|/u);
      assert.match(fixtures, /\| `RotatingGobo` \| \[channel\]\(#channels\): whole number, 0 to 6 \|/u);
      assert.match(fixtures, /\| `Index` \| whole number, 0 or more \|/u);
      assert.match(fixtures, /\| `Framing` \| list of at most 4 `Framing\[\]` \|/u);
      assert.match(release, /\| `Channels` \| list of `Show`, `Fixtures`, `Trusses`, `Lasers`, `Strobes` or `PixelLines` \|/u);
    });
  });

  it.effect('prints for every number of every function the range its schema takes, asked of the schema at each end and past it', () => {
    return Effect.gen(function* () {
      const printedCommandLine = yield* PrintedCommandLine;
      const pages = yield* referencePages(printedCommandLine);

      const checked = yield* Effect.forEach(
        STAGE_FUNCTIONS,
        (stageFunction) => {
          return checkedRanges(pages, stageFunction);
        },
        {
          concurrency: 1,
        },
      );

      const fields = Array.flatMap(checked, (ranges) => {
        return ranges.fields;
      });

      const misprinted = Array.flatMap(checked, (ranges) => {
        return ranges.misprinted;
      });

      assert.isAbove(fields.length, 400);
      assert.deepStrictEqual(misprinted, []);
    });
  });

  it.effect('says that a field left out comes back empty only where the command’s fields repeat their names', () => {
    return Effect.gen(function* () {
      const printedCommandLine = yield* PrintedCommandLine;
      const pages = yield* referencePages(printedCommandLine);
      const transport = yield* textOf(pages, 'set-transport.mdx');
      const trusses = yield* textOf(pages, 'set-trusses.mdx');

      assert.notInclude(transport, 'shows as `{}`');
      assert.include(trusses, 'shows as `{}`');
    });
  });

  it.effect('lists the groups with their heads and ids, and every command of the command line with its flags', () => {
    return Effect.gen(function* () {
      const printedCommandLine = yield* PrintedCommandLine;
      const pages = yield* referencePages(printedCommandLine);
      const fixtures = yield* textOf(pages, 'set-fixtures.mdx');
      const commandLine = yield* textOf(pages, 'command-line.mdx');

      const missing = Array.filter(Array.drop(printedCommandLine.commands, 1), ({ path }) => {
        return !pipe(commandLine, String.includes(`\n## \`${Array.lastNonEmpty(Array.prepend(path, ''))}\`\n`));
      });

      assert.match(fixtures, /\| `Apron` \| 55 \| 0 to 54 \|/u);
      assert.match(fixtures, /\| `GapColumns` \| 114 \| 384 to 497 \|/u);
      assert.deepStrictEqual(missing, []);
      assert.include(commandLine, 'npm run unreal:remote -- set-view [flags]');
      assert.include(commandLine, '| `--rotating-gobo-speed` |');
    });
  });
});
