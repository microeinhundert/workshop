import { Array, HashMap, HashSet, Option, String } from 'effect';

import { counted } from '#src/shared/model/counted.ts';
import { spokenList } from '#src/shared/model/spoken-list.ts';

/**
 * What the build noted of the files a translation unit includes as it last compiled the unit: the project's files among
 * them, the unit's own source too, and when it wrote the note, in milliseconds.
 */
export interface IncludesNote {
  readonly files: readonly string[];
  readonly writtenAt: number;
}

/**
 * A translation unit of the project, by its source file.
 */
interface ProjectUnit {
  readonly file: string;
}

/**
 * A translation unit of the project, with what the build noted of its includes, none where no build compiled it.
 */
export interface NotedUnit extends ProjectUnit {
  readonly note: Option.Option<IncludesNote>;
}

/**
 * The project's files as they stand: those changed since the commit the lint looks back
 * to, the folders of the modules whose build file is among them, and when each file a
 * note names was last written, in milliseconds, without those that are not there.
 */
interface ProjectFiles {
  readonly changed: HashSet.HashSet<string>;
  readonly changedModules: readonly string[];
  readonly writtenAt: HashMap.HashMap<string, number>;
}

/**
 * How many of the project's translation units a lint checks.
 */
export interface LintScope {
  readonly checked: number;
  readonly total: number;
}

/**
 * The translation units to check for what has changed since a commit, of
 * how many, and in words why those, none where there is none to check.
 */
interface UnitSelection {
  readonly files: readonly string[];
  readonly reasons: readonly string[];
  readonly total: number;
}

/**
 * The translation units to check for what has changed since a commit, where there is one at least.
 */
interface ReachedUnits extends UnitSelection {
  readonly reasons: readonly [string, ...string[]];
}

/**
 * How the names of the files end that decide how every translation unit is analysed:
 * the checks, and what the build tool makes the arguments of all the units of.
 */
const DECIDING_ENDS = ['.clang-tidy', '.Target.cs', '.uproject', '.uplugin'];

/**
 * How the name of the build file of a module ends, after the module's own name. The build
 * tool makes the arguments of the module's units of it, and of those of the modules built on it.
 */
export const BUILD_FILE_END = '.Build.cs';

/**
 * Why a translation unit is checked for what has changed: it changed itself, the build file of its module did, it
 * includes a file that did, or it may, since the build's note of its includes is not there or does not hold.
 */
type Reason = 'including' | 'module' | 'own' | 'untold';

/**
 * The reasons, in the order they are told, with the words that follow the count of their units.
 */
const REASONS: readonly (readonly [reason: Reason, words: string])[] = [
  ['own', 'changed'],
  ['module', 'of a module whose Build.cs changed'],
  ['including', 'including a changed file'],
  ['untold', 'whose includes no up-to-date dependency file of the build tells (`npm run unreal:build` writes them)'],
];

/**
 * Whether a change to a file may change what is found in every translation unit.
 */
export const decidesEveryUnit = (file: string) => {
  return Array.some(DECIDING_ENDS, (end) => {
    return String.endsWith(file, end);
  });
};

/**
 * Whether a file is the build file of a module.
 */
export const isBuildFile = (file: string) => {
  return String.endsWith(file, BUILD_FILE_END);
};

/**
 * Whether the build's note of the includes of a unit's source still holds: it names the source, which a note cut short
 * may not, and every file it names is there, as old as the note or older. A file written since may include others now.
 */
const isCurrentNote = (source: string, { files, writtenAt }: IncludesNote, project: ProjectFiles) => {
  return (
    Array.contains(files, source) &&
    Array.every(files, (file) => {
      return Option.exists(HashMap.get(project.writtenAt, file), (last) => {
        return last <= writtenAt;
      });
    })
  );
};

/**
 * Whether a unit is of a module whose build file changed.
 */
const isOfChangedModule = ({ file }: ProjectUnit, { changedModules }: ProjectFiles) => {
  return Array.some(changedModules, (folder) => {
    return String.startsWith(file, `${folder}/`);
  });
};

/**
 * Why the files a unit includes are a reason to check it, none where
 * the build's note of them holds and none of them has changed.
 */
const reasonInIncludes = ({ file, note }: NotedUnit, project: ProjectFiles): Option.Option<Reason> => {
  if (Option.isNone(note)) {
    return Option.some('untold');
  }

  const includesChanged = Array.some(note.value.files, (included) => {
    return HashSet.has(project.changed, included);
  });

  if (includesChanged) {
    return Option.some('including');
  }

  if (!isCurrentNote(file, note.value, project)) {
    return Option.some('untold');
  }

  return Option.none();
};

/**
 * Why a unit is to be checked, none where nothing it is made of has changed.
 */
const reasonFor = (unit: NotedUnit, project: ProjectFiles): Option.Option<Reason> => {
  if (HashSet.has(project.changed, unit.file)) {
    return Option.some('own');
  }

  if (isOfChangedModule(unit, project)) {
    return Option.some('module');
  }

  return reasonInIncludes(unit, project);
};

/**
 * The translation units to check for what has changed: those that changed, those of a module whose build file did,
 * those that include a file that did as the build noted it, and those whose includes no note of the build tells.
 */
export const unitsToCheck = (units: readonly NotedUnit[], project: ProjectFiles): UnitSelection => {
  const reasons = Array.map(units, (unit) => {
    return reasonFor(unit, project);
  });

  const files = Array.zipWith(units, reasons, ({ file }, reason) => {
    return Option.as(reason, file);
  });

  return {
    files: Array.getSomes(files),
    reasons: Array.flatMap(REASONS, ([reason, words]) => {
      const count = Array.countBy(reasons, Option.contains(reason));

      if (count === 0) {
        return [];
      }

      return [`${count} ${words}`];
    }),
    total: units.length,
  };
};

/**
 * Every translation unit, to check for a change to files that decide how each is analysed.
 */
export const everyUnit = (units: readonly ProjectUnit[], deciding: readonly [string, ...string[]]): UnitSelection => {
  return {
    files: Array.map(units, ({ file }) => {
      return file;
    }),
    reasons: [`every one, for the change to ${spokenList(deciding)}, which decides how each is analysed`],
    total: units.length,
  };
};

/**
 * All of the project's translation units, in words.
 */
export const allInWords = (total: number) => {
  return `the ${counted(total, 'translation unit')} of Source/`;
};

/**
 * The translation units to check for what has changed since a commit, in words: of how many they are, and why those.
 */
export const reachedInWords = ({ files, reasons, total }: ReachedUnits, base: string) => {
  return `${files.length} of ${allInWords(total)} for what has changed since ${base}: ${spokenList(reasons)}`;
};

/**
 * That what has changed since a commit reaches none of so many translation units, in words.
 */
export const noneReachedInWords = (total: number, base: string) => {
  return `nothing to check: none of ${allInWords(total)} has changed since ${base}, nor a file one of them includes`;
};

/**
 * The translation units a lint checked, in words: all of the project's, or how many of them.
 */
export const scopeInWords = ({ checked, total }: LintScope) => {
  if (checked === total) {
    return allInWords(total);
  }

  return `${checked} of ${allInWords(total)}`;
};

/**
 * The translation units a lint checked, in words that follow how many of them failed.
 */
export const failedScopeInWords = ({ checked, total }: LintScope) => {
  if (checked === total) {
    return allInWords(total);
  }

  return `the ${counted(checked, 'translation unit')} it checked, of the ${total} of Source/`;
};
