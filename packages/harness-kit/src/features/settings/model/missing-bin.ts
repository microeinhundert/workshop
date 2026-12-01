import { Array, pipe, String } from 'effect';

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
 * The Node program a `PreToolUse` hook runs when the bundled bin is not there, one line without a single quote, given
 * the project's install command and its package manager as its arguments: it reads the call from standard input and
 * exits 0, letting it run, only for a Bash call whose whole command is the install command or the package manager's
 * `run build` (`-s` and `--silent` aside), alone or with one `--prefix`, `-w`, `--workspace` or `--filter` and its value
 * (`npm run -s build --prefix packages/harness-kit`), the two commands that restore the bin; for every other call it
 * says so on standard error (`harness-kit is not built, so its guards cannot judge this call, which is blocked: …`) and
 * exits 2, which blocks it. It needs nothing but Node.
 */
const RESTORE_ONLY_PROGRAM = Array.join(
  [
    'let input="";',
    'process.stdin.setEncoding("utf8").on("data",(chunk)=>{input+=chunk;}).on("end",()=>{',
    'const [install,manager]=process.argv.slice(1);',
    'let command="";',
    'try{const call=JSON.parse(input);if(call.tool_name==="Bash"){command=String(call.tool_input.command);}}catch{}',
    'const words=command.split(" ").filter((word)=>word!=="");',
    'const rest=words.slice(2).filter((word)=>word!=="-s"&&word!=="--silent");',
    'const options=rest.slice(1);',
    'const targets=["--prefix","-w","--workspace","--filter"];',
    'const targeted=options.length===0||(options.length===2&&targets.includes(options[0]))||(options.length===1&&targets.some((option)=>options[0].startsWith(option+"=")));',
    'const builds=words[0]===manager&&words[1]==="run"&&rest[0]==="build"&&targeted;',
    'if(words.join(" ")===install||builds){process.exit(0);}',
    `process.stderr.write("${NOT_BUILT}, so its guards cannot judge this call, which is blocked: install the dependencies with "+install+" (or build the kit with "+manager+" run build), which runs.\\n");`,
    'process.exit(2);',
    '});',
  ],
  '',
);

/**
 * What a hook does when the bundled bin is not there, given the project's install command. Most events print {@link notBuiltNote} and let the session go
 * on, since nothing is guarded there. `PreToolUse` fails closed instead, so a deleted or unbuilt bin does not switch
 * the guards off: it blocks every call but the install and the build that restore the bin
 * ({@link RESTORE_ONLY_PROGRAM}), which a fresh checkout needs to run, and fails closed (`|| exit 2`) when Node cannot
 * start either.
 */
export const missingBinStep = (install: string, event: HookEvent) => {
  if (event !== 'PreToolUse') {
    return `{ echo "${notBuiltNote(install)}"; exit 0; }`;
  }

  const manager = pipe(install, String.split(' '), Array.headNonEmpty);

  return `{ node -e '${RESTORE_ONLY_PROGRAM}' "${install}" "${manager}" || exit 2; exit 0; }`;
};
