import { Array, Option, pipe, String } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { MAKE } from '../../shared/lib/child-process-options.ts';
import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { staticString } from '../../shared/lib/static-name.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';
import { constInitializer } from '../../shared/lib/variable-bindings.ts';

/**
 * The programs only the git package starts: git, and GitHub's command line.
 */
const PROGRAMS = ['git', 'gh'];

/**
 * The program a node names, when it is one of {@link PROGRAMS}: a string written out, or a name a `const` of this file
 * binds to one (`const GH = 'gh'`).
 */
const programOf = (sourceCode: SourceCode, node: ESTree.Node): Option.Option<string> => {
  const written = unwrapSyntax(node);

  const text =
    written.type === 'Identifier'
      ? pipe(
          resolveVariable(sourceCode, written),
          Option.flatMap(constInitializer),
          Option.flatMap((initializer) => {
            return staticString(unwrapSyntax(initializer));
          }),
        )
      : staticString(written);

  return Option.filter(text, (name) => {
    return Array.contains(PROGRAMS, name);
  });
};

/**
 * The program a command line written as an array starts with (`['git', 'rev-parse', 'HEAD']`), when it is one of
 * {@link PROGRAMS}.
 */
const programOfArgv = (sourceCode: SourceCode, node: ESTree.Node): Option.Option<string> => {
  const written = unwrapSyntax(node);

  if (written.type !== 'ArrayExpression') {
    return Option.none();
  }

  return pipe(
    Array.head(written.elements),
    Option.flatMapNullishOr((element) => {
      return element;
    }),
    Option.flatMap((element) => {
      return programOf(sourceCode, element);
    }),
  );
};

/**
 * The program a call starts, as its arguments show it: a program name followed by its arguments written as an array
 * (`run('git', ['status'])`, `printed(spawner, 'gh', ['auth', 'token'])`), or a command line written as one array.
 */
const programOfArguments = (sourceCode: SourceCode, args: readonly ESTree.Node[]): Option.Option<string> => {
  return Array.findFirst(args, (argument, index) => {
    const named = Option.filter(programOf(sourceCode, argument), () => {
      return Option.exists(Array.get(args, index + 1), (next) => {
        return unwrapSyntax(next).type === 'ArrayExpression';
      });
    });

    return Option.orElse(named, () => {
      return programOfArgv(sourceCode, argument);
    });
  });
};

/**
 * Bans starting git or GitHub's command line (`gh`) anywhere but through `@microeinhundert/git`, which owns how both
 * run: no optional locks and no credential prompt, a deadline, the stop and the kill after it, the variables that
 * point git at another repository (`REDIRECTING_GIT`) and one tagged failure. Reported are a `ChildProcess.make` whose
 * program is `'git'` or `'gh'` (written out, through a `const` of the file, or as a template), and any call that
 * passes such a program followed by its arguments as an array, or a command line as an array that starts with one,
 * which is how a helper of the file's own starts a process.
 *
 * Code that reads commands rather than runs them (a shell parser, a classifier of command lines and their tests)
 * passes the same arrays: its package turns the rule off for those files, with that reason.
 */
export const noRawGitCommand = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect', 'effect/process');

    return {
      CallExpression: (node) => {
        const program = isReferenceTo(references, node.callee, MAKE) ? Option.flatMap(Array.head(node.arguments), (first) => programOf(context.sourceCode, first)) : programOfArguments(context.sourceCode, node.arguments);

        if (Option.isNone(program)) {
          return;
        }

        context.report({
          data: {
            program: program.value,
          },
          messageId: 'rawCommand',
          node,
        });
      },
      TaggedTemplateExpression: (node) => {
        if (!isReferenceTo(references, node.tag, MAKE)) {
          return;
        }

        const program = pipe(
          Array.head(node.quasi.quasis),
          Option.flatMapNullishOr((quasi) => {
            return quasi.value.cooked;
          }),
          Option.flatMap((text) => {
            return Array.head(String.split(String.trim(text), ' '));
          }),
          Option.filter((name) => {
            return Array.contains(PROGRAMS, name);
          }),
        );

        if (Option.isNone(program)) {
          return;
        }

        context.report({
          data: {
            program: program.value,
          },
          messageId: 'rawCommand',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Ban starting git or gh anywhere but through `@microeinhundert/git`, which owns how both run.',
    },
    messages: {
      rawCommand:
        'Run `{{program}}` through `@microeinhundert/git` (`gitRun`, `gitStdout`, `gitRead`, `gitFind`, `gitRunWithin` or a typed read such as `headCommit` and `isIgnored`; `ghRun` for GitHub’s command line; `git` of `@microeinhundert/git/testing` in a test), which sets its environment, its deadline and its failure, not as a process of your own.',
    },
    type: 'problem',
  },
});
