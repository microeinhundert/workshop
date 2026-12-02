import { invocations, liveText, type Location, parse, programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Option, pipe, Predicate, Record, Result, String } from 'effect';
import type { ChildProcess } from 'effect/process';

import type { HookDisableEnv } from '#src/features/protection/model/hook-bypass-options.ts';
import { configSetsHooksPath, environmentGivesHooksPath, exportsHooksPath, HOOKS_PATH, isHooksPathSetting } from '#src/features/protection/model/hooks-path.ts';
import { commandArgv, standardCommands } from '#src/shared/model/command-words.ts';
import { type GitInvocation, gitInvocation } from '#src/shared/model/git-invocation.ts';

/**
 * The git subcommands that run the repository's hooks, which `--no-verify` and a hooks path skip.
 */
export const HOOK_SUBCOMMANDS = ['am', 'commit', 'merge', 'push', 'rebase'];

/**
 * A short option cluster: `-` and letters (`-an`, `-mfinal`).
 */
const SHORT_CLUSTER = /^-([A-Za-z]+)$/u;

/**
 * The short options of `git commit` that take a value, attached or as the next word (`-m`, `-F`, `-c`, `-C`, `-t`), or
 * an optional attached one (`-u<mode>`, `-S<key id>`): the rest of a cluster after one is its value.
 */
const COMMIT_VALUE_LETTERS = ['m', 'F', 'c', 'C', 't', 'u', 'S'];

/**
 * Whether a short option cluster of `git commit` holds `-n`, its short `--no-verify` (`-n`, `-nm`, `-an`), before its
 * first option that takes a value, whose value the rest is (`-mfinal`, `-amfixing`).
 */
const commitClusterSkipsHooks = (word: string) => {
  return pipe(
    word,
    String.match(SHORT_CLUSTER),
    Option.flatMap((match) => {
      return Array.get(match, 1);
    }),
    Option.exists((letters) => {
      const options = Array.takeWhile(String.split(letters, ''), (letter) => {
        return !Array.contains(COMMIT_VALUE_LETTERS, letter);
      });

      return Array.contains(options, 'n');
    }),
  );
};

/**
 * What the hook-bypass judgement knows besides the command: the routes it refuses, the hook-disable variables that
 * apply in this working copy, and the environment the session started with.
 */
export interface BypassContext {
  readonly disableEnvs: readonly HookDisableEnv[];
  readonly environment: {
    readonly [name in string]: string;
  };
  readonly hooksPath: boolean;
  readonly noVerify: boolean;
}

/**
 * A route around the hooks a command takes: what it does, and the step that runs the command with the hooks on.
 */
export interface HookBypass {
  readonly fix: string;
  readonly route: string;
}

/**
 * The git invocation a command is, if it runs git.
 */
const gitOf = (command: ChildProcess.StandardCommand) => {
  const words = commandArgv(command);

  return pipe(
    Array.head(words),
    Option.filter((program) => {
      return programName(program) === 'git';
    }),
    Option.as(gitInvocation(Array.drop(words, 1))),
  );
};

/**
 * The arguments before a `--`, where options are.
 */
const optionWords = (args: readonly string[]) => {
  return Array.takeWhile(args, (arg) => {
    return arg !== '--';
  });
};

/**
 * The step that runs a git subcommand with its hooks on.
 */
const hooksOnFix = (subcommand: string) => {
  return Match.value(subcommand).pipe(
    Match.when('commit', Function.constant('Commit with the hooks on: git commit -m "<message>", and fix what the hooks report.')),
    Match.orElse(() => {
      return `Run git ${subcommand} with the hooks on, and fix what they report.`;
    }),
  );
};

/**
 * Whether a variable assignment, `NAME=value`, sets a hook-disable variable to its value.
 */
const assigns = (env: HookDisableEnv) => {
  return (word: string) => {
    return word === `${env.name}=${env.value}`;
  };
};

/**
 * A route a command line may take, and whether it does.
 */
interface CandidateRoute {
  readonly applies: boolean;
  readonly bypass: HookBypass;
}

/**
 * The routes of the candidates a command line takes.
 */
const takenRoutes = (candidates: readonly CandidateRoute[]) => {
  return Array.filterMap(candidates, ({ applies, bypass }) => {
    if (!applies) {
      return Result.failVoid;
    }

    return Result.succeed(bypass);
  });
};

/**
 * A git invocation that runs a hook-running subcommand, with that subcommand.
 */
interface HookRun {
  readonly git: GitInvocation;
  readonly subcommand: string;
}

/**
 * The hook-running git subcommand a command runs, if it runs one.
 */
const hookRunOf = (command: ChildProcess.StandardCommand) => {
  return Option.flatMap(gitOf(command), (git) => {
    return pipe(
      git.subcommand,
      Option.filter((name) => {
        return Array.contains(HOOK_SUBCOMMANDS, name);
      }),
      Option.map((subcommand): HookRun => {
        return {
          git,
          subcommand,
        };
      }),
    );
  });
};

/**
 * Whether an option word of a hook run skips its hooks: `--no-verify`, or a short cluster holding `-n` on a commit.
 */
const skipsHooks = (subcommand: string) => {
  return (word: string) => {
    return Match.value(word).pipe(
      Match.when('--no-verify', Function.constTrue),
      Match.orElse(() => {
        return subcommand === 'commit' && commitClusterSkipsHooks(word);
      }),
    );
  };
};

/**
 * The routes one hook run takes around its hooks: `--no-verify` (and `-n` for a commit), a hooks path set with `-c` or
 * `--config-env`, and a hook-disable variable in its own environment.
 */
const hookRunBypasses = (command: ChildProcess.StandardCommand, run: HookRun, context: BypassContext) => {
  const { git, subcommand } = run;
  const env = Record.filter(command.options.env ?? {}, Predicate.isString);

  /**
   * A route of this hook run, cleared by running it with its hooks on.
   */
  const candidate = (applies: boolean, route: string): CandidateRoute => {
    return {
      applies,
      bypass: {
        fix: hooksOnFix(subcommand),
        route,
      },
    };
  };

  return takenRoutes([
    candidate(context.noVerify && Array.some(optionWords(git.args), skipsHooks(subcommand)), `git ${subcommand} --no-verify skips the hooks`),
    candidate(context.hooksPath && Array.some(git.configs, isHooksPathSetting), `git ${subcommand} with core.hooksPath set on its command line runs other hooks`),
    candidate(context.hooksPath && environmentGivesHooksPath(env), `git ${subcommand} with core.hooksPath set through GIT_CONFIG_KEY_<n> or GIT_CONFIG_PARAMETERS runs other hooks`),
    ...Array.map(context.disableEnvs, (disable) => {
      return candidate(Option.contains(Record.get(env, disable.name), disable.value), `${disable.name}=${disable.value} before git ${subcommand} turns its hooks off`);
    }),
  ]);
};

/**
 * The routes one command takes around its hooks, when it is a hook run.
 */
const invocationBypasses = (command: ChildProcess.StandardCommand, context: BypassContext) => {
  return Option.match(hookRunOf(command), {
    onNone: Function.constant(Array.empty<HookBypass>()),
    onSome: (run) => {
      return hookRunBypasses(command, run, context);
    },
  });
};

/**
 * Whether a command exports a hook-disable variable: `export … NAME=value …`.
 */
const exportsVariable = (command: ChildProcess.StandardCommand, env: HookDisableEnv) => {
  const words = commandArgv(command);

  return Option.contains(Array.head(words), 'export') && Array.some(Array.drop(words, 1), assigns(env));
};

/**
 * The routes a hook-disable variable gives a command line that runs a hook-running git subcommand: an `export` of it,
 * or its value in the session's environment.
 */
const disableEnvRoutes = (commands: readonly ChildProcess.StandardCommand[], context: BypassContext) => {
  return (env: HookDisableEnv): readonly CandidateRoute[] => {
    return [
      {
        applies: Array.some(commands, (command) => {
          return exportsVariable(command, env);
        }),
        bypass: {
          fix: `Leave ${env.name} unset and commit with the hooks on.`,
          route: `export ${env.name}=${env.value} in a command line that commits turns the hooks off`,
        },
      },
      {
        applies: Option.contains(Record.get(context.environment, env.name), env.value),
        bypass: {
          fix: `Run unset ${env.name} first (the session started with it set), then commit with the hooks on.`,
          route: `${env.name}=${env.value} in the session's environment turns the hooks off`,
        },
      },
    ];
  };
};

/**
 * The routes a command line that runs a hook-running git subcommand takes as a whole: setting core.hooksPath with `git
 * config`, exporting a hook-disable variable, or a hook-disable variable the session started with.
 */
const lineBypasses = (commands: readonly ChildProcess.StandardCommand[], context: BypassContext): readonly HookBypass[] => {
  const configRoute = {
    applies:
      context.hooksPath &&
      Array.some(commands, (command) => {
        return Option.exists(gitOf(command), configSetsHooksPath);
      }),
    bypass: {
      fix: 'Leave core.hooksPath to the repository (git config --unset core.hooksPath) and commit with the hooks on.',
      route: 'git config core.hooksPath in a command line that commits points git at other hooks',
    },
  };

  const exportRoute = {
    applies:
      context.hooksPath &&
      Array.some(commands, (command) => {
        return command.pipe(commandArgv, exportsHooksPath);
      }),
    bypass: {
      fix: 'Leave the GIT_CONFIG_* variables unset and commit with the hooks on.',
      route: 'an export of core.hooksPath through GIT_CONFIG_KEY_<n> or GIT_CONFIG_PARAMETERS in a command line that commits points git at other hooks',
    },
  };

  return takenRoutes([configRoute, exportRoute, ...Array.flatMap(context.disableEnvs, disableEnvRoutes(commands, context))]);
};

/**
 * Whether raw text mentions a route the configuration refuses.
 */
const mentionsRoute = (text: string, context: BypassContext) => {
  if (context.noVerify && pipe(text, String.includes('--no-verify'))) {
    return true;
  }

  return context.hooksPath && pipe(text, String.includes(HOOKS_PATH));
};

/**
 * Whether raw command text, which the parser could not read completely, mentions a hook-running git subcommand next to
 * a route around its hooks.
 */
const rawBypass = (raw: string, context: BypassContext) => {
  const text = String.toLowerCase(raw);

  const mentionsHookRun = Array.some(HOOK_SUBCOMMANDS, (subcommand) => {
    return pipe(text, String.includes(subcommand));
  });

  return mentionsHookRun && mentionsRoute(text, context);
};

/**
 * The route of raw text the parser could not read completely, which says so.
 */
const RAW_BYPASS: HookBypass = {
  fix: 'Write the command so the shell parser reads it completely (close every quote and substitution), and run git with the hooks on.',
  route: 'harness-kit could not parse the command completely and matched its raw text: it mentions a git command that runs hooks next to a route around them',
};

/**
 * The first route around the git hooks a Bash command takes, run from `location`: on a hook-running git invocation
 * (`commit`, `push`, `merge`, `rebase`, `am`), `--no-verify` (`-n` for a commit), `-c core.hooksPath=…` or a hook-disable
 * variable such as `HUSKY=0` before it; and in a line that runs one, `git config core.hooksPath <path>`, an `export` of a
 * hook-disable variable, or that variable in the session's environment. Text the parser cannot read completely is
 * matched as raw text (the text it runs as code, `liveText`), and the route says so.
 */
export const hookBypass = (command: string, location: Location, context: BypassContext): Option.Option<HookBypass> => {
  const result = parse(command);

  const commands = Array.flatMap(invocations(result.script, location), (invocation) => {
    return standardCommands(invocation.command);
  });

  const runsHooks = Array.some(commands, (run) => {
    return pipe(run, hookRunOf, Option.isSome);
  });

  const lineRoutes = runsHooks ? lineBypasses(commands, context) : [];

  const parsed = [
    ...Array.flatMap(commands, (run) => {
      return invocationBypasses(run, context);
    }),
    ...lineRoutes,
  ];

  return Option.orElse(Array.head(parsed), () => {
    return Option.as(
      Option.liftPredicate(result, (read) => {
        return Predicate.isTagged(read, 'Partial') && rawBypass(liveText(read), context);
      }),
      RAW_BYPASS,
    );
  });
};
