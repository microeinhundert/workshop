import { allPipelines, type AnyRedirection, type CommandLineWalk, type Location, type Script } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Option, pipe, Predicate, Record, Result, String, Struct } from 'effect';

import { scriptProblems } from '#src/features/protection/model/code-constructs.ts';
import { evaluationKnown } from '#src/features/protection/model/evaluated-values.ts';
import { invocationProblems } from '#src/features/protection/model/fed-commands.ts';
import { hiddenCode, type ScriptEvaluation, scriptEvaluation, unknownEvaluations } from '#src/features/protection/model/hidden-code.ts';
import { type Binding, lineBindings } from '#src/features/protection/model/line-bindings.ts';
import type { Variables } from '#src/features/protection/model/line-variables.ts';
import type { FileWrite } from '#src/features/protection/model/protected-areas.ts';
import type { WritingRedirection } from '#src/features/protection/model/redirection-targets.ts';
import { isPattern, knownValues, resolvePath, type ScopedLookup, type Unresolved } from '#src/features/protection/model/write-resolution.ts';
import { invocationPlace, invocationTargets, type NamedTarget, redirectionTargets, type ResolvedTarget, type TargetScope } from '#src/features/protection/model/write-targets.ts';
import { standardCommands } from '#src/shared/model/command-words.ts';
import { braceAlternatives } from '#src/shared/model/glob-match.ts';

/**
 * What the guards make of a Bash command beyond the files its walk names: every path a write it can resolve may land
 * on (`resolved`, or `patterns` when the path is one the shell expands), what it cannot resolve (`unresolved`), and the
 * first command a script of the line hides in text bash evaluates (`hidden`).
 */
export interface LineResolution {
  readonly hidden: Option.Option<string>;
  readonly patterns: readonly FileWrite[];
  readonly resolved: readonly FileWrite[];
  readonly unresolved: readonly Unresolved[];
}

/**
 * A parsed command line as the guards read it: its syntax tree, its walk, the redirections of the walk that write and
 * the argument texts that read like an expansion but that the line quotes (`literalExpansionTexts`).
 */
export interface WalkedLine {
  readonly literals: readonly string[];
  readonly redirections: readonly WritingRedirection[];
  readonly script: Script;
  readonly walk: CommandLineWalk;
}

/**
 * A script of the line with what the guards read of it: its syntax tree and bindings, which evaluated variables it
 * gives, and how its write targets resolve (`TargetScope`).
 */
interface ScriptScope extends TargetScope {
  readonly bindings: readonly Binding[];
  readonly known: (name: string, offset: number) => boolean;
  readonly script: Script;
}

/**
 * A script of the line that runs on this host, with what it and each of its commands evaluate.
 */
interface EvaluatedScope extends ScriptScope {
  readonly evaluation: ScriptEvaluation;
}

/**
 * A script of the line before the guards read it: its tree and bindings, whether a wrapper runs it and whether on a
 * remote host.
 */
interface LineScript {
  readonly bindings: readonly Binding[];
  readonly derived: boolean;
  readonly remote: boolean;
  readonly script: Script;
}

/**
 * The redirections of every command of a script, its nested scripts included.
 */
const scriptRedirections = (script: Script): readonly AnyRedirection[] => {
  return Array.flatMap(allPipelines(script), ({ commands }) => {
    return Array.flatMap(commands, (command) => {
      if (Predicate.isTagged(command, 'FunctionDefinition')) {
        return [];
      }

      return command.redirections;
    });
  });
};

/**
 * A script of the line with its bindings, read once.
 */
const lineScript = (script: Script, derived: boolean, remote: boolean): LineScript => {
  return {
    bindings: lineBindings(script),
    derived,
    remote,
    script,
  };
};

/**
 * The scripts of a line, its own first, then those its wrappers run.
 */
const lineScripts = ({ script, walk }: WalkedLine): readonly LineScript[] => {
  return [
    lineScript(script, false, false),
    ...Array.map(walk.derived, ({ remote, script: own }) => {
      return lineScript(own, true, remote);
    }),
  ];
};

/**
 * The variables of the hook's environment that no script of the line binds, which every script may read.
 */
const trustedVariables = (environment: Variables, scripts: readonly LineScript[]) => {
  const bound = Array.flatMap(scripts, ({ bindings }) => {
    return Array.map(bindings, Struct.get('name'));
  });

  return Record.filter(environment, (_value, name) => {
    return !Array.contains(bound, name);
  });
};

/**
 * The scripts of a line, each with what the guards read of it. A derived script runs in a shell of its own, so its
 * write targets read only the trusted variables (`trustedOnly`).
 */
const scriptScopes = (scripts: readonly LineScript[], trusted: Variables, trustedOnly: ScopedLookup): readonly ScriptScope[] => {
  return Array.map(scripts, (entry): ScriptScope => {
    return {
      ...entry,
      known: evaluationKnown(entry.bindings, trusted),
      lookup: entry.derived ? trustedOnly : knownValues(entry.bindings, trusted),
      redirections: scriptRedirections(entry.script),
    };
  });
};

/**
 * The paths a relative target may land on from its command's folder and, since a `cd` before it may fail and leave the
 * shell where it was, from each folder the line runs commands in; none for a folder the guards cannot tell.
 */
const requireRelativeLandings = (file: string, folder: Option.Option<string>, folders: readonly string[]) => {
  return Result.map(Result.fromOption(folder, Function.constant('it runs in a folder harness-kit cannot tell, after a `cd` it cannot follow')), (own) => {
    return Array.map([own, ...folders], (from) => {
      return resolvePath(from, file);
    });
  });
};

/**
 * Every path a resolved write may land on, or why it may land anywhere: each alternative of its brace expansion
 * (`{.claude/settings.json,x}`), an absolute one as itself and a relative one from every folder it may run in. A
 * relative path after a `cd` the guards cannot follow, and an expansion of more alternatives than they read, land
 * anywhere.
 */
const requireLandingPaths = ({ file, folder }: ResolvedTarget, folders: readonly string[], folderDoubts: readonly string[]): Result.Result<readonly string[], string> => {
  const alternatives = Result.fromOption(braceAlternatives(file), Function.constant('its brace expansion names more paths than harness-kit reads'));

  return pipe(
    alternatives,
    Result.flatMap((texts) => {
      return Result.all(
        Array.map(texts, (text) => {
          if (pipe(text, String.startsWith('/'))) {
            return Result.succeed([resolvePath('/', text)]);
          }

          return Option.match(Array.head(folderDoubts), {
            onNone: () => {
              return requireRelativeLandings(text, folder, folders);
            },
            onSome: Result.fail,
          });
        }),
      );
    }),
    Result.map((paths) => {
      return Array.dedupe(Array.flatten(paths));
    }),
  );
};

/**
 * The writes a target resolves to, one for each path it may land on, or what the guards cannot resolve of it.
 */
const requirePlacedWrites = (folders: readonly string[], folderDoubts: readonly string[]) => {
  return ({ form, removal, target, text }: NamedTarget): Result.Result<readonly FileWrite[], Unresolved> => {
    const landed = Result.flatMap(target, (resolved) => {
      return requireLandingPaths(resolved, folders, folderDoubts);
    });

    return Result.match(landed, {
      onFailure: (why) => {
        return Result.fail({
          text,
          why,
        });
      },
      onSuccess: (paths) => {
        return Result.succeed(
          Array.map(paths, (path): FileWrite => {
            return {
              form,
              path,
              removal,
            };
          }),
        );
      },
    });
  };
};

/**
 * The variables the scripts of a line evaluate whose values the line does not give, as unresolved text.
 */
const evaluationProblems = (scopes: readonly EvaluatedScope[]) => {
  return Array.flatMap(scopes, ({ evaluation, known }) => {
    return Array.map(unknownEvaluations(evaluation, known), (name): Unresolved => {
      return {
        text: `$${name}`,
        why: 'bash evaluates its value (as arithmetic, a variable name, a prompt or code), and the line does not give it',
      };
    });
  });
};

/**
 * The folders the commands of a line run in, the line's own first.
 */
const lineFolders = (location: Location, commands: CommandLineWalk['invocations']) => {
  const folders = Array.flatMap(commands, ({ command }) => {
    return Array.filterMap(standardCommands(command), ({ options }) => {
      return Result.fromNullishOr(options.cwd, Function.constVoid);
    });
  });

  return Array.dedupe([location.cwd, ...folders]);
};

/**
 * The scripts of a line with what the guards read of each, the lookup of the line's own script, and that of the
 * variables every script may read.
 */
const lineScopes = (line: WalkedLine, location: Location) => {
  const scripts = lineScripts(line);
  const trusted = trustedVariables(location.environment, scripts);
  const trustedOnly = knownValues([], trusted);
  const scopes = scriptScopes(scripts, trusted, trustedOnly);

  return {
    outer: Option.match(Array.head(scopes), {
      onNone: Function.constant(trustedOnly),
      onSome: Struct.get('lookup'),
    }),
    scopes,
    trustedOnly,
  };
};

/**
 * What the scripts on this host run that the guards cannot read: unknown evaluated variables and code constructs.
 */
const scriptsProblems = (local: readonly EvaluatedScope[]) => {
  return [
    ...evaluationProblems(local),
    ...Array.flatMap(local, ({ bindings, script }) => {
      return scriptProblems(script, bindings);
    }),
  ];
};

/**
 * The scripts of a line that run on this host, each with what it evaluates, read once.
 */
const localScopes = (scopes: readonly (Pick<LineScript, 'remote'> & ScriptScope)[]) => {
  return Array.filterMap(scopes, (scope): Result.Result<EvaluatedScope, void> => {
    if (scope.remote) {
      return Result.failVoid;
    }

    return Result.succeed({
      ...scope,
      evaluation: scriptEvaluation(scope.script),
    });
  });
};

/**
 * What the guards make of a walked Bash command from `location` beyond the files the walk names: the paths its
 * resolved writes may land on, split into plain paths and patterns, what it writes or runs that they cannot resolve
 * (`write-resolution.ts`, `evaluated-values.ts`, `code-constructs.ts`), and the first command hidden in text a script
 * of it evaluates. Scripts and commands on a remote host write nothing here.
 */
export const lineResolution = (line: WalkedLine, location: Location): LineResolution => {
  const { outer, scopes, trustedOnly } = lineScopes(line, location);
  const local = localScopes(scopes);

  const invocations = Array.filter(line.walk.invocations, (invocation) => {
    return !invocationPlace(invocation).remote;
  });

  const commands = Array.flatMap(invocations, invocationTargets(outer, trustedOnly, line.literals));
  const targets = [...redirectionTargets(line.redirections, scopes, trustedOnly), ...Array.flatMap(commands, Struct.get('targets'))];
  const [placed, unplaced] = Array.separate(Array.map(targets, requirePlacedWrites(lineFolders(location, invocations), Array.flatMap(commands, Struct.get('folderDoubts')))));

  const [patterns, resolved] = Array.partition(Array.flatten(placed), (write) => {
    if (!isPattern(write.path)) {
      return Result.fail(write);
    }

    return Result.succeed(write);
  });

  return {
    hidden: Array.findFirst(local, ({ evaluation }) => {
      return hiddenCode(evaluation);
    }),
    patterns,
    resolved,
    unresolved: [...unplaced, ...Array.flatMap(commands, Struct.get('programs')), ...scriptsProblems(local), ...Array.flatMap(invocations, invocationProblems)],
  };
};
