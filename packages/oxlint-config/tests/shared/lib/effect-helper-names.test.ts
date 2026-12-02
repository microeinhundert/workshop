import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, FileSystem, Option, Path, pipe, String } from 'effect';

import { renderHelperNames } from '#src/shared/lib/effect-helper-names-render.ts';
import { installedHelpers } from '#src/shared/lib/effect-installed-helpers.ts';

/**
 * How long the test waits for the syntax trees of every module of Effect, which takes seconds on a loaded machine.
 */
const PARSE_TIMEOUT = Duration.minutes(2);

/**
 * A source with its white space collapsed, since the committed tables are formatted after they are generated.
 */
const collapsed = (source: string): string => {
  return pipe(source, String.split(/\s+/u), Array.join(' '));
};

/**
 * The line that starts a table of the source, naming it.
 */
const TABLE_LINE = /^export const (\w+)/u;

/**
 * A line that opens a key of a table, a module (`'@effect/ui/Command'` included) or a number, indented two spaces per level.
 */
const KEY_LINE = /^( *)'?([\w.@/-]+)'?: [`{]/u;

/**
 * A line of a list of names.
 */
const NAMES_LINE = /^ *[\w$]+(?: [\w$]+)*$/u;

/**
 * Where a walk over the source is: the table and the keys it is inside.
 */
interface Walk {
  readonly keys: readonly string[];
  readonly table: string;
}

/**
 * Where a walk over the source starts: outside every table.
 */
const START: Walk = {
  keys: [],
  table: '',
};

/**
 * Group `index` of the pattern's match on the line, none when it does not match.
 */
const capture = (line: string, pattern: RegExp, index: number) => {
  return pipe(line, String.match(pattern), Option.flatMap(Array.get(index)));
};

/**
 * The walk after one line of the source, with the entries the line holds.
 */
const step = (walk: Walk, line: string): readonly [Walk, readonly string[]] => {
  const table = capture(line, TABLE_LINE, 1);

  if (Option.isSome(table)) {
    return [
      {
        keys: [],
        table: table.value,
      },
      [],
    ];
  }

  const key = Option.all({
    indent: capture(line, KEY_LINE, 1),
    name: capture(line, KEY_LINE, 2),
  });

  if (Option.isSome(key)) {
    return [
      {
        ...walk,
        keys: [...Array.take(walk.keys, key.value.indent.length / 2 - 1), key.value.name],
      },
      [],
    ];
  }

  if (String.isEmpty(walk.table) || !NAMES_LINE.test(line)) {
    return [walk, []];
  }

  const prefix = Array.join([walk.table, ...walk.keys], '.');

  const names = pipe(
    line,
    String.trim,
    String.split(' '),
    Array.map((name) => {
      return `${prefix}.${name}`;
    }),
  );

  return [walk, names];
};

/**
 * Every entry of the source's tables, as `TABLE.Module[.number].name`.
 */
const entriesOf = (source: string): readonly string[] => {
  const [, entries] = Array.mapAccum(String.split(source, '\n'), START, step);

  return Array.flatten(entries);
};

/**
 * The entries of one source that the other lacks, as a list, or `none`.
 */
const missingFrom = (from: readonly string[], source: readonly string[]): string => {
  const missing = Array.difference(source, from);

  if (Array.isReadonlyArrayEmpty(missing)) {
    return 'none';
  }

  return Array.join(missing, ', ');
};

/**
 * The tables whose entries differ between the committed and the generated source, and what each side lacks.
 */
const staleTables = (committed: string, generated: string) => {
  const before = entriesOf(committed);
  const after = entriesOf(generated);
  const changed = [...Array.difference(after, before), ...Array.difference(before, after)];

  return {
    added: missingFrom(before, after),
    removed: missingFrom(after, before),
    tables: Array.dedupe(
      Array.map(changed, (entry) => {
        return pipe(entry, String.split('.'), Array.headNonEmpty);
      }),
    ),
  };
};

layer(NodeServices.layer)('the Effect helper tables', (it) => {
  it.effect(
    'match the installed Effect sources; run `npm run generate:effect-helpers` when they do not',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const committed = yield* fileSystem.readFileString(path.join(import.meta.dirname, '..', '..', '..', 'src', 'shared', 'lib', 'effect-helper-names.ts'));
        const helpers = yield* installedHelpers;

        const generated = renderHelperNames(helpers);
        const stale = staleTables(committed, generated);

        assert.deepStrictEqual(
          stale.tables,
          [],
          `the tables ${Array.join(stale.tables, ', ')} of effect-helper-names.ts are stale (added: ${stale.added}; removed: ${stale.removed}): run \`npm run generate:effect-helpers\` in packages/oxlint-config and commit the result`,
        );
        assert.strictEqual(collapsed(committed), collapsed(generated), 'effect-helper-names.ts is stale: run `npm run generate:effect-helpers` in packages/oxlint-config and commit the result');
      });
    },
    Duration.toMillis(PARSE_TIMEOUT),
  );
});
