import { Array, Boolean, Function, Option, pipe, Predicate, Record, Result, String } from 'effect';

import type { HarnessKitReference, ReferenceCommand } from '#src/shared/model/harness-kit-reference.ts';

/**
 * A fenced code block: its lines between the fences.
 */
const FENCED_BLOCK = /^(`{3,})[^\n]*\n(?<code>[\s\S]*?)^\1\s*$/gmu;

/**
 * An inline code span of single backticks.
 */
const CODE_SPAN = /`(?<code>[^`\n]+)`/gu;

/**
 * A command line of the kit, as a code span or a line of a code block holds it: `harness-kit …`, behind `npx` too, and
 * behind the `$ ` prompt of a console session.
 */
const COMMAND_LINE = /^(?:\$ )?(?:npx (?:--prefix \S+ )?)?harness-kit(?: (?<rest>.*))?$/u;

/**
 * An entry's constructor or adapter, as `use: 'name'` or `"use": "name"`.
 */
const USE_NAME = /\buse"?:\s*['"](?<name>[a-z0-9-]+)['"]/gu;

/**
 * A preset, as `preset: 'name'` or `"preset": "name"`.
 */
const PRESET_NAME = /\bpreset"?:\s*['"](?<name>[a-z0-9-]+)['"]/gu;

/**
 * An operation by its contract, as `harness-kit protocol schema` prints it: `contracts.tracker.capabilities`.
 */
const CONTRACT_OPERATION = /\bcontracts\.(?<contract>[a-z_]+)\.(?<operation>[a-z_]+)/gu;

/**
 * A top-level key of the configuration, as prose names it: the configuration's `hookBin` (an adapter, the
 * configuration's `forge` adapter, is a key of `adapters`).
 */
const CONFIG_KEY = /configuration's `(?<key>[A-Za-z]+)[`.](?! adapter)/gu;

/**
 * The values of a named group of every match of a pattern in a text.
 */
const groupValues = (text: string, pattern: RegExp, group: string): readonly string[] => {
  return pipe(
    text,
    String.matchAll(pattern),
    Array.fromIterable,
    Array.flatMap((match) => {
      return Option.toArray(Option.fromUndefinedOr(match.groups?.[group]));
    }),
  );
};

/**
 * The code a page holds: each line of its fenced code blocks and each of its inline code spans.
 */
export const codeTexts = (text: string): readonly string[] => {
  const blockLines = Array.flatMap(groupValues(text, FENCED_BLOCK, 'code'), (code) => {
    return pipe(code, String.split('\n'), Array.filter(String.isNonEmpty));
  });

  const prose = pipe(text, String.replaceAll(FENCED_BLOCK, ''));

  return [...blockLines, ...groupValues(prose, CODE_SPAN, 'code')];
};

/**
 * Whether a code span is a message the kit prints, which starts with `harness-kit` but names no command.
 */
const isMessage = (code: string) => {
  return Boolean.some([pipe(code, String.includes(', ')), pipe(code, String.includes(': ')), pipe(code, String.endsWith('.'))]);
};

/**
 * The command of the reference with the given words.
 */
const commandAt = (reference: HarnessKitReference, path: readonly string[]) => {
  return Array.findFirst(reference.commands, (command) => {
    return Array.join(command.path, ' ') === Array.join(path, ' ');
  });
};

/**
 * The flag a word of a command line names, without the brackets of an optional one or the value written with `=`.
 */
const flagOf = (word: string) => {
  return pipe(word, String.replace(/^\[/u, ''), String.replace(/[=\]].*$/u, ''));
};

/**
 * Whether a word is a long flag, `--name`, rather than the `--` that ends the flags.
 */
const isLongFlag = (word: string) => {
  return pipe(word, String.startsWith('--')) && word !== '--';
};

/**
 * What is wrong with the flags of a command line: each `--flag` its command and the global flags do not have.
 */
const flagProblems = (reference: HarnessKitReference, command: ReferenceCommand, words: readonly string[]): readonly string[] => {
  const known = Array.flatMap([...command.flags, ...reference.globalFlags], (flag) => {
    return [`--${flag.name}`, ...flag.aliases];
  });

  const flags = Array.filterMap(words, (word) => {
    return Result.liftPredicate(flagOf(word), isLongFlag, Function.constVoid);
  });

  return Array.map(Array.difference(flags, known), (flag) => {
    return `${Array.join(command.path, ' ')} has no flag ${flag}`;
  });
};

/**
 * Whether a word of a command line can name a subcommand, rather than being an argument or a flag.
 */
const isCommandWord = (word: string) => {
  return /^[a-z][a-z-]*$/u.test(word);
};

/**
 * What is wrong with the words of a command line below the given command: a word that names no subcommand where the
 * command has subcommands, or a flag the command does not take.
 */
const wordProblems = (reference: HarnessKitReference, command: ReferenceCommand, words: readonly string[]): readonly string[] => {
  const next = Array.head(words);

  if (Array.isReadonlyArrayEmpty(command.subcommands) || Option.isNone(Option.filter(next, isCommandWord))) {
    return flagProblems(reference, command, words);
  }

  const word = Option.getOrElse(next, Function.constant(''));

  return Option.match(commandAt(reference, [...command.path, word]), {
    onNone: () => {
      return [`${Array.join(command.path, ' ')} has no command ${word}`];
    },
    onSome: (subcommand) => {
      return wordProblems(reference, subcommand, Array.drop(words, 1));
    },
  });
};

/**
 * What is wrong with a command line of the kit a page writes, none when the code is no command line.
 */
const commandProblems = (reference: HarnessKitReference, code: string): readonly string[] => {
  const line = COMMAND_LINE.exec(String.trim(code));

  if (Predicate.isNull(line) || isMessage(code)) {
    return [];
  }

  const words = pipe(line.groups?.rest ?? '', String.split(' '), Array.filter(String.isNonEmpty));

  return Option.match(commandAt(reference, ['harness-kit']), {
    onNone: () => {
      return ['the reference has no harness-kit command'];
    },
    onSome: (root) => {
      return wordProblems(reference, root, words);
    },
  });
};

/**
 * The names a page gives that the reference does not have, each with what it names.
 */
const unknownNames = (names: readonly string[], known: readonly string[], kind: string) => {
  return Array.map(Array.difference(names, known), (name) => {
    return `no ${kind} ${name}`;
  });
};

/**
 * The names an entry's `use` may give: the built-in Policies and the kit's own adapters, as the configuration's
 * Schema lists them.
 */
const useNames = (reference: HarnessKitReference) => {
  return [
    ...Array.map(reference.policies, (policy) => {
      return policy.name;
    }),
    ...reference.adapters,
  ];
};

/**
 * The operations a page names by their contract, as `<contract>.<operation>`.
 */
const contractOperations = (text: string) => {
  return pipe(
    text,
    String.matchAll(CONTRACT_OPERATION),
    Array.fromIterable,
    Array.flatMap((match) => {
      return pipe(
        Option.fromUndefinedOr(match.groups),
        Option.map(({ contract, operation }) => {
          return `${contract}.${operation}`;
        }),
        Option.toArray,
      );
    }),
  );
};

/**
 * Every name a page of the docs gives that harness-kit's code does not have: a command or flag of a `harness-kit`
 * command line, the constructor or adapter of an entry's `use`, a preset, an operation of a contract, or a top-level
 * key of the configuration. A page that names only what exists has none.
 */
export const unknownDocsNames = (reference: HarnessKitReference, text: string): readonly string[] => {
  const presets = Array.map([...reference.presets.command, ...reference.presets.formatter], (preset) => {
    return preset.name;
  });

  const operations = Array.flatMap(Record.toEntries(reference.protocol.contracts), ([contract, messages]) => {
    return Array.map(Record.keys(messages), (operation) => {
      return `${contract}.${operation}`;
    });
  });

  const keys = Array.map(reference.configuration.keys, (key) => {
    return key.name;
  });

  return [
    ...Array.flatMap(codeTexts(text), (code) => {
      return commandProblems(reference, code);
    }),
    ...unknownNames(groupValues(text, USE_NAME, 'name'), useNames(reference), 'built-in Policy or adapter'),
    ...unknownNames(groupValues(text, PRESET_NAME, 'name'), presets, 'preset'),
    ...unknownNames(contractOperations(text), operations, 'operation'),
    ...unknownNames(groupValues(text, CONFIG_KEY, 'key'), keys, 'configuration key'),
  ];
};
