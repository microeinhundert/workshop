import { Array, Function, Number, Option, Order, pipe, Schema, String } from 'effect';

import { constantName } from './rule-name.ts';

/**
 * One area of the registry (`src/app/lint/registry/<area>-rules.ts`) a new rule is filed under.
 */
export const RuleArea = Schema.Literals(['effect', 'effect-ban', 'effect-prefer', 'project', 'style', 'tests', 'types', 'ui']);

/**
 * The level a rule's entry enables it at: an error, or off for a rule a package or some files enable.
 */
export const RuleLevel = Schema.Literals(['error', 'off']);

/**
 * A new rule as the registry names it: its name, the level its entry enables it at and, for a rule that is not an
 * error, why.
 */
export interface NewRule {
  readonly level: typeof RuleLevel.Type;
  readonly name: string;
  readonly note: Option.Option<string>;
}

/**
 * The registries an area's rules are filed in, in the order a new rule takes the first with room for it. An area that
 * outgrew the line limit of one module is split by concern, one part for each; every other area is the one registry
 * named after it.
 */
const AREA_PARTS: { readonly [Area in typeof RuleArea.Type]: readonly string[] } = {
  effect: ['effect'],
  'effect-ban': ['effect-ban-api', 'effect-ban-form'],
  'effect-prefer': ['effect-prefer'],
  project: ['project'],
  style: ['style'],
  tests: ['tests'],
  types: ['types'],
  ui: ['ui'],
};

/**
 * The most lines a module has, as `eslint/max-lines` of the preset counts them: without blank lines and comments.
 */
const MAX_LINES = 250;

/**
 * A line of a comment: a block comment's opening, body or closing, or a line comment.
 */
const COMMENT_LINE = /^\s*(?:\/\/|\/\*|\*)/u;

/**
 * The names (without `-rules.ts`) of the registry modules of an area, in the order a new rule is tried in them.
 */
export const registryParts = (area: typeof RuleArea.Type): readonly string[] => {
  return AREA_PARTS[area];
};

/**
 * The number of lines of a module that count against the line limit of the lint.
 */
const countedLines = (source: string): number => {
  return pipe(
    source,
    String.split('\n'),
    Array.filter((line) => {
      return String.isNonEmpty(String.trim(line)) && !COMMENT_LINE.test(line);
    }),
    Array.length,
  );
};

/**
 * A line that imports a rule module of `src/app/lint/` from a registry (`import { noThrow } from '../no-throw.ts';`),
 * with the module's path.
 */
const RULE_IMPORT = /^import \{ \w+ \} from '(?<key>\.\.\/[^/']+\.ts)';$/u;

/**
 * A line that opens an entry of a registry's table (`  'no-throw': {`), with the rule's name.
 */
const TABLE_ENTRY = /^ {2}'(?<key>[^']+)': \{$/u;

/**
 * The table of a new registry that holds no rule yet (`= {};`).
 */
const EMPTY_TABLE = /[=] \{\};$/mu;

/**
 * The path a registry imports a rule module by.
 */
const modulePath = (name: string): string => {
  return `../${name}.ts`;
};

/**
 * The import line of a rule module.
 */
const importLine = (name: string): string => {
  return `import { ${constantName(name)} } from '${modulePath(name)}';`;
};

/**
 * A text as the inside of a single-quoted string: backslashes and apostrophes escaped.
 */
const quoted = (text: string): string => {
  return pipe(text, String.replaceAll('\\', '\\\\'), String.replaceAll("'", "\\'"));
};

/**
 * The lines of a rule's entry in a registry's table.
 */
const entryLines = ({ level, name, note }: NewRule): readonly string[] => {
  return [
    `  '${name}': {`,
    `    level: '${level}',`,
    ...Option.match(note, {
      onNone: Function.constant([]),
      onSome: (text) => {
        return [`    note: '${quoted(text)}',`];
      },
    }),
    `    rule: ${constantName(name)},`,
    '  },',
  ];
};

/**
 * Where the lines a pattern reads, ordered by their key, take a new key: the index of the first such line whose key
 * sorts after it.
 */
const firstAfter = (lines: readonly string[], pattern: RegExp, key: string): Option.Option<number> => {
  return Array.findFirstIndex(lines, (line) => {
    return pipe(
      line,
      String.match(pattern),
      Option.flatMapNullishOr((match) => {
        return match.groups?.key;
      }),
      Option.exists((found) => {
        return Order.isGreaterThan(Order.String)(found, key);
      }),
    );
  });
};

/**
 * Where a rule's entry goes in the lines of a registry: before the first entry named after it, else before the line
 * that closes the table.
 */
const entryIndex = (lines: readonly string[], name: string): number => {
  return pipe(
    firstAfter(lines, TABLE_ENTRY, name),
    Option.orElse(() => {
      return Array.findLastIndex(lines, (line) => {
        return line === '};';
      });
    }),
    Option.getOrElse(Function.constant(lines.length)),
  );
};

/**
 * Where a rule's import goes in the lines of a registry: before the first rule module imported after it, else after the
 * last rule module imported, else after the first line.
 */
const importIndex = (lines: readonly string[], name: string): number => {
  return pipe(
    firstAfter(lines, RULE_IMPORT, modulePath(name)),
    Option.orElse(() => {
      return Option.map(
        Array.findLastIndex(lines, (line) => {
          return RULE_IMPORT.test(line);
        }),
        Number.increment,
      );
    }),
    Option.getOrElse(Function.constant(1)),
  );
};

/**
 * Lines with more lines inserted before the given index.
 */
const insertLines = (lines: readonly string[], index: number, inserted: readonly string[]): readonly string[] => {
  return [...Array.take(lines, index), ...inserted, ...Array.drop(lines, index)];
};

/**
 * A registry with the rule imported and entered in its table, both in the sorted place the lint rules for sorted
 * imports and keys keep, so the file needs no further fix.
 */
export const registerRule = (source: string, rule: NewRule): string => {
  const lines = pipe(source, String.replace(EMPTY_TABLE, '= {\n};'), String.split('\n'));
  const withEntry = insertLines(lines, entryIndex(lines, rule.name), entryLines(rule));
  const withImport = insertLines(withEntry, importIndex(withEntry, rule.name), [importLine(rule.name)]);

  return Array.join(withImport, '\n');
};

/**
 * Whether a registry stays within the line limit of the lint with the rule added.
 */
export const registryHasRoom = (source: string, rule: NewRule): boolean => {
  return countedLines(registerRule(source, rule)) <= MAX_LINES;
};
