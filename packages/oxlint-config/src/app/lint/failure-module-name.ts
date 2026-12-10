import { Array, Match, Option, pipe, type Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { modulePlace } from '../../shared/lib/component-files.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

/**
 * The suffix of the name of a module that declares failure classes.
 */
const FAILURES_SUFFIX = '-failures';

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
 * Whether a base class is a failure constructor, or a call of one at any depth
 * (`Schema.TaggedError<Self>()('Tag', {})`, `Data.TaggedError('Tag')<{}>`).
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
 * Whether a module of this name may declare failures: only a `-failures` module, never an `-errors` one.
 */
const isNamedForFailures = (stem: string): boolean => {
  return pipe(stem, String.endsWith(FAILURES_SUFFIX));
};

/**
 * Keeps the modules that declare failure classes under one name: every module that declares a failure class (an Effect
 * `Schema` or `Data` error class, tagged or not) is named `<concern>-failures.ts`, so `-errors.ts` and a module named
 * for one failure (`tool-failed.ts`) are reported, as is a failure class beside the code that raises it.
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

        if (!isNamedForFailures(stem)) {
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
      description: 'Declare failure classes only in modules named `<concern>-failures.ts`.',
    },
    messages: {
      failureModuleName: 'Declare failure classes only in a module named `<concern>-failures.ts`: rename this module, or move its failure classes into the `-failures.ts` module of their concern.',
    },
    type: 'suggestion',
  },
});
