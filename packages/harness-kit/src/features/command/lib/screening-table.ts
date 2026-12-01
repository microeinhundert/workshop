import { Array, Effect, FileSystem, Option, Path, pipe, Predicate, Schema, String } from 'effect';

import { ProductionListInvalid } from '#src/features/command/model/command-failures.ts';
import type { ScreeningTable } from '#src/features/command/model/command-judgement.ts';
import { overrideItems } from '#src/features/command/model/command-lists.ts';
import type { CommandList, CommandListFile, CommandTable, ProductionList } from '#src/features/command/model/command-table.ts';
import { allowFilePath, userAllowFile } from '#src/features/config/lib/policy-override.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { PolicyOverride } from '#src/features/hook/model/policy.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { listLines } from '#src/shared/model/list-lines.ts';
import { type RegExpText, RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * The prefix that names a file in the home folder.
 */
const HOME_PREFIX = '~/';

/**
 * The path of a list file: in the home folder (`~/`), else relative to the Policy's root or absolute.
 */
const listFilePath = Effect.fnUntraced(function* (file: string) {
  const path = yield* Path.Path;
  const { root } = yield* PolicyRoot;

  if (pipe(file, String.startsWith(HOME_PREFIX))) {
    return yield* allowFilePath(file);
  }

  return path.resolve(root, file);
});

/**
 * Decodes the lines of a production list file as regular expressions.
 */
const decodePatterns = Schema.decodeUnknownEffect(Schema.Array(RegExpTextSchema));

/**
 * The entries of a list file, with its path. A list file that cannot be read fails the Policy, which its fail mode
 * answers.
 */
const listFile = Effect.fnUntraced(function* (list: CommandListFile) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* listFilePath(list.file);
  const text = yield* fileSystem.readFileString(path);

  return {
    lines: listLines(text),
    path,
  };
});

/**
 * The items of a list: as written, or the entries of its list file.
 */
const listOf = Effect.fnUntraced(function* (list: CommandList | undefined) {
  if (Predicate.isUndefined(list)) {
    return Array.empty<RegExpText>();
  }

  if (!Predicate.hasProperty(list, 'file')) {
    return list;
  }

  const { lines } = yield* listFile(list);

  return lines;
});

/**
 * The production patterns of a table: as written, checked when the configuration loaded, or the lines of their list
 * file, each checked to be a regular expression; a line that is not one fails the Policy with
 * `ProductionListInvalid`, naming the file.
 */
const productionOf = Effect.fnUntraced(function* (list: ProductionList | undefined) {
  if (Predicate.isUndefined(list)) {
    return Array.empty<RegExpText>();
  }

  if (!Predicate.hasProperty(list, 'file')) {
    return list;
  }

  const { lines, path } = yield* listFile(list);

  return yield* decodePatterns(lines).pipe(
    Effect.mapError((error) => {
      return ProductionListInvalid.make({
        file: path,
        message: `The production list ${path} holds a line that is not a regular expression: ${error.message}`,
      });
    }),
  );
});

/**
 * The lines of the user's allow file an override names, read for the call; none without one, or when it cannot be
 * read or lies in the project.
 */
const overrideLines = Effect.fnUntraced(function* (allowFile: Option.Option<string>, input: HookInput) {
  const read = yield* Effect.transposeOption(
    Option.map(allowFile, (file) => {
      return userAllowFile(file, input);
    }),
  );

  return Option.match(Option.flatten(read), {
    onNone: Array.empty<string>,
    onSome: ({ lines }) => {
      return lines;
    },
  });
});

/**
 * The table with its lists read, and the allow items the user's allow file (`override.allowFile`) adds to it.
 */
export const screeningOf = Effect.fnUntraced(function* (table: CommandTable, override: Option.Option<PolicyOverride>, input: HookInput) {
  const allowFile = Option.flatMap(override, ({ allowFile: file }) => {
    return Option.fromUndefinedOr(file);
  });

  const lines = yield* overrideLines(allowFile, input);
  const shownFile = yield* Effect.transposeOption(Option.map(allowFile, allowFilePath));

  const screening: ScreeningTable = {
    allow: yield* listOf(table.allow),
    allowFile: shownFile,
    deny: yield* listOf(table.deny),
    local: yield* listOf(table.local),
    overrides: overrideItems(table, lines),
    production: yield* productionOf(table.production),
    table,
  };

  return screening;
});
