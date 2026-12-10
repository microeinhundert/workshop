import { Array, Option, pipe, Predicate, String } from 'effect';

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
 * What a blocked call is told after the commands that restore the bin: an install or a build that is running empties
 * `node_modules` or `dist/` until it ends (an `npm ci` of another agent in the same checkout does), so the bin is
 * missing meanwhile and a retry after it ends passes. It holds no single or double quote, since the programs put it in
 * a double-quoted string inside a single-quoted shell argument.
 */
const WAIT_HINT = 'If an install or a build is running (in this checkout, by another agent too), it is the cause: wait for it to finish and retry, and this call will pass once the bin is back.';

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
 * Whether a command holds shell syntax ({@link SHELL_SYNTAX}).
 */
const holdsShellSyntax: Predicate.Predicate<string> = (command) => {
  return SHELL_SYNTAX.test(command);
};

/**
 * The flags that silence a package manager's `run`, which a build of the kit may carry.
 */
const SILENT_FLAGS = ['-s', '--silent'];

/**
 * Tells two lists of words apart word by word.
 */
const WORDS_EQUIVALENCE = Array.makeEquivalence(String.Equivalence);

/**
 * The options that name the kit in a build of it, each with the value that names it: its package name, or its folder
 * when one is known.
 */
const kitTargets = (folder: string): readonly (readonly [string, string])[] => {
  return [
    ['-w', KIT_NAME],
    ['--workspace', KIT_NAME],
    ['--filter', KIT_NAME],
    ['--prefix', folder],
  ];
};

/**
 * The script and arguments a build of the kit may run with, after the package manager's `run`: `build` and one target
 * option with its value, apart (`build -w <name>`) or in the `=` form (`build --prefix=<folder>`), the folder only when
 * one is known.
 */
const kitBuilds = (folder: string) => {
  return pipe(
    kitTargets(folder),
    Array.filter(([, value]) => {
      return String.isNonEmpty(value);
    }),
    Array.flatMap(([option, value]): readonly (readonly string[])[] => {
      return [
        ['build', option, value],
        ['build', `${option}=${value}`],
      ];
    }),
  );
};

/**
 * The words of a command, split at its spaces; none for a command that holds shell syntax, whose words are not what
 * runs.
 */
const plainWords = (command: string) => {
  return pipe(
    Option.liftPredicate(command, Predicate.not(holdsShellSyntax)),
    Option.map((plain) => {
      return Array.filter(String.split(plain, ' '), String.isNonEmpty);
    }),
  );
};

/**
 * Whether words are, word for word, the install command.
 */
const isInstall = (install: string): Predicate.Predicate<readonly string[]> => {
  return (words) => {
    return WORDS_EQUIVALENCE(words, String.split(install, ' '));
  };
};

/**
 * Whether words are the package manager's `run` of a build of the kit ({@link kitBuilds}), `-s` and `--silent` allowed
 * anywhere after `run`.
 */
const isKitBuild = (manager: string, folder: string): Predicate.Predicate<readonly string[]> => {
  return (words) => {
    const [runner, script] = Array.splitAt(words, 2);

    return WORDS_EQUIVALENCE(runner, [manager, 'run']) && Array.containsWith(WORDS_EQUIVALENCE)(kitBuilds(folder), Array.difference(script, SILENT_FLAGS));
  };
};

/**
 * Whether a Bash command, as {@link RESTORE_ONLY_PROGRAM} judges it, is one that restores the kit: it holds nothing
 * but letters, digits, spaces and `._/@=-` (no shell syntax, so its words are what runs) and is, word for word, either
 * the install command or the package manager's `run build` of the kit (`-s` or `--silent` allowed): `-w`, `--workspace`
 * or `--filter` with the kit's name, or `--prefix` with the kit's folder, each also in the `=` form. The broken
 * configuration's Policy judges by it too, with the kit's default folder (`KIT_PACKAGE`) since it cannot read the
 * configuration's `hookBin`; the tests of both hold the two to the same commands for that folder.
 */
export const isRestoreCommand = (command: string, { folder, install, manager }: RestoreCommands) => {
  return Option.exists(plainWords(command), pipe(isInstall(install), Predicate.or(isKitBuild(manager, folder))));
};

/**
 * The Node program a `PreToolUse` hook runs when the bundled bin is not there, one line without a single quote, given
 * the project's install command, its package manager, the kit's package name, the kit's folder and, if any, the
 * comma-separated tools no fail-closed Policy runs for as its arguments. It reads the call from standard input and
 * exits 0, letting it run, for a call of one of those tools, which no guard would judge anyway, and for a Bash call
 * whose command holds nothing but letters, digits, spaces and `._/@=-` (no shell syntax, so its words are what runs)
 * and is, word for word, either the install command or the package manager's `run build` of the kit (`-s` or `--silent`
 * allowed): `-w`, `--workspace` or `--filter` with the kit's name, or `--prefix` with the kit's folder, each also in
 * the `=` form. Every other call is told why on standard error
 * (`harness-kit is not built, so its guards cannot judge this call, which is blocked: …`) and exits 2, which blocks it.
 * It needs nothing but Node.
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
    `process.stderr.write("${NOT_BUILT}, so its guards cannot judge this call, which is blocked: run "+install+" (or "+manager+" run build -w "+name+") alone, from the project root, with no cd, &&, pipe or redirection; the Read, Grep and Glob tools still work. ${WAIT_HINT}\\n");`,
    'process.exit(2);',
    '});',
  ],
  '',
);

/**
 * The program of {@link RESTORE_ONLY_PROGRAM} for a plugin, whose kit is installed in the plugin's folder while the
 * session works in another project: given that folder as a sixth argument after the same five, it lets through, beside
 * the calls of the `unguarded` tools, only the install aimed at it (`npm ci --prefix <folder>`, or
 * `--prefix=<folder>`), which it names when it blocks a call, and no build, since the kit's folder is relative to the
 * plugin's.
 */
const PLUGIN_RESTORE_ONLY_PROGRAM = Array.join(
  [
    'let input="";',
    'process.stdin.setEncoding("utf8").on("data",(chunk)=>{input+=chunk;}).on("end",()=>{',
    'const [install,,,,unguarded="",dir=""]=process.argv.slice(1);',
    'let command="";',
    'let tool="";',
    'try{const call=JSON.parse(input);tool=String(call.tool_name);if(tool==="Bash"){command=String(call.tool_input.command);}}catch{}',
    'if(tool!==""&&unguarded.split(",").includes(tool)){process.exit(0);}',
    'const plain=!/[^A-Za-z0-9 ._/@=-]/.test(command);',
    'const words=command.split(" ").filter((word)=>word!=="");',
    'const local=install+" --prefix "+dir;',
    'if(plain&&dir!==""&&[local,install+" --prefix="+dir].includes(words.join(" "))){process.exit(0);}',
    `process.stderr.write("${NOT_BUILT}, so its guards cannot judge this call, which is blocked: run "+local+" alone, with no cd, &&, pipe or redirection; the Read, Grep and Glob tools still work. ${WAIT_HINT}\\n");`,
    'process.exit(2);',
    '});',
  ],
  '',
);

/**
 * What the step for a missing bin needs beside the event: the project's install command, the folder it installs, the
 * kit's folder and the tools only fail-open Policies run for.
 */
export interface MissingBinGuard {
  readonly folder: string;
  readonly install: string;
  /**
   * The folder the install command installs, when not the one the session works in (a plugin's).
   */
  readonly installFolder: Option.Option<string>;
  readonly runtime: string;
  readonly unguarded: readonly string[];
}

/**
 * What a hook does when the Node program it runs (`hookRuntime`) is not there, given the runtime as the hook entries
 * name it and the project's install command. Most events print a note naming the runtime and the install command and
 * let the session go on, since nothing is guarded there; `PreToolUse` fails closed, naming both on standard error and
 * exiting 2, which blocks the call.
 */
export const missingRuntimeStep = (event: HookEvent, { install, runtime }: Pick<MissingBinGuard, 'install' | 'runtime'>) => {
  if (event !== 'PreToolUse') {
    return `{ echo "harness-kit cannot run its hooks: its Node runtime ${runtime} is missing, so install it, then run ${install}."; exit 0; }`;
  }

  return `{ echo "harness-kit cannot run its guards: its Node runtime ${runtime} is missing, so install it, then run ${install}; this call is blocked." >&2; exit 2; }`;
};

/**
 * What a hook does when the bundled bin is not there, given the project's install command and the kit's folder as the
 * hook entries name it (empty when they name a bin outside a package of the kit). Most events print
 * {@link notBuiltNote} and let the session go on, since nothing is guarded there. `PreToolUse` fails closed instead, so
 * a deleted or unbuilt bin does not switch the guards off: it blocks every call but the install and the build that
 * restore the bin ({@link RESTORE_ONLY_PROGRAM}), which a fresh checkout needs to run, and the calls of the `unguarded`
 * tools, which only fail-open Policies run for, and fails closed (`|| exit 2`) when Node cannot start either. Given an
 * install folder (a plugin's), it runs {@link PLUGIN_RESTORE_ONLY_PROGRAM} instead, which lets through only the install
 * aimed at it.
 */
export const missingBinStep = (event: HookEvent, { folder, install, installFolder, runtime, unguarded }: MissingBinGuard) => {
  if (event !== 'PreToolUse') {
    return `{ echo "${notBuiltNote(install)}"; exit 0; }`;
  }

  const manager = pipe(install, String.split(' '), Array.headNonEmpty);
  const tools = ` "${Array.join(unguarded, ',')}"`;

  return Option.match(installFolder, {
    onNone: () => {
      const projectTools = Array.isReadonlyArrayNonEmpty(unguarded) ? tools : '';

      return `{ ${runtime} -e '${RESTORE_ONLY_PROGRAM}' "${install}" "${manager}" "${KIT_NAME}" "${folder}"${projectTools} || exit 2; exit 0; }`;
    },
    onSome: (dir) => {
      return `{ ${runtime} -e '${PLUGIN_RESTORE_ONLY_PROGRAM}' "${install}" "${manager}" "${KIT_NAME}" "${folder}"${tools} "${dir}" || exit 2; exit 0; }`;
    },
  });
};
