import { Array, Function, Number, Option, Order, pipe, Schema, String } from 'effect';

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
 * outgrew the line limit of one module is split by concern, one part for each; every other area is its registry named
 * after it and an empty part (`<area>-more`) that takes the rules once the registry is full.
 */
const AREA_PARTS: { readonly [Area in typeof RuleArea.Type]: readonly string[] } = {
  effect: ['effect', 'effect-more'],
  'effect-ban': ['effect-ban-api', 'effect-ban-form'],
  'effect-prefer': ['effect-prefer', 'effect-prefer-more'],
  project: ['project', 'project-more'],
  style: ['style', 'style-more'],
  tests: ['tests', 'tests-more'],
  types: ['types', 'types-more'],
  ui: ['ui', 'ui-more'],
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
 * A rule's name: kebab-case words, as every rule of the table is named.
 */
const RULE_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;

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
 * The table of a part that holds no rule yet, as the part is written (`= {};`).
 */
const EMPTY_TABLE = /[=] \{\};$/mu;

/**
 * Whether a name is a rule's name.
 */
export const isRuleName = (name: string): boolean => {
  return RULE_NAME.test(name);
};

/**
 * The name the rule's constant takes: its name in camel case.
 */
const constantName = (name: string): string => {
  return String.camelCase(name);
};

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

/**
 * A source text written in a template literal indented by six spaces, without that indentation and the blank lines
 * around it, ending in one line break. The form `house/require-unindent` names for this package, which cannot import
 * `unindent` (`@microeinhundert/effect-kit` lints with it), where the indentation of the lines is part of the output.
 */
export const unindented = (text: string): string => {
  return pipe(text, String.replaceAll(/^ {6}/gmu, ''), String.trim, String.concat('\n'));
};

/**
 * The module of a new rule: a rule that reports nothing yet, whose description and message wait for the rule's text.
 */
export const ruleModule = (name: string): string => {
  return unindented(`
      import { Function } from 'effect';
      import { defineRule } from 'vite-plus/lint/plugins';

      /**
       * Describe what \`house/${name}\` requires, and why.
       */
      export const ${constantName(name)} = defineRule({
        create: Function.constant({}),
        meta: {
          docs: {
            description: 'Describe what the rule requires.',
          },
          messages: {
            finding: 'Say what to do instead.',
          },
          type: 'suggestion',
        },
      });
  `);
};

/**
 * The suite of a new rule: one rejected case the rule does not report yet, so the suite fails until the rule is
 * written.
 */
export const ruleSuite = (name: string): string => {
  return unindented(`
      import { ${constantName(name)} } from '#src/app/lint/${name}.ts';
      import { ruleTester } from '#src/shared/lib/rule-tester.ts';

      /**
       * The diagnostic each rejected case reports.
       */
      const ERROR = {
        messageId: 'finding',
      };

      // Write each case and each error as an object with one key per line (house/require-multiline-objects), and a table
      // of cases as the rows of an it.each, each row an object (house/each-object-rows).
      ruleTester.run('house/${name}', ${constantName(name)}, {
        invalid: [
          {
            code: 'const value = 1;',
            errors: [ERROR],
            name: 'the form the rule rejects',
          },
        ],
        valid: ['const other = 2;'],
      });
  `);
};
