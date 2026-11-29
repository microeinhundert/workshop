import { Array, Match, Option, pipe, type Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { modulePlace } from '../../shared/lib/component-files.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

/**
 * The suffix of the name of a module that declares failure classes.
 */
const FAILURES_SUFFIX = '-failures';

/**
 * The suffix a module of failure classes must not carry.
 */
const ERRORS_SUFFIX = '-errors';

/**
 * Whether a node is a class declaration.
 */
const isClassDeclaration = (node: ESTree.Node): node is ESTree.Class => {
  return node.type === 'ClassDeclaration';
};

/**
 * What a top-level statement declares: the declaration of an export, or the statement itself.
 */
const declaration = (statement: ESTree.Node): Option.Option<ESTree.Node> => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ExportNamedDeclaration', (exported): Option.Option<ESTree.Node> => {
      return Option.fromNullishOr(exported.declaration);
    }),
    Match.orElse((node): Option.Option<ESTree.Node> => {
      return Option.some(node);
    }),
  );
};

/**
 * The classes a top-level statement declares, exported or not.
 */
const declaredClasses = (statement: ESTree.Node): readonly ESTree.Class[] => {
  return pipe(declaration(statement), Option.filter(isClassDeclaration), Option.toArray);
};

/**
 * The constructors of a failure class: Effect's `Schema` and `Data` error classes, tagged or not.
 */
const FAILURE_CONSTRUCTORS: readonly string[] = ['Data.Error', 'Data.TaggedError', 'Schema.Error', 'Schema.TaggedError'];

/**
 * Whether a base class is a failure constructor, or a call of one at any depth (`Schema.TaggedError<Self>()('Tag', {})`,
 * `Data.TaggedError('Tag')<{}>`).
 */
const isFailureBase = (references: References, node: ESTree.Node): boolean => {
  if (isReferenceTo(references, node, FAILURE_CONSTRUCTORS)) {
    return true;
  }

  return node.type === 'CallExpression' && isFailureBase(references, node.callee);
};

/**
 * Whether a class extends a failure constructor.
 */
const isFailureClass = (references: References): Predicate.Predicate<ESTree.Class> => {
  return ({ superClass }) => {
    return Option.exists(Option.fromNullishOr(superClass), (base) => {
      return isFailureBase(references, base);
    });
  };
};

/**
 * Whether a module of this name may declare this many failures: never in an `-errors` module, and several only in a
 * `-failures` module.
 */
const isNamedForFailures = (stem: string, count: number): boolean => {
  if (pipe(stem, String.endsWith(ERRORS_SUFFIX))) {
    return false;
  }

  return count < 2 || pipe(stem, String.endsWith(FAILURES_SUFFIX));
};

/**
 * Keeps the modules that declare failure classes under one name: a module that declares several tagged error classes
 * is named `<name>-failures.ts`, and none is named `<name>-errors.ts`. A module that declares one failure may be named
 * for it (`tool-failed.ts` for `ToolFailed`) or sit beside the code that raises it.
 */
export const failureModuleName = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      Program: (program) => {
        const { stem } = modulePlace(context.filename);
        const failures = pipe(program.body, Array.flatMap(declaredClasses), Array.filter(isFailureClass(references)));

        if (!Array.isReadonlyArrayNonEmpty(failures)) {
          return;
        }

        if (!isNamedForFailures(stem, failures.length)) {
          context.report({
            messageId: 'failureModuleName',
            node: program,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Name a module that declares several failure classes `<name>-failures.ts`, never `<name>-errors.ts`.',
    },
    messages: {
      failureModuleName: 'A module of failure classes is named `<name>-failures.ts`, never `<name>-errors.ts`. Rename it, or split it so that each module declares one failure.',
    },
    type: 'suggestion',
  },
});
