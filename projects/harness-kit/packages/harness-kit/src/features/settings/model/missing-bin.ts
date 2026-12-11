import { Array, Option, pipe, Predicate, String } from 'effect';

import type { HookEvent } from '#src/features/hook/model/claude-code/hook-input-codec.ts';

/**
 * How the note a hook prints when the bin is not built ({@link notBuiltNote}) begins.
 */
export const NOT_BUILT = 'harness-kit is not built';

/**
 * The install that names the folder to install, as a hook entry writes it into a note: the install command, the option
 * that names the folder and the folder as the entry names it (`npm ci --prefix $CLAUDE_PROJECT_DIR`, which the shell
 * that echoes the note expands).
 */
const noteInstall = ({ install, root, rootOption }: Pick<MissingBinGuard, 'install' | 'root' | 'rootOption'>) => {
  return `${install} ${rootOption} ${root}`;
};

/**
 * What a hook prints, and then lets the session go on, when the bundled bin is not there: a checkout installed without
 * its build (the kit's `dist/` is built on install). It names the project's install aimed at the folder the settings
 * belong to, which works from any folder. Claude Code adds it to the context at a session start and a prompt.
 */
const notBuiltNote = (guard: Pick<MissingBinGuard, 'install' | 'root' | 'rootOption'>) => {
  return `${NOT_BUILT}, so its hooks do not run: install the dependencies with ${noteInstall(guard)}.`;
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
 * What names the commands that restore the kit: the project's install command, its package manager, the kit's folder,
 * which a build of the kit may name with `--prefix` (empty when no folder is known), and the project root with the
 * option of the install that names it (`--prefix`), each empty when not known.
 */
export interface RestoreCommands {
  readonly folder: string;
  readonly install: string;
  readonly manager: string;
  /**
   * The project root, absolute: the folder the install must install, whatever folder the command runs in.
   */
  readonly root: string;
  readonly rootOption: string;
}

/**
 * A Bash call to judge: its command, the folder it runs in, and how a path it names resolves against that folder.
 */
export interface RestoreCall {
  readonly command: string;
  readonly cwd: string;
  readonly resolve: (cwd: string, file: string) => string;
}

/**
 * A character outside letters, digits, spaces and `._/@=-`: shell syntax, so a command's words are not what runs.
 */
const SHELL_SYNTAX = /[^A-Za-z0-9 ._/@=-]/u;

/**
 * A path a command may name without quotes: letters, digits and `._/@=-` alone.
 */
const PLAIN_PATH = /^[A-Za-z0-9._/@=-]+$/u;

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
 * The install that names the project root, typed as a blocked call is told to type it: `npm ci --prefix /work/app`,
 * the root in double quotes where it holds more than letters, digits and `._/@=-`; the bare install where no root or
 * option is known.
 */
export const rootedInstall = ({ install, root, rootOption }: Pick<RestoreCommands, 'install' | 'root' | 'rootOption'>) => {
  if (String.isEmpty(root) || String.isEmpty(rootOption)) {
    return install;
  }

  const shown = PLAIN_PATH.test(root) ? root : `"${root}"`;

  return `${install} ${rootOption} ${shown}`;
};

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
 * Whether the project root is known, with the option of the install that names it.
 */
const namesRoot = ({ root, rootOption }: RestoreCommands) => {
  return String.isNonEmpty(root) && String.isNonEmpty(rootOption);
};

/**
 * Whether the call runs in the project root, or no root is known.
 */
const runsAtRoot = (call: RestoreCall, commands: RestoreCommands) => {
  if (!namesRoot(commands)) {
    return true;
  }

  return call.resolve(call.cwd, '.') === call.resolve(commands.root, '.');
};

/**
 * Whether words are, word for word, the install command, run in the project root ({@link runsAtRoot}).
 */
const isBareInstall = (call: RestoreCall, commands: RestoreCommands): Predicate.Predicate<readonly string[]> => {
  return (words) => {
    return WORDS_EQUIVALENCE(words, String.split(commands.install, ' ')) && runsAtRoot(call, commands);
  };
};

/**
 * Whether words are the install command and the option that names the folder to install, followed by a path that
 * resolves, against the call's folder, to the project root.
 */
const isRootedInstall = (call: RestoreCall, commands: RestoreCommands): Predicate.Predicate<readonly string[]> => {
  return (words) => {
    if (!namesRoot(commands)) {
      return false;
    }

    const [head, target] = Array.splitAt(words, words.length - 1);

    return (
      WORDS_EQUIVALENCE(head, String.split(`${commands.install} ${commands.rootOption}`, ' ')) &&
      Option.exists(Array.head(target), (folder) => {
        return call.resolve(call.cwd, folder) === call.resolve(commands.root, '.');
      })
    );
  };
};

/**
 * Whether a command is, as typed, the install that names the project root as {@link rootedInstall} spells it: for a
 * root that holds more than letters, digits and `._/@=-`, in double quotes, which no plain command can name.
 */
const isTypedRepair = (call: RestoreCall, commands: RestoreCommands) => {
  return namesRoot(commands) && String.trim(call.command) === rootedInstall(commands);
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
 * Whether a Bash call, as {@link RESTORE_ONLY_PROGRAM} judges it, is one that restores the kit: the install that names
 * the project root as {@link rootedInstall} spells it, or a command that holds nothing but letters, digits, spaces and
 * `._/@=-` (no shell syntax, so its words are what runs) and is, word for word, the install command run in the project
 * root, the install command with the option that names the folder to install and a path that resolves to the project
 * root, or the package manager's `run build` of the kit (`-s` or `--silent` allowed): `-w`, `--workspace` or `--filter`
 * with the kit's name, or `--prefix` with the kit's folder, each also in the `=` form. Where no root is known, the bare
 * install passes from any folder. The broken configuration's Policy judges by it too, with the kit's default folder
 * (`KIT_PACKAGE`) since it cannot read the configuration's `hookBin`; the tests of both hold the two to the same
 * commands for that folder.
 */
export const isRestoreCommand = (call: RestoreCall, commands: RestoreCommands) => {
  const restores = pipe(isBareInstall(call, commands), Predicate.or(isRootedInstall(call, commands)), Predicate.or(isKitBuild(commands.manager, commands.folder)));

  return isTypedRepair(call, commands) || Option.exists(plainWords(call.command), restores);
};

/**
 * The Node program a `PreToolUse` hook runs when the bundled bin is not there, one line without a single quote, given
 * the project's install command, its package manager, the kit's package name, the kit's folder, the comma-separated
 * tools no fail-closed Policy runs for (empty for none), the option of the install that names the folder to install and
 * the project root as its arguments. It reads the call from standard input and exits 0, letting it run, for a call of
 * one of those tools, which no guard would judge anyway, and for a Bash call that restores the kit as
 * {@link isRestoreCommand} judges it, against the folder the call names as its `cwd` (else the hook's own). Every
 * other call is told why on standard error (`harness-kit is not built, so its guards cannot judge this call, which is
 * blocked: …`), with the install that names the project root, and exits 2, which blocks it. It needs nothing but Node.
 */
const RESTORE_ONLY_PROGRAM = Array.join(
  [
    'let input="";',
    'process.stdin.setEncoding("utf8").on("data",(chunk)=>{input+=chunk;}).on("end",()=>{',
    'const path=require("node:path");',
    'const [install,manager,name,folder,unguarded="",option="",root=""]=process.argv.slice(1);',
    'let command="";',
    'let tool="";',
    'let cwd=process.cwd();',
    'try{const call=JSON.parse(input);tool=String(call.tool_name);if(typeof call.cwd==="string"&&call.cwd!==""){cwd=call.cwd;}if(tool==="Bash"){command=String(call.tool_input.command);}}catch{}',
    'if(tool!==""&&unguarded.split(",").includes(tool)){process.exit(0);}',
    'const plain=!/[^A-Za-z0-9 ._/@=-]/.test(command);',
    'const words=command.split(" ").filter((word)=>word!=="");',
    'const rest=words.slice(2).filter((word)=>word!=="-s"&&word!=="--silent");',
    'const tail=rest.slice(1);',
    'const targets=[["-w",name],["--workspace",name],["--filter",name],["--prefix",folder]].filter(([,value])=>value!=="");',
    'const targeted=(tail.length===2&&targets.some(([option,value])=>tail[0]===option&&tail[1]===value))||(tail.length===1&&targets.some(([option,value])=>tail[0]===option+"="+value));',
    'const builds=words[0]===manager&&words[1]==="run"&&rest[0]==="build"&&targeted;',
    'const rooted=option!==""&&root!=="";',
    'const repair=rooted?install+" "+option+" "+(/^[A-Za-z0-9._/@=-]+$/.test(root)?root:"\\""+root+"\\""):install;',
    'const atRoot=!rooted||path.resolve(cwd)===path.resolve(root);',
    'const named=rooted&&words.length>0&&words.slice(0,-1).join(" ")===install+" "+option&&path.resolve(cwd,words[words.length-1])===path.resolve(root);',
    'const quoted=rooted&&!/^[A-Za-z0-9._/@=-]+$/.test(root)&&command.trim()===repair;',
    'if(quoted||(plain&&((words.join(" ")===install&&atRoot)||named||builds))){process.exit(0);}',
    'const why=rooted?" alone, with no cd, &&, pipe or redirection: it installs the whole project from any folder, while a bare "+install+" in a workspace folder may install that workspace alone and remove the kit.":" alone, from the project root, with no cd, &&, pipe or redirection.";',
    `process.stderr.write("${NOT_BUILT}, so its guards cannot judge this call, which is blocked: run "+repair+" (or "+manager+" run build -w "+name+")"+why+" The Read, Grep and Glob tools still work. ${WAIT_HINT}\\n");`,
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
 * kit's folder, the folder the settings belong to with the option of the install that names it, and the tools only
 * fail-open Policies run for.
 */
export interface MissingBinGuard {
  readonly folder: string;
  readonly install: string;
  /**
   * The folder the install command installs, when not the one the session works in (a plugin's).
   */
  readonly installFolder: Option.Option<string>;
  /**
   * The folder the settings belong to, as the hook entries name it (`$CLAUDE_PROJECT_DIR`).
   */
  readonly root: string;
  readonly rootOption: string;
  readonly runtime: string;
  readonly unguarded: readonly string[];
}

/**
 * What a hook does when the Node program it runs (`hookRuntime`) is not there, given the runtime as the hook entries
 * name it and the project's install aimed at the settings' folder. Most events print a note naming the runtime and the
 * install and let the session go on, since nothing is guarded there; `PreToolUse` fails closed, naming both on standard
 * error and exiting 2, which blocks the call.
 */
export const missingRuntimeStep = (event: HookEvent, guard: Pick<MissingBinGuard, 'install' | 'root' | 'rootOption' | 'runtime'>) => {
  if (event !== 'PreToolUse') {
    return `{ echo "harness-kit cannot run its hooks: its Node runtime ${guard.runtime} is missing, so install it, then run ${noteInstall(guard)}."; exit 0; }`;
  }

  return `{ echo "harness-kit cannot run its guards: its Node runtime ${guard.runtime} is missing, so install it, then run ${noteInstall(guard)}; this call is blocked." >&2; exit 2; }`;
};

/**
 * What a hook does when the bundled bin is not there, given the project's install command, the kit's folder as the
 * hook entries name it (empty when they name a bin outside a package of the kit) and the settings' folder. Most events
 * print {@link notBuiltNote} and let the session go on, since nothing is guarded there. `PreToolUse` fails closed
 * instead, so a deleted or unbuilt bin does not switch the guards off: it blocks every call but the install and the
 * build that restore the bin ({@link RESTORE_ONLY_PROGRAM}), which a fresh checkout needs to run, and the calls of the
 * `unguarded` tools, which only fail-open Policies run for, and fails closed (`|| exit 2`) when Node cannot start
 * either. Given an install folder (a plugin's), it runs {@link PLUGIN_RESTORE_ONLY_PROGRAM} instead, which lets through
 * only the install aimed at it.
 */
export const missingBinStep = (event: HookEvent, guard: MissingBinGuard) => {
  const { folder, install, installFolder, root, rootOption, runtime, unguarded } = guard;

  if (event !== 'PreToolUse') {
    return `{ echo "${notBuiltNote(guard)}"; exit 0; }`;
  }

  const manager = pipe(install, String.split(' '), Array.headNonEmpty);
  const tools = ` "${Array.join(unguarded, ',')}"`;

  return Option.match(installFolder, {
    onNone: () => {
      return `{ ${runtime} -e '${RESTORE_ONLY_PROGRAM}' "${install}" "${manager}" "${KIT_NAME}" "${folder}"${tools} "${rootOption}" "${root}" || exit 2; exit 0; }`;
    },
    onSome: (dir) => {
      return `{ ${runtime} -e '${PLUGIN_RESTORE_ONLY_PROGRAM}' "${install}" "${manager}" "${KIT_NAME}" "${folder}"${tools} "${dir}" || exit 2; exit 0; }`;
    },
  });
};
