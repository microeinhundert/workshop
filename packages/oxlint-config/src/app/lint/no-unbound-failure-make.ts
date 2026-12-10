import { Array, Match, MutableHashSet, pipe, Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

/**
 * The suffix of the specifier of a module that declares failure classes.
 */
const FAILURES_SPECIFIER = '-failures.ts';

/**
 * The constructors of a failure class that has a static `make`: Effect's `Schema` error classes.
 */
const SCHEMA_FAILURE_CONSTRUCTORS: readonly string[] = ['Schema.Error', 'Schema.TaggedError'];

/**
 * Whether a base class is a Schema failure constructor, or a call of one at any depth
 * (`Schema.TaggedError<Self>()('Tag', {})`).
 */
const isSchemaFailureBase = (references: References, node: ESTree.Node): boolean => {
  if (isReferenceTo(references, node, SCHEMA_FAILURE_CONSTRUCTORS)) {
    return true;
  }

  return node.type === 'CallExpression' && isSchemaFailureBase(references, node.callee);
};

/**
 * The names a module imports from a `-failures.ts` module.
 */
const importedFailureNames = (statement: ESTree.Node): readonly string[] => {
  if (statement.type !== 'ImportDeclaration' || !pipe(statement.source.value, String.endsWith(FAILURES_SPECIFIER))) {
    return [];
  }

  return Array.map(statement.specifiers, (specifier) => {
    return specifier.local.name;
  });
};

/**
 * The name of a class declaration, when it extends a Schema failure constructor.
 */
const failureClassName = (references: References, declaration: ESTree.Node | null | undefined): readonly string[] => {
  if (declaration?.type !== 'ClassDeclaration' || Predicate.isNull(declaration.id) || Predicate.isNullish(declaration.superClass)) {
    return [];
  }

  if (!isSchemaFailureBase(references, declaration.superClass)) {
    return [];
  }

  return [declaration.id.name];
};

/**
 * The Schema failure classes a module declares, exported or not.
 */
const declaredFailureNames = (references: References, statement: ESTree.Node): readonly string[] => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ExportNamedDeclaration', (exported) => {
      return failureClassName(references, exported.declaration);
    }),
    Match.orElse((node) => {
      return failureClassName(references, node);
    }),
  );
};

/**
 * Whether a member expression is handed on as a value: `X.make({ … })` and `X.make.name` are not.
 */
const isUsedAsValue = (node: ESTree.MemberExpression): boolean => {
  const { parent } = node;

  if (parent.type === 'CallExpression' && parent.callee === node) {
    return false;
  }

  if (parent.type === 'MemberExpression' && parent.object === node) {
    return false;
  }

  return true;
};

/**
 * Rejects the `make` of a Schema failure class passed as a value:
 * `Option.match(option, { onNone: LicenceUnknown.make })` type-checks, and throws "self is not a constructor" at run
 * time, because a static `make` is not bound to its class. Pass `() => LicenceUnknown.make({ … })` instead. A failure
 * class is one the module declares from `Schema.TaggedError` or `Schema.Error`, or imports from a `-failures.ts`
 * module.
 */
export const noUnboundFailureMake = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');
    const failures = MutableHashSet.empty<string>();

    return {
      MemberExpression: (node) => {
        if (node.computed || node.object.type !== 'Identifier' || node.property.type !== 'Identifier' || node.property.name !== 'make') {
          return;
        }

        if (MutableHashSet.has(failures, node.object.name) && isUsedAsValue(node)) {
          context.report({
            messageId: 'unboundFailureMake',
            node,
          });
        }
      },
      Program: (program) => {
        Array.forEach(program.body, (statement) => {
          Array.forEach([...importedFailureNames(statement), ...declaredFailureNames(references, statement)], (name) => {
            MutableHashSet.add(failures, name);
          });
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Do not pass the `make` of a Schema failure class as a value.',
    },
    messages: {
      unboundFailureMake: 'A failure class’s static `make` is not bound to its class, so passed as a value it throws "self is not a constructor" at run time: pass `() => Failure.make({ … })` instead.',
    },
    type: 'problem',
  },
});
