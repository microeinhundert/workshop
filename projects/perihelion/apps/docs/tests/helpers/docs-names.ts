import { codeTexts, commandLineProblems, flagForms } from '@microeinhundert/docs/generators';
import { Array, Function, Option, pipe, String } from 'effect';

import type { CommandLine } from '#src/shared/model/command-line.ts';

/**
 * A command line of `unreal:remote` as a page writes it: npm's own words, then the command and its flags, up to a pipe.
 */
const REMOTE_LINE = /^npm run (?:--silent )?unreal:remote (?:--workspace=\S+ )?-- (?<words>[^|]+)/u;

/**
 * A flag a page names on its own.
 */
const FLAG = /^--[a-z][a-z-]*$/u;

/**
 * An npm script of the stage a page tells a reader to run.
 */
const SCRIPT = /^npm run (?:--silent )?(?<script>unreal:[a-z]+)/u;

/**
 * A name in the stage's own spelling, which starts with a capital or, for a switch, with a `b` before it, and is no
 * word in capitals alone (`PUT`).
 */
const STAGE_NAME = /^b?[A-Z][A-Za-z]*[a-z][A-Za-z]*$/u;

/**
 * What the stage and its client have to name: the commands and flags of `unreal:remote`, the npm scripts of the stage,
 * and the functions, fields, values and failures a page may write in code.
 */
export interface KnownNames {
  readonly commandLine: CommandLine;
  readonly scripts: readonly string[];
  readonly stageNames: readonly string[];
}

/**
 * The group of a pattern's match in the text, none where it does not match.
 */
const matched = (text: string, pattern: RegExp, group: string) => {
  return pipe(
    text,
    String.match(pattern),
    Option.flatMap(({ groups }) => {
      return Option.fromUndefinedOr(groups?.[group]);
    }),
  );
};

/**
 * What is wrong with one code span or one line of a code block: a command, a flag, a script or a name of the stage that
 * does not exist.
 */
const codeProblems = ({ commandLine, scripts, stageNames }: KnownNames, code: string): readonly string[] => {
  const flags = Array.flatMap(
    [
      ...commandLine.globalFlags,
      ...Array.flatMap(commandLine.commands, (command) => {
        return command.flags;
      }),
    ],
    flagForms,
  );

  const commandProblems = Option.match(matched(code, REMOTE_LINE, 'words'), {
    onNone: Function.constant([]),
    onSome: (words) => {
      return commandLineProblems('remote', commandLine, `remote ${words}`);
    },
  });

  const script = Option.filter(matched(code, SCRIPT, 'script'), (name) => {
    return !Array.contains(scripts, name);
  });

  const isUnknownFlag = FLAG.test(code) && !Array.contains([...flags, '--silent'], code);
  const isUnknownName = STAGE_NAME.test(code) && !Array.contains(stageNames, code);

  return [
    ...commandProblems,
    ...Array.map(Option.toArray(script), (name) => {
      return `the stage has no script ${name}`;
    }),
    ...(isUnknownFlag ? [`no command has the flag ${code}`] : []),
    ...(isUnknownName ? [`neither the stage nor its client has ${code}`] : []),
  ];
};

/**
 * Every name a page gives in code that neither the stage nor its client has. A page that names only what exists has
 * none.
 */
export const unknownNames = (known: KnownNames, text: string) => {
  return pipe(
    codeTexts(text),
    Array.flatMap((code) => {
      return codeProblems(known, code);
    }),
  );
};
