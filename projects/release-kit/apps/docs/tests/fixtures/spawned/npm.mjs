// The `npm` an example's command finds first on its PATH: it answers the commands that would reach npmjs.com from
// `STAND_IN_NPM`, a JSON object from a command line to what npm prints, and leaves every other one to the real npm.
import { spawnSync } from 'node:child_process';
import { delimiter } from 'node:path';
import process from 'node:process';

/**
 * The commands that reach the registry, by their first word.
 */
const REMOTE = ['--version', 'dist-tag', 'publish', 'stage'];

/**
 * What the stand-in prints for a command line, and the code it exits with.
 *
 * @typedef {{ readonly exitCode?: number; readonly stderr?: string; readonly stdout?: string }} Answer
 */

/**
 * Whether a parsed text holds answers: the test encodes them, so an object is one of them.
 *
 * @param {unknown} value - The parsed text.
 * @returns {value is Partial<Record<string, Answer>>} Whether it holds answers.
 */
const isAnswers = (value) => {
  return typeof value === 'object' && value !== null;
};

/**
 * The answer the example has for a command line, if it has one.
 *
 * @param {string} line - The command line, without the word `npm`.
 */
const findAnswer = (line) => {
  /** @type {unknown} */
  const answers = JSON.parse(process.env.STAND_IN_NPM ?? '{}');

  if (!isAnswers(answers)) {
    return null;
  }

  return answers[line] ?? null;
};

/**
 * Runs the real npm, the next on the PATH, without a registry.
 *
 * @param {readonly string[]} args - Its arguments.
 */
const runNpm = (args) => {
  const [, ...folders] = (process.env.PATH ?? '').split(delimiter);

  const { status } = spawnSync('npm', args, {
    env: {
      ...process.env,
      npm_config_offline: 'true',
      PATH: folders.join(delimiter),
    },
    stdio: 'inherit',
  });

  return status ?? 1;
};

/**
 * Answers a command line and gives the code to exit with.
 *
 * @param {readonly string[]} args - The arguments after `npm`.
 */
const answer = (args) => {
  const line = args.join(' ');
  const kept = findAnswer(line);

  if (kept !== null) {
    process.stdout.write(kept.stdout ?? '');
    process.stderr.write(kept.stderr ?? '');

    return kept.exitCode ?? 0;
  }

  if (REMOTE.includes(args[0] ?? '')) {
    process.stderr.write(`The example has no answer for \`npm ${line}\`.\n`);

    return 1;
  }

  return runNpm(args);
};

process.exitCode = answer(process.argv.slice(2));
