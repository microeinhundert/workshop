import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Match, Option, pipe, Predicate, Record, String, Struct } from 'effect';

import type { Wrapper } from '#src/features/invocation/model/invocation.ts';
import { takeWrapper, type Unwrapped } from '#src/features/invocation/model/unwrapped.ts';
import { programName } from '#src/features/invocation/model/word-value.ts';
import { dashOptions, hasOption, isClusterWithValue, optionCount, optionValue } from '#src/features/invocation/model/wrapper-options.ts';

/**
 * How a prefix wrapper reads its words before the command it runs: the options that take the next word as their
 * value, how many operands come before the command (the duration of `timeout`, the host of `ssh`), whether
 * `NAME=value` words set the command's environment, whether it runs the rest as a command or joins it into a
 * script, whether an option of it splits a string into the command it runs (`env -S`), the options that name the
 * command's folder (`env -C`, `sudo -D`), and whether it runs its command through a shell (`parallel`).
 */
interface PrefixRule {
  readonly assignments: boolean;
  readonly chdirOptions: readonly string[];
  readonly operands: number;
  readonly runs: 'command' | 'script';
  readonly shellWord: boolean;
  readonly splits: boolean;
  readonly valueOptions: readonly string[];
}

/**
 * The rule of a wrapper that runs the rest of its words as a command.
 */
const commandRule = (valueOptions: readonly string[], operands = 0): PrefixRule => {
  return {
    assignments: false,
    chdirOptions: [],
    operands,
    runs: 'command',
    shellWord: false,
    splits: false,
    valueOptions,
  };
};

/**
 * The rule of a wrapper that runs the rest of its words as a command, with `NAME=value` words before it.
 */
const assigningRule = (valueOptions: readonly string[], chdirOptions: readonly string[]): PrefixRule => {
  return {
    ...commandRule(valueOptions),
    assignments: true,
    chdirOptions,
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
 * The words of `parallel` that end the command it runs and start the arguments it gives it: `:::`, `::::`, `:::+`,
 * `::::+`.
 */
const PARALLEL_SOURCE = /^::::?\+?$/u;

/**
 * Whether a word of `parallel` starts the arguments it gives its command (`PARALLEL_SOURCE`).
 */
export const isParallelSource = (word: string) => {
  return PARALLEL_SOURCE.test(word);
};

/**
 * An option of `parallel` that runs its command on a remote host, in its separate or attached form.
 */
const REMOTE_OPTION = /^(?:-S|--sshlogin)(?:=?.+)?$/u;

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
    ...assigningRule(['-u', '--unset', '-C', '--chdir', ...SPLIT_STRING_OPTIONS], ['-C', '--chdir']),
    splits: true,
  },
  exec: commandRule(['-a']),
  ionice: commandRule(['-c', '--class', '-n', '--classdata', '-p', '--pid', '-P', '--pgid', '-u', '--uid']),
  nice: commandRule(['-n', '--adjustment']),
  nohup: commandRule([]),
  parallel: {
    ...commandRule(['-j', '--jobs', '-a', '--arg-file', '-n', '--max-args', '-N', '-L', '--max-lines', '-d', '--delimiter', '-I', '--replace', '-S', '--sshlogin', '--results', '--joblog', '-E', '-C', '--colsep', '-s', '--max-chars', '--timeout', '--retries']),
    shellWord: true,
  },
  setsid: commandRule([]),
  ssh: scriptRule(['-b', '-B', '-c', '-D', '-E', '-e', '-F', '-I', '-i', '-J', '-L', '-l', '-m', '-O', '-o', '-p', '-Q', '-R', '-S', '-W', '-w'], 1),
  stdbuf: commandRule(['-i', '--input', '-o', '--output', '-e', '--error']),
  strace: commandRule(['-a', '-b', '-e', '-E', '-I', '-o', '-O', '-p', '-P', '-s', '-S', '-u', '-U', '-X', '--output', '--trace', '--env']),
  sudo: assigningRule(['-C', '-D', '-g', '-h', '-p', '-R', '-r', '-T', '-t', '-U', '-u', '--chdir', '--group', '--host', '--prompt', '--role', '--type', '--user'], ['-D', '--chdir']),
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
 * Whether the words after a wrapper start with the value of one of its options, read as the command's own.
 */
export const leavesOptionValue = ({ argv }: Wrapper) => {
  const rule = pipe(
    Array.head(argv),
    Option.flatMap((word) => {
      return PREFIX_RULES.lookup(programName(word));
    }),
  );

  return Option.exists(rule, ({ valueOptions }) => {
    const options = dashOptions(valueOptions);

    return Array.some(Array.drop(argv, 1), (word) => {
      return isClusterWithValue(word, options);
    });
  });
};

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
const commandSettings = (unwrapped: Unwrapped, rule: PrefixRule, { assignments, options }: PrefixWords) => {
  return {
    chdir: Option.orElse(optionValue(options, rule.chdirOptions), () => {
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
 * The script a wrapper that runs its command through a shell runs (`parallel`, which joins its words and hands them to
 * a shell: `parallel 'python3 {}' ::: x.py`, `parallel cat x '|' python3 ::: y`): the words before its argument
 * sources, joined, or with no such words the arguments themselves, one command each (`parallel ::: 'git push'`); none
 * for another wrapper.
 */
const shellScript = (rule: PrefixRule, rest: readonly string[]) => {
  if (!rule.shellWord) {
    return Option.none();
  }

  const [command, sources] = Array.span(rest, Predicate.not(isParallelSource));

  const lines = Array.isReadonlyArrayNonEmpty(command) ? [Array.join(command, ' ')] : Array.filter(sources, Predicate.not(isParallelSource));

  return Option.liftPredicate(Array.join(lines, '\n'), String.isNonEmpty);
};

/**
 * Whether a wrapper's options send the command to a remote host: `parallel -S host`, `--sshlogin host`, `-Shost`,
 * `--sshlogin=host`.
 */
const sendsRemote = (options: readonly string[]) => {
  return Array.some(options, (option) => {
    return REMOTE_OPTION.test(option);
  });
};

/**
 * How a prefix wrapper's words read: its rule, its own words, and the words after them.
 */
interface PrefixReading {
  readonly rest: readonly string[];
  readonly rule: PrefixRule;
  readonly words: PrefixWords;
}

/**
 * A prefix wrapper taken off as one that runs a script: the string `env -S` splits, which runs in the folder and
 * environment the wrapper sets, or the command `parallel` hands a shell, which takes every word of it.
 */
const takeScript = (unwrapped: Unwrapped, { rest, rule, words }: PrefixReading) => {
  const split = Option.map(splitScript(rule, words, rest), (script) => {
    return takeWrapper(unwrapped, words.taken, {
      ...commandSettings(unwrapped, rule, words),
      argv: [script],
      runs: 'script',
    });
  });

  return Option.orElse(split, () => {
    return Option.map(shellScript(rule, rest), (script) => {
      return takeWrapper(unwrapped, unwrapped.argv.length, {
        argv: [script],
        remote: unwrapped.remote || sendsRemote(words.options),
        runs: 'script',
      });
    });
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

    const script = takeScript(unwrapped, {
      rest,
      rule,
      words,
    });

    if (Option.isSome(script)) {
      return script;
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
        return commandSettings(unwrapped, rule, words);
      }),
      Match.exhaustive,
    );

    return Option.some(takeWrapper(unwrapped, words.taken, settings));
  });
};
