import { Array, Function, Match, Option, type Path, pipe, Struct } from 'effect';

import { type LineFiles, type LineProgram, linePrograms } from '#src/features/shell-edits/model/line-programs.ts';
import { placesOneOf } from '#src/features/shell-edits/model/placed-copies.ts';
import type { ScreenedLine } from '#src/shared/model/screened-commands.ts';

/**
 * What the Policy reads of a Bash line: the commands it runs and the files its redirections write.
 */
type EditingLine = Pick<ScreenedLine, 'commands' | 'writes'>;

/**
 * Files edited through code, and through what.
 */
export interface EditedFiles {
  readonly files: readonly string[];
  readonly through: string;
}

/**
 * The tracked files a Bash call changed that its line edited through code, by how sure that is. No file is in both, and
 * each holds one file at least.
 */
export interface CallEdits {
  /**
   * Those whose writer the line does not tell, through the first editor it runs that may have written them.
   */
  readonly guessed: Option.Option<EditedFiles>;

  /**
   * Those the line tells it wrote, through the programs and redirections that wrote them.
   */
  readonly told: Option.Option<EditedFiles>;
}

/**
 * What a Bash call is judged by beside its line: the tracked files it changed, the programs that count as editors, and
 * how paths read.
 */
interface CallChanges {
  readonly changed: readonly string[];
  readonly editors: readonly string[];
  readonly path: Path.Path;
}

/**
 * The files that hold what a program of the line printed: those its redirections write and those it gives a program
 * that writes its input (`tee`). The line does not tell which program printed into which.
 */
const printedFiles = (line: EditingLine, programs: readonly LineProgram[]): LineFiles => {
  const inputWriters = Array.filter(programs, ({ role }) => {
    return role === 'writes-input';
  });

  return [...line.writes, ...Array.flatMap(inputWriters, Struct.get('given'))];
};

/**
 * Whether a program of a line may have written a changed file that the line does not name as one it writes: one that
 * runs code of its own, one given a file the line does not tell, and a stream editor where the line then copies or
 * moves onto a changed file what it edited in place, or for a filter what the line printed.
 */
const mayWriteUntold = (line: EditingLine, programs: readonly LineProgram[], call: CallChanges) => {
  const copies = pipe(programs, Array.map(Struct.get('copy')), Array.getSomes);

  /**
   * Whether a copy of the line may put one of the given files in the place of a changed one.
   */
  const isPlaced = (files: LineFiles) => {
    return Array.some(copies, (copy) => {
      return placesOneOf(files, copy, call);
    });
  };

  return ({ given, role }: LineProgram) => {
    return Match.value(role).pipe(
      Match.when('edits-in-place', () => {
        return Array.some(given, Option.isNone) || isPlaced(given);
      }),
      Match.when('filters', () => {
        return isPlaced(printedFiles(line, programs));
      }),
      Match.when('runs-code', Function.constTrue),
      Match.when('writes-input', () => {
        return Array.some(given, Option.isNone);
      }),
      Match.exhaustive,
    );
  };
};

/**
 * How a note names a program.
 */
const namedProgram = ({ name }: LineProgram) => {
  return `\`${name}\``;
};

/**
 * What a line writes into the files it tells, with the files and through what: each of the given programs, then its
 * redirections.
 */
const toldWrites = (line: EditingLine, programs: readonly LineProgram[]): readonly EditedFiles[] => {
  const given = Array.map(programs, (program): EditedFiles => {
    return {
      files: Array.getSomes(program.given),
      through: namedProgram(program),
    };
  });

  return [
    ...given,
    {
      files: Array.getSomes(line.writes),
      through: 'a redirection',
    },
  ];
};

/**
 * Whether an edit is one of any file.
 */
const holdsFiles = ({ files }: EditedFiles) => {
  return Array.isReadonlyArrayNonEmpty(files);
};

/**
 * Of the given writes, those of a changed file, each with the changed ones of its files.
 */
const changedBy = (changed: readonly string[], writes: readonly EditedFiles[]): readonly EditedFiles[] => {
  const edits = Array.map(writes, ({ files, through }): EditedFiles => {
    return {
      files: Array.intersection(changed, files),
      through,
    };
  });

  return Array.filter(edits, holdsFiles);
};

/**
 * The given edits as one, its files in the order the call lists them; none where there is no edit.
 */
const joinedEdits = (changed: readonly string[], edits: readonly EditedFiles[]): Option.Option<EditedFiles> => {
  if (!Array.isReadonlyArrayNonEmpty(edits)) {
    return Option.none();
  }

  return Option.some({
    files: Array.intersection(changed, Array.flatMap(edits, Struct.get('files'))),
    through: pipe(edits, Array.map(Struct.get('through')), Array.dedupe, Array.join(' and ')),
  });
};

/**
 * The tracked files a Bash call changed that its line edited through code: told are those an editor was given to write
 * or a redirection writes. Where a changed file is left that no program or redirection of the line was given to write,
 * the rest is guessed, through the first editor that may have written it.
 */
export const editedFiles = (line: EditingLine, call: CallChanges): CallEdits => {
  const { changed } = call;
  const programs = linePrograms(line.commands);

  const editors = Array.filter(programs, ({ name }) => {
    return Array.contains(call.editors, name);
  });

  const told = changedBy(changed, toldWrites(line, editors));
  const untold = Array.difference(changed, Array.flatMap(toldWrites(line, programs), Struct.get('files')));

  const guessed = pipe(
    Array.findFirst(editors, mayWriteUntold(line, programs, call)),
    Option.map((editor): EditedFiles => {
      return {
        files: untold,
        through: namedProgram(editor),
      };
    }),
    Option.filter(holdsFiles),
  );

  return {
    guessed,
    told: joinedEdits(changed, told),
  };
};
