import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Match, Option, pipe, Record, String, Struct } from 'effect';

import { takeWrapper, type Unwrapped } from '#src/features/invocation/model/unwrapped.ts';
import { dashOptions, hasOption, optionCount, optionValue } from '#src/features/invocation/model/wrapper-options.ts';

/**
 * How a prefix wrapper reads its words before the command it runs: the options that take the next word as their
 * value, how many operands come before the command (the duration of `timeout`, the host of `ssh`), whether
 * `NAME=value` words set the command's environment, whether it runs the rest as a command or joins it into a
 * script, and whether an option of it splits a string into the command it runs (`env -S`).
 */
interface PrefixRule {
  readonly assignments: boolean;
  readonly operands: number;
  readonly runs: 'command' | 'script';
  readonly splits: boolean;
  readonly valueOptions: readonly string[];
}

/**
 * The rule of a wrapper that runs the rest of its words as a command.
 */
const commandRule = (valueOptions: readonly string[], operands = 0): PrefixRule => {
  return {
    assignments: false,
    operands,
    runs: 'command',
    splits: false,
    valueOptions,
  };
};

/**
 * The rule of a wrapper that runs the rest of its words as a command, with `NAME=value` words before it.
 */
const assigningRule = (valueOptions: readonly string[]): PrefixRule => {
  return {
    ...commandRule(valueOptions),
    assignments: true,
  };
};

/**
 * The rule of a wrapper that joins the rest of its words into a script.
 */
const scriptRule = (valueOptions: readonly string[], operands = 0): PrefixRule => {
  return {
    ...commandRule(valueOptions, operands),
    runs: 'script',
  };
};

/**
 * The options of `env` that split their value into the words of the command it runs (`env -S 'git push'`).
 */
const SPLIT_STRING_OPTIONS: readonly string[] = ['-S', '--split-string'];

/**
 * The attached forms of the options of `env` that split their value: `-S'git push'`, `--split-string='git push'`.
 */
const ATTACHED_SPLIT_STRING = /^(?:-S|--split-string=)([\s\S]+)$/u;

/**
 * The prefix wrappers, by program name.
 */
const PREFIX_RULES = LookupTable.make({
  busybox: commandRule([]),
  chrt: commandRule(['-T', '-P', '-D', '--sched-runtime', '--sched-period', '--sched-deadline'], 1),
  command: commandRule([]),
  coproc: commandRule([]),
  doas: commandRule(['-u', '-C']),
  env: {
    ...assigningRule(['-u', '--unset', '-C', '--chdir', ...SPLIT_STRING_OPTIONS]),
    splits: true,
  },
  exec: commandRule(['-a']),
  ionice: commandRule(['-c', '--class', '-n', '--classdata', '-p', '--pid', '-P', '--pgid', '-u', '--uid']),
  nice: commandRule(['-n', '--adjustment']),
  nohup: commandRule([]),
  parallel: commandRule([
    '-j',
    '--jobs',
    '-a',
    '--arg-file',
    '-n',
    '--max-args',
    '-N',
    '-L',
    '--max-lines',
    '-d',
    '--delimiter',
    '-I',
    '--replace',
    '-S',
    '--sshlogin',
    '--results',
    '--joblog',
    '-E',
    '-C',
    '--colsep',
    '-s',
    '--max-chars',
    '--timeout',
    '--retries',
  ]),
  setsid: commandRule([]),
  ssh: scriptRule(['-b', '-B', '-c', '-D', '-E', '-e', '-F', '-I', '-i', '-J', '-L', '-l', '-m', '-O', '-o', '-p', '-Q', '-R', '-S', '-W', '-w'], 1),
  stdbuf: commandRule(['-i', '--input', '-o', '--output', '-e', '--error']),
  strace: commandRule(['-a', '-b', '-e', '-E', '-I', '-o', '-O', '-p', '-P', '-s', '-S', '-u', '-U', '-X', '--output', '--trace', '--env']),
  sudo: assigningRule(['-C', '-D', '-g', '-h', '-p', '-R', '-r', '-T', '-t', '-U', '-u', '--chdir', '--group', '--host', '--prompt', '--role', '--type', '--user']),
  taskset: commandRule([], 1),
  time: commandRule(['-f', '-o', '--format', '--output']),
  timeout: commandRule(['-k', '-s', '--kill-after', '--signal'], 1),
  watch: scriptRule(['-n', '--interval', '-d', '--differences', '-q', '--equexit']),
  xargs: commandRule(['-a', '-d', '-E', '-I', '-L', '-n', '-P', '-s', '--arg-file', '--delimiter', '--max-args', '--max-chars', '--max-lines', '--max-procs', '--replace']),
});

/**
 * The options of `command` that look a program up instead of running it.
 */
const LOOKUP_OPTIONS: readonly string[] = ['-v', '-V'];

/**
 * The options of `env` and `sudo` that change the command's folder.
 */
const CHDIR_OPTIONS: readonly string[] = ['-C', '-D', '--chdir'];

/**
 * The options of `env` that start the command with an empty environment.
 */
const EMPTY_ENVIRONMENT_OPTIONS: readonly string[] = ['-i', '-', '--ignore-environment'];

/**
 * A word that sets a variable of the command's environment: `NAME=value`.
 */
const ENVIRONMENT_ASSIGNMENT = /^([A-Za-z_]\w*)=([\s\S]*)$/u;

/**
 * The words of a prefix wrapper: its options, the `NAME=value` words after them, and how many words it takes before
 * the command it runs.
 */
interface PrefixWords {
  readonly assignments: readonly string[];
  readonly options: readonly string[];
  readonly taken: number;
}

/**
 * The environment `NAME=value` words set.
 */
const environmentOf = (assignments: readonly string[]) => {
  return Record.fromEntries(
    Array.map(assignments, (word): readonly [string, string] => {
      const match = ENVIRONMENT_ASSIGNMENT.exec(word);

      return [match?.[1] ?? '', match?.[2] ?? ''];
    }),
  );
};

/**
 * How a prefix wrapper's words split into its options, its assignments and the command it runs.
 */
const prefixWords = (argv: readonly string[], rule: PrefixRule): PrefixWords => {
  const words = Array.drop(argv, 1);
  const options = Array.take(words, optionCount(words, dashOptions(rule.valueOptions)));
  const afterOptions = Array.drop(words, options.length);

  const assignments = rule.assignments
    ? Array.takeWhile(afterOptions, (word) => {
        return ENVIRONMENT_ASSIGNMENT.test(word);
      })
    : [];

  return {
    assignments,
    options,
    taken: 1 + options.length + assignments.length + rule.operands,
  };
};

/**
 * What a prefix wrapper sets for the command it runs: the environment of its `NAME=value` words, whether it keeps the
 * inherited environment, and the folder its options name.
 */
const commandSettings = (unwrapped: Unwrapped, { assignments, options }: PrefixWords) => {
  return {
    chdir: Option.orElse(optionValue(options, CHDIR_OPTIONS), () => {
      return unwrapped.chdir;
    }),
    env: Struct.assign(unwrapped.env, environmentOf(assignments)),
    extendEnv: unwrapped.extendEnv && !hasOption(options, EMPTY_ENVIRONMENT_OPTIONS),
  };
};

/**
 * The script a wrapper that joins its words runs (`ssh host …`, `watch …`), on a remote host for `ssh`.
 */
const scriptSettings = (unwrapped: Unwrapped, program: string, rest: readonly string[]): Pick<Unwrapped, 'argv' | 'remote' | 'runs'> => {
  return {
    argv: [Array.join(rest, ' ')],
    remote: unwrapped.remote || program === 'ssh',
    runs: 'script',
  };
};

/**
 * The text of the last split string among a wrapper's options, in its separate or attached form.
 */
const splitString = (options: readonly string[]) => {
  const values = Array.map(options, (word, index) => {
    if (Array.contains(SPLIT_STRING_OPTIONS, word)) {
      return Array.get(options, index + 1);
    }

    return pipe(
      word,
      String.match(ATTACHED_SPLIT_STRING),
      Option.flatMap((match) => {
        return Array.get(match, 1);
      }),
    );
  });

  return Array.last(Array.getSomes(values));
};

/**
 * The script a wrapper that splits a string runs (`env -S 'git push'`): its split string followed by the words after
 * its options; none for a wrapper that splits none.
 */
const splitScript = (rule: PrefixRule, words: PrefixWords, rest: readonly string[]) => {
  if (!rule.splits) {
    return Option.none();
  }

  return Option.map(splitString(words.options), (script) => {
    return Array.join([script, ...words.assignments, ...rest], ' ');
  });
};

/**
 * The command after a prefix wrapper is taken off, or nothing when the program is no prefix wrapper or wraps no command
 * (`env` alone prints the environment, `command -v` looks a program up).
 */
export const takePrefix = (unwrapped: Unwrapped, program: string) => {
  return Option.flatMap(PREFIX_RULES.lookup(program), (rule) => {
    const words = prefixWords(unwrapped.argv, rule);
    const rest = Array.drop(unwrapped.argv, words.taken);
    const script = splitScript(rule, words, rest);

    if (Option.isSome(script)) {
      return Option.some(
        takeWrapper(unwrapped, words.taken, {
          ...commandSettings(unwrapped, words),
          argv: [script.value],
          runs: 'script',
        }),
      );
    }

    const looksUp = program === 'command' && hasOption(words.options, LOOKUP_OPTIONS);

    if (Array.isReadonlyArrayEmpty(rest) || looksUp) {
      return Option.none();
    }

    const settings = Match.value(rule.runs).pipe(
      Match.when('script', () => {
        return scriptSettings(unwrapped, program, rest);
      }),
      Match.when('command', () => {
        return commandSettings(unwrapped, words);
      }),
      Match.exhaustive,
    );

    return Option.some(takeWrapper(unwrapped, words.taken, settings));
  });
};
