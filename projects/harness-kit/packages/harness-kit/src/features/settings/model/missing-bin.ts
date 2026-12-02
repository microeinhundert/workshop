import { Array, pipe, Predicate, String } from 'effect';

import type { HookEvent } from '#src/features/hook/model/claude-code/hook-input-codec.ts';

/**
 * How the note a hook prints when the bin is not built ({@link notBuiltNote}) begins.
 */
export const NOT_BUILT = 'harness-kit is not built';

/**
 * What a hook prints, and then lets the session go on, when the bundled bin is not there: a checkout installed without
 * its build (the kit's `dist/` is built on install). It names the project's install command. Claude Code adds it to the
 * context at a session start and a prompt.
 */
const notBuiltNote = (install: string) => {
  return `${NOT_BUILT}, so its hooks do not run: install the dependencies with ${install}.`;
};

/**
 * The kit's package name, which a build of the kit names with `-w`, `--workspace` or `--filter`.
 */
export const KIT_NAME = '@microeinhundert/harness-kit';

/**
 * What names the commands that restore the kit: the project's install command, its package manager and the kit's
 * folder, which a build of the kit may name with `--prefix` (empty when no folder is known).
 */
export interface RestoreCommands {
  readonly folder: string;
  readonly install: string;
  readonly manager: string;
}

/**
 * A character outside letters, digits, spaces and `._/@=-`: shell syntax, so a command's words are not what runs.
 */
const SHELL_SYNTAX = /[^A-Za-z0-9 ._/@=-]/u;

/**
 * The flags that silence a package manager's `run`, which a build of the kit may carry.
 */
const SILENT_FLAGS = ['-s', '--silent'];

/**
 * The options that name the kit in a build of it, each with the value that names it: its package name, or its folder
 * when one is known.
 */
const kitTargets = (folder: string) => {
  const targets: readonly (readonly [string, string])[] = [
    ['-w', KIT_NAME],
    ['--workspace', KIT_NAME],
    ['--filter', KIT_NAME],
    ['--prefix', folder],
  ];

  return Array.filter(targets, ([, value]) => {
    return value !== '';
  });
};

/**
 * Whether the words after `build` are, all of them, the given option with its value, apart or in the `=` form.
 */
const namedBy = (tail: readonly string[]) => {
  return ([option, value]: readonly [string, string]) => {
    if (Predicate.isTupleOf(tail, 2)) {
      return tail[0] === option && tail[1] === value;
    }

    return Predicate.isTupleOf(tail, 1) && tail[0] === `${option}=${value}`;
  };
};

/**
 * Whether the words are the package manager's `run build` of the kit, `-s` or `--silent` allowed.
 */
const buildsKit = (words: readonly string[], { folder, manager }: RestoreCommands) => {
  if (Array.join(Array.take(words, 2), ' ') !== `${manager} run`) {
    return false;
  }

  const rest = Array.difference(Array.drop(words, 2), SILENT_FLAGS);

  if (rest[0] !== 'build') {
    return false;
  }

  return Array.some(kitTargets(folder), namedBy(Array.drop(rest, 1)));
};

/**
 * Whether a Bash command, as {@link RESTORE_ONLY_PROGRAM} judges it, is one that restores the kit: it holds nothing
 * but letters, digits, spaces and `._/@=-` (no shell syntax, so its words are what runs) and is, word for word, either
 * the install command or the package manager's `run build` of the kit (`-s` or `--silent` allowed): `-w`, `--workspace`
 * or `--filter` with the kit's name, or `--prefix` with the kit's folder, each also in the `=` form. The broken
 * configuration's Policy judges by it too, with the kit's default folder (`KIT_PACKAGE`) since it cannot read the
 * configuration's `hookBin`; the tests of both hold the two to the same commands for that folder.
 */
export const isRestoreCommand = (command: string, restore: RestoreCommands) => {
  if (SHELL_SYNTAX.test(command)) {
    return false;
  }

  const words = Array.filter(String.split(command, ' '), (word) => {
    return word !== '';
  });

  return Array.join(words, ' ') === restore.install || buildsKit(words, restore);
};

/**
 * The Node program a `PreToolUse` hook runs when the bundled bin is not there, one line without a single quote, given
 * the project's install command, its package manager, the kit's package name, the kit's folder and, if any, the
 * comma-separated tools no fail-closed Policy runs for as its arguments. It reads the call from standard input and exits
 * 0, letting it run, for a call of one of those tools, which no guard would judge anyway, and for a Bash call whose
 * command holds nothing but
 * letters, digits, spaces and `._/@=-` (no shell syntax, so its words are what runs) and is, word for word, either the
 * install command or the package manager's `run build` of the kit (`-s` or `--silent` allowed): `-w`, `--workspace` or
 * `--filter` with the kit's name, or `--prefix` with the kit's folder, each also in the `=` form. Every other call is
 * told why on standard error (`harness-kit is not built, so its guards cannot judge this call, which is blocked: …`)
 * and exits 2, which blocks it. It needs nothing but Node.
 */
const RESTORE_ONLY_PROGRAM = Array.join(
  [
    'let input="";',
    'process.stdin.setEncoding("utf8").on("data",(chunk)=>{input+=chunk;}).on("end",()=>{',
    'const [install,manager,name,folder,unguarded=""]=process.argv.slice(1);',
    'let command="";',
    'let tool="";',
    'try{const call=JSON.parse(input);tool=String(call.tool_name);if(tool==="Bash"){command=String(call.tool_input.command);}}catch{}',
    'if(tool!==""&&unguarded.split(",").includes(tool)){process.exit(0);}',
    'const plain=!/[^A-Za-z0-9 ._/@=-]/.test(command);',
    'const words=command.split(" ").filter((word)=>word!=="");',
    'const rest=words.slice(2).filter((word)=>word!=="-s"&&word!=="--silent");',
    'const tail=rest.slice(1);',
    'const targets=[["-w",name],["--workspace",name],["--filter",name],["--prefix",folder]].filter(([,value])=>value!=="");',
    'const targeted=(tail.length===2&&targets.some(([option,value])=>tail[0]===option&&tail[1]===value))||(tail.length===1&&targets.some(([option,value])=>tail[0]===option+"="+value));',
    'const builds=words[0]===manager&&words[1]==="run"&&rest[0]==="build"&&targeted;',
    'if(plain&&(words.join(" ")===install||builds)){process.exit(0);}',
    `process.stderr.write("${NOT_BUILT}, so its guards cannot judge this call, which is blocked: install the dependencies with "+install+" (or build the kit with "+manager+" run build -w "+name+"), which runs.\\n");`,
    'process.exit(2);',
    '});',
  ],
  '',
);

/**
 * What the step for a missing bin needs beside the event: the project's install command, the kit's folder and the
 * tools only fail-open Policies run for.
 */
export interface MissingBinGuard {
  readonly folder: string;
  readonly install: string;
  readonly unguarded: readonly string[];
}

/**
 * What a hook does when the bundled bin is not there, given the project's install command and the kit's folder as the
 * hook entries name it (empty when they name a bin outside a package of the kit). Most events print {@link notBuiltNote} and let the session go
 * on, since nothing is guarded there. `PreToolUse` fails closed instead, so a deleted or unbuilt bin does not switch
 * the guards off: it blocks every call but the install and the build that restore the bin
 * ({@link RESTORE_ONLY_PROGRAM}), which a fresh checkout needs to run, and the calls of the `unguarded` tools, which
 * only fail-open Policies run for, and fails closed (`|| exit 2`) when Node cannot start either.
 */
export const missingBinStep = (event: HookEvent, { folder, install, unguarded }: MissingBinGuard) => {
  if (event !== 'PreToolUse') {
    return `{ echo "${notBuiltNote(install)}"; exit 0; }`;
  }

  const manager = pipe(install, String.split(' '), Array.headNonEmpty);
  const tools = Array.isReadonlyArrayNonEmpty(unguarded) ? ` "${Array.join(unguarded, ',')}"` : '';

  return `{ node -e '${RESTORE_ONLY_PROGRAM}' "${install}" "${manager}" "${KIT_NAME}" "${folder}"${tools} || exit 2; exit 0; }`;
};
