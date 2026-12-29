import { Array } from 'effect';

import type { HookEvent } from '#src/features/hook/model/claude-code/hook-input-codec.ts';

/**
 * The Node program, an ES module, that a `SessionStart` hook of an npm project runs before the kit, given the project
 * root and the install that names it without the root (`npm ci --prefix`): it compares what the last install recorded
 * (`node_modules/.package-lock.json`) with the lockfile (`package-lock.json`), over the installed packages (the entries
 * below a `node_modules/`). An entry the lockfile lists that the record lacks (unless optional, which an install skips
 * on another platform), one whose version, source or link differs, or one the record holds that the lockfile no longer
 * lists, is stale: the program prints how many, the first three and the install that repairs them, and exits 3. It
 * exits 0 without a word when they match, and when the lockfile cannot be read. It lives in the settings, not in the
 * kit, so it judges also a checkout whose kit was built by the stale install. It does not run the install itself, which
 * takes minutes where a session start has 60 seconds, and beside another install or a root check gets killed for memory
 * (#1511) or empties `node_modules` under other agents (#1477). It holds no single quote, as the hook entries put it in
 * a single-quoted shell argument.
 */
const INSTALL_RECORD_PROGRAM = Array.join(
  [
    'import { readFileSync } from "node:fs";',
    'const [root,install]=process.argv.slice(1);',
    'const listed=(file)=>JSON.parse(readFileSync(root+"/"+file,"utf8")).packages??{};',
    'let lock={};',
    'try{lock=listed("package-lock.json");}catch{process.exit(0);}',
    'let record={};',
    'try{record=listed("node_modules/.package-lock.json");}catch{}',
    'const installed=(key)=>key.includes("node_modules/");',
    'const differs=(key)=>{const want=lock[key];const have=record[key];if(have===undefined){return want.optional!==true&&want.devOptional!==true;}return have.version!==want.version||have.resolved!==want.resolved||have.link!==want.link;};',
    'const stale=[...Object.keys(lock).filter((key)=>installed(key)&&differs(key)),...Object.keys(record).filter((key)=>installed(key)&&lock[key]===undefined)];',
    'if(stale.length===0){process.exit(0);}',
    'const repair=install+" "+(/^[A-Za-z0-9._/@=-]+$/.test(root)?root:"\\""+root+"\\"");',
    'process.stdout.write("The installed dependencies do not match package-lock.json ("+stale.length+" packages missing or different, such as "+stale.slice(0,3).join(", ")+"), so commands and harness-kit may fail with Cannot find package: run "+repair+" alone, from any folder, before anything else, once no other install or check runs in this checkout. harness-kit skipped its session-start checks.\\n");',
    'process.exit(3);',
  ],
  '',
);

/**
 * What the install check of a session start needs: whether the settings ask for it (an npm project's), the install
 * command and its option that names the folder to install, the folder the settings belong to as the hook entries name
 * it (`$CLAUDE_PROJECT_DIR`), and the Node program the hook entries run.
 */
interface InstallCheck {
  readonly checksInstall: boolean;
  readonly install: string;
  readonly root: string;
  readonly rootOption: string;
}

/**
 * What a hook runs before the kit for the given event: at a session start of settings that ask for it,
 * {@link INSTALL_RECORD_PROGRAM}, which prints the stale install and its repair and exits 3 when the install does not
 * match the lockfile, and then the hook ends there (`exit 0`), so the kit, which may fail to load the configuration in
 * that state, does not run, and a stale install never surfaces as a package the configuration cannot find. Any other
 * exit, Node's own failure to start included, goes on to the kit. Nothing for any other event.
 */
export const installCheckStep = (event: HookEvent, runtime: string, { checksInstall, install, root, rootOption }: InstallCheck) => {
  if (event !== 'SessionStart' || !checksInstall) {
    return '';
  }

  return `${runtime} --input-type=module -e '${INSTALL_RECORD_PROGRAM}' "${root}" "${install} ${rootOption}" || [ $? -ne 3 ] || exit 0; `;
};
