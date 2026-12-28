import { Array, Function, Option, pipe, String } from 'effect';

import type { CertainCommand, CertainStart, CertainWord } from '#src/features/invocation/model/certain-findings.ts';
import { certainWalk } from '#src/features/invocation/model/certain-walk.ts';
import { programName } from '#src/features/invocation/model/word-value.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import { TEST_LOCATION } from '#tests/helpers/invocation-summary.ts';

/**
 * Where the lines start: the folder and the home folder of `TEST_LOCATION`.
 */
const START: CertainStart = {
  cwd: Option.some(TEST_LOCATION.cwd),
  home: Option.some('/home/agent'),
};

/**
 * What stands for a folder or a file the reading does not know.
 */
export const UNKNOWN = '?';

/**
 * A word as a test reads it: its value, or what the line wrote for it in angle brackets where the value is not known.
 */
const wordLine = ({ text, value }: CertainWord) => {
  return Option.getOrElse(value, () => {
    return `<${text}>`;
  });
};

/**
 * A command as a test reads it: its folder, the programs it stands behind, outermost first, and its words
 * (`/work/repo$ [sudo] git push`).
 */
const commandLine = ({ folder, words, wrappers }: CertainCommand) => {
  const programs = Array.map(wrappers, ({ argv }) => {
    return programName(Option.getOrElse(Array.head(argv), Function.constant('')));
  });

  const behind = Array.isReadonlyArrayEmpty(programs) ? '' : `[${Array.join(programs, ' ')}] `;

  return `${Option.getOrElse(folder, Function.constant(UNKNOWN))}$ ${behind}${pipe(words, Array.map(wordLine), Array.join(' '))}`;
};

/**
 * What the reading finds in a line, a backtick pair read as the shell reads it.
 */
export const certainly = (source: string, start: CertainStart = START) => {
  const { script } = parse(source, {
    backticks: 'substitution',
  });

  return certainWalk(script, start);
};

/**
 * The commands the reading finds in a line, each as one text.
 */
export const commandsOf = (source: string, start: CertainStart = START) => {
  return Array.map(certainly(source, start).commands, commandLine);
};

/**
 * The folders of the `ls` commands of a line, each once as the line writes it.
 */
export const lsFolders = (source: string, start: CertainStart = START) => {
  const commands = Array.filter(commandsOf(source, start), String.endsWith('$ ls'));

  return Array.map(commands, String.slice(0, -'$ ls'.length));
};

/**
 * The files the redirections of a line open.
 */
export const filesOf = (source: string, start: CertainStart = START) => {
  return Array.map(certainly(source, start).redirections, ({ path }) => {
    return Option.getOrElse(path, Function.constant(UNKNOWN));
  });
};
