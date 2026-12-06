import { type AnyRedirection, type Invocation, programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Option, Predicate, Result, Struct } from 'effect';

import { argvTargets } from '#src/features/protection/model/argv-writes.ts';
import type { WritingRedirection } from '#src/features/protection/model/redirection-targets.ts';
import { wrapperTargets } from '#src/features/protection/model/wrapper-outputs.ts';
import { isPattern, literalTexts, requireTextValue, requireWordValue, type ScopedLookup, type Unresolved } from '#src/features/protection/model/write-resolution.ts';
import { standardCommands } from '#src/shared/model/command-words.ts';

/**
 * A resolved write target: its text, and the folder its command runs in, when the walk knows it.
 */
export interface ResolvedTarget {
  readonly file: string;
  readonly folder: Option.Option<string>;
}

/**
 * A write a command names: its text as the command holds it, the form that writes it, whether it removes, and the
 * target it resolves to, or why it does not resolve.
 */
export interface NamedTarget {
  readonly form: string;
  readonly removal: boolean;
  readonly target: Result.Result<ResolvedTarget, string>;
  readonly text: string;
}

/**
 * A script of the line as the write targets in it are resolved.
 */
export interface TargetScope {
  /**
   * Whether a wrapper runs it in a shell of its own.
   */
  readonly derived: boolean;
  /**
   * The values its targets read.
   */
  readonly lookup: ScopedLookup;
  /**
   * Its redirections.
   */
  readonly redirections: readonly AnyRedirection[];
  /**
   * Whether it runs on a remote host.
   */
  readonly remote: boolean;
}

/**
 * The programs that change the shell's folder.
 */
const FOLDER_CHANGES = ['cd', 'popd', 'pushd'];

/**
 * Whether a wrapper runs the script of a remote host, `ssh host '…'`.
 */
const isRemoteWrapper = ({ argv, runs }: Invocation['wrappers'][number]) => {
  if (runs !== 'script') {
    return false;
  }

  return Option.exists(Array.head(argv), (first) => {
    return programName(first) === 'ssh';
  });
};

/**
 * Whether an invocation runs in a script a wrapper runs, in a shell of its own, and whether that is on a remote host.
 */
export const invocationPlace = ({ wrappers }: Invocation) => {
  return {
    derived: Array.some(wrappers, ({ runs }) => {
      return runs !== 'command';
    }),
    remote: Array.some(wrappers, isRemoteWrapper),
  };
};

/**
 * Why the program a command runs is not resolved: its name holds an expansion with no known value, or is a pattern.
 */
const programProblems = (program: string, resolved: Result.Result<string, string>): readonly Unresolved[] => {
  return Result.match(resolved, {
    onFailure: (why) => {
      return [
        {
          text: program,
          why: `the program it runs is not known: ${why}`,
        },
      ];
    },
    onSuccess: (name) => {
      if (!isPattern(name)) {
        return [];
      }

      return [
        {
          text: program,
          why: 'the program it runs is a pattern the shell expands',
        },
      ];
    },
  });
};

/**
 * Why a `cd`, `pushd` or `popd` goes to a folder the guards cannot tell, for each operand that does not resolve.
 */
const folderProblems = (program: string, args: readonly string[], resolve: (text: string) => Result.Result<string, string>) => {
  if (!Array.contains(FOLDER_CHANGES, programName(program))) {
    return [];
  }

  return Array.filterMap(args, (arg) => {
    return Result.match(resolve(arg), {
      onFailure: (why) => {
        return Result.succeed(`\`${program} ${arg}\` goes to a folder harness-kit cannot tell (${why})`);
      },
      onSuccess: Function.constant(Result.failVoid),
    });
  });
};

/**
 * The target a command's argument resolves to, with the path it names from the command's folder.
 */
const requireArgumentTarget = (resolved: Result.Result<string, string>, folder: Option.Option<string>) => {
  return Result.map(resolved, (file): ResolvedTarget => {
    return {
      file,
      folder,
    };
  });
};

/**
 * The writes the commands of an invocation name, each resolved where it can be, the unresolved programs it runs and the
 * folders it goes to that the guards cannot tell. A derived script's commands read only the trusted variables, and a
 * text its own words quote (`literalTexts`) is read as it is.
 */
export const invocationTargets = (outer: ScopedLookup, trustedOnly: ScopedLookup) => {
  return (invocation: Invocation) => {
    const lookup = invocationPlace(invocation).derived ? trustedOnly : outer;
    const literals = literalTexts(invocation.words);

    /**
     * What a text of the invocation resolves to, read at the invocation's offset: a text its words quote (`literals`),
     * which the shell passes on as it is, resolves to itself.
     */
    const requireValue = (text: string) => {
      if (Array.contains(literals, text)) {
        return Result.succeed(text);
      }

      return requireTextValue(text, lookup, invocation.segment.start);
    };

    return Array.map(standardCommands(invocation.command), (command) => {
      const args = Array.filter(command.args, Predicate.isString);
      const folder = Option.fromUndefinedOr(command.options.cwd);

      return {
        folderDoubts: folderProblems(command.command, args, requireValue),
        programs: programProblems(command.command, requireValue(command.command)),
        targets: Array.map([...argvTargets(command.command, args), ...wrapperTargets(invocation.wrappers)], ({ file, form, removal }): NamedTarget => {
          return {
            form,
            removal,
            target: requireArgumentTarget(requireValue(file), folder),
            text: `${form} ${file}`,
          };
        }),
      };
    });
  };
};

/**
 * Whether a redirection's target is a process substitution alone (`> >(…)`), a pipe, which writes no file.
 */
const ontoProcess = ({ redirection }: WritingRedirection) => {
  return Predicate.isTupleOf(redirection.target.parts, 1) && Predicate.isTagged(redirection.target.parts[0], 'ProcessSubstitution');
};

/**
 * The lookup a redirection's target reads: its script's, the trusted variables alone in a derived script or one no
 * scope holds.
 */
const redirectionLookup = (scope: Option.Option<TargetScope>, trustedOnly: ScopedLookup) => {
  const own = Option.filter(scope, ({ derived }) => {
    return !derived;
  });

  return Option.match(own, {
    onNone: Function.constant(trustedOnly),
    onSome: Struct.get('lookup'),
  });
};

/**
 * The writes the redirections of a line name, each resolved in the scope of the script that holds it; one on a remote
 * host and one onto a process substitution write no file here.
 */
export const redirectionTargets = (redirections: readonly WritingRedirection[], scopes: readonly TargetScope[], trustedOnly: ScopedLookup): readonly NamedTarget[] => {
  return Array.filterMap(redirections, (found) => {
    const scope = Array.findFirst(scopes, ({ redirections: own }) => {
      return Array.some(own, (candidate) => {
        return candidate === found.redirection;
      });
    });

    if (ontoProcess(found) || Option.exists(scope, Struct.get('remote'))) {
      return Result.failVoid;
    }

    return Result.succeed({
      form: found.form,
      removal: false,
      target: Result.map(requireWordValue(found.redirection.target, redirectionLookup(scope, trustedOnly)), (file) => {
        return {
          file,
          folder: found.folder,
        };
      }),
      text: `${found.redirection.operator} ${found.target}`,
    });
  });
};
