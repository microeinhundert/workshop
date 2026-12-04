import { Array, Effect, FileSystem, Option, Predicate, Schema } from 'effect';

import { ProductionListInvalid } from '#src/features/command/model/command-failures.ts';
import type { ScreeningTable } from '#src/features/command/model/command-judgement.ts';
import { overrideItems } from '#src/features/command/model/command-lists.ts';
import type { CommandList, CommandListFile, CommandTable, ProductionList } from '#src/features/command/model/command-table.ts';
import { declaredPath } from '#src/features/config/lib/declared-path.ts';
import { allowFilePath, userAllowFile } from '#src/features/config/lib/policy-override.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { listLines } from '#src/shared/model/list-lines.ts';
import { type RegExpText, RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * The path of a list file: in the home folder (`~/`), relative to the folder of the configuration file that names the
 * entry (`./`, `../`), else relative to the Policy's root or absolute.
 */
const listFilePath = Effect.fnUntraced(function* (file: string, configFolder: Option.Option<string>) {
  const { root } = yield* PolicyRoot;

  return yield* declaredPath(file, {
    configFolder,
    fallback: root,
  });
});

/**
 * Decodes the lines of a production list file as regular expressions.
 */
const decodePatterns = Schema.decodeUnknownEffect(Schema.Array(RegExpTextSchema));

/**
 * The entries of a list file, with its path. A list file that cannot be read fails the Policy, which its fail mode
 * answers.
 */
const listFile = Effect.fnUntraced(function* (list: CommandListFile, configFolder: Option.Option<string>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* listFilePath(list.file, configFolder);
  const text = yield* fileSystem.readFileString(path);

  return {
    lines: listLines(text),
    path,
  };
});

/**
 * The items of a list: as written, or the entries of its list file.
 */
const listOf = Effect.fnUntraced(function* (list: CommandList | undefined, configFolder: Option.Option<string>) {
  if (Predicate.isUndefined(list)) {
    return Array.empty<RegExpText>();
  }

  if (!Predicate.hasProperty(list, 'file')) {
    return list;
  }

  const { lines } = yield* listFile(list, configFolder);

  return lines;
});

/**
 * The production patterns of a table: as written, checked when the configuration loaded, or the lines of their list
 * file, each checked to be a regular expression; a line that is not one fails the Policy with
 * `ProductionListInvalid`, naming the file.
 */
const productionOf = Effect.fnUntraced(function* (list: ProductionList | undefined, configFolder: Option.Option<string>) {
  if (Predicate.isUndefined(list)) {
    return Array.empty<RegExpText>();
  }

  if (!Predicate.hasProperty(list, 'file')) {
    return list;
  }

  const { lines, path } = yield* listFile(list, configFolder);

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
export const screeningOf = Effect.fnUntraced(function* (table: CommandTable, entry: Pick<ConstructedEntry, 'configFolder' | 'override'>, input: HookInput) {
  const { configFolder, override } = entry;

  const allowFile = Option.flatMap(override, ({ allowFile: file }) => {
    return Option.fromUndefinedOr(file);
  });

  const lines = yield* overrideLines(allowFile, input);
  const shownFile = yield* Effect.transposeOption(Option.map(allowFile, allowFilePath));

  const screening: ScreeningTable = {
    allow: yield* listOf(table.allow, configFolder),
    allowFile: shownFile,
    deny: yield* listOf(table.deny, configFolder),
    local: yield* listOf(table.local, configFolder),
    overrides: overrideItems(table, lines),
    production: yield* productionOf(table.production, configFolder),
    table,
  };

  return screening;
});
