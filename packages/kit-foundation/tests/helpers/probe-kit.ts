import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, Record, Struct } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The stand-in of a probe kit, as a kit's `bin/<kit>.mjs` is: it hands the launcher the kit's name, build and failure
 * code.
 */
const STAND_IN = "import { launchKit } from './kit-launcher.mjs';\n\nawait launchKit({ build: '`npm run build`', failureExitCode: 3, name: 'probe' });\n";

/**
 * A bundle that answers with where it runs from and its arguments.
 */
export const BUNDLE = "process.stdout.write('bundle: ' + process.argv.slice(2).join(' ') + '\\n');\n";

/**
 * A bundle cut off half-way, as a build stopped half-way leaves it.
 */
export const CUT_OFF_BUNDLE = 'export const truncated = (';

/**
 * The probe kit's manifest and source, laid out as a kit is in its repository: the bin's source answers from a module
 * it imports by the kit's own name, which reaches `src/` only under the export condition the launcher adds.
 */
export const SOURCE = {
  // JSON as text, since the order of an export's conditions is what Node matches them in: `default` comes last.
  'package.json': '{"name":"probe-kit","type":"module","engines":{"node":">=26.0.0"},"exports":{".":{"microeinhundert-source":"./src/app/entry.ts","default":"./dist/entry.mjs"}}}\n',
  'src/app/bin.ts': "import { origin } from 'probe-kit';\n\nprocess.stdout.write(origin + ': ' + process.argv.slice(2).join(' ') + '\\n');\n",
  'src/app/entry.ts': "export const origin: string = 'source';\n",
};

/**
 * The manifest of the probe kit as it is published, without its source.
 */
export const PUBLISHED = {
  'package.json': '{"name":"probe-kit","type":"module","engines":{"node":">=26.0.0"}}\n',
};

/**
 * Texts by name: the files of a layout by path, or the variables of a run.
 */
export type Texts<Value> = { readonly [Key in string]: Value };

/**
 * The Node.js that runs the stand-in: its executable and its options.
 */
interface ProbeNode {
  readonly executable: string;
  readonly options: readonly string[];
}

/**
 * The Node.js that runs the suite.
 */
const CURRENT_NODE: ProbeNode = {
  executable: 'node',
  options: [],
};

/**
 * Lays out the probe kit with the given files, the launcher copied into its `bin/` beside the stand-in, and runs the
 * stand-in with `check` and the given variables, on the given Node.js.
 */
export const runProbeOn = Effect.fnUntraced(function* (node: ProbeNode, files: Texts<string>, env: Texts<string | undefined>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const launcher = path.resolve(import.meta.dirname, '../../src/app/kit-launcher.mjs');

  const root = yield* temporaryDirectory({
    ...files,
    'bin/probe.mjs': STAND_IN,
  });

  yield* fileSystem.copyFile(launcher, path.join(root, 'bin', 'kit-launcher.mjs'));

  return yield* runProcess(
    ChildProcess.make(node.executable, [...node.options, path.join(root, 'bin', 'probe.mjs'), 'check'], {
      cwd: root,
      // A run is told only what the case sets: the source variable of the shell that runs the suite is left out.
      env: Struct.assign(Record.fromEntries([['MICROEINHUNDERT_SOURCE', undefined]]), env),
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
});

/**
 * Runs the probe kit as {@link runProbeOn} does, on the Node.js that runs the suite.
 */
export const runProbe = (files: Texts<string>, env: Texts<string | undefined> = {}) => {
  return runProbeOn(CURRENT_NODE, files, env);
};
