import { Array, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { propertyValue } from '../../shared/lib/property-value.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { resolveExpressionBinding } from '../../shared/lib/scope.ts';
import { staticString } from '../../shared/lib/static-name.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * What builds an error of the system from an object: the function, and the class it calls.
 */
const SYSTEM_ERRORS = ['PlatformError.SystemError', 'PlatformError.systemError'];

/**
 * The tag that says nothing of the kind of an error.
 */
const UNKNOWN = 'Unknown';

/**
 * The object literal a call or a `new` builds an error of the system from.
 */
const systemErrorFields = (references: References, node: ESTree.CallExpression | ESTree.NewExpression): Option.Option<ESTree.ObjectExpression> => {
  if (!isReferenceTo(references, node.callee, SYSTEM_ERRORS)) {
    return Option.none();
  }

  return pipe(Array.head(node.arguments), Option.map(unwrapSyntax<ESTree.Node>), Option.filter(isNodeOfType('ObjectExpression')));
};

/**
 * Whether an expression names a parameter of a function: what the function was given, as the `catch` of a
 * `Effect.tryPromise` is given what was thrown.
 */
const isParameter = (references: References, expression: ESTree.Node): boolean => {
  return Option.exists(resolveExpressionBinding(references.sourceCode, expression), ({ defs }) => {
    return Array.some(defs, ({ type }) => {
      return type === 'Parameter';
    });
  });
};

/**
 * The `_tag` of the fields where it is written as `'Unknown'` beside a `cause` that is a parameter.
 */
const unknownTagBesideCause = (references: References, fields: ESTree.ObjectExpression): Option.Option<ESTree.Node> => {
  const givenCause = Option.filter(propertyValue(fields, 'cause'), (cause) => {
    return isParameter(references, cause);
  });

  return pipe(
    propertyValue(fields, '_tag'),
    Option.filter((tag) => {
      return Option.contains(staticString(unwrapSyntax(tag)), UNKNOWN);
    }),
    Option.filter(() => {
      return Option.isSome(givenCause);
    }),
  );
};

/**
 * Bans the tag `'Unknown'` written out in a `PlatformError.systemError({ … })` (or `new PlatformError.SystemError`)
 * beside a `cause` that is a parameter of a function, as in the `catch` of an `Effect.tryPromise`: what a call of the
 * system threw holds a code (`ENOENT`, `EACCES`), and the literal tag throws the kind away, so a caller cannot tell a
 * missing file from a missing permission as it can for a call of `FileSystem`. `systemFailure` of
 * `@microeinhundert/effect-kit` reads the tag from the code.
 *
 * Left alone: a failure without a `cause`, and one whose `cause` the code builds itself or holds in a `const`, since it
 * knows their kind; a `cause` that is spread is not seen.
 */
export const noUnknownSystemErrorTag = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    /**
     * Reports the literal tag of an error of the system built from what a function was given.
     */
    const check = (node: ESTree.CallExpression | ESTree.NewExpression) => {
      const tag = Option.flatMap(systemErrorFields(references, node), (fields) => {
        return unknownTagBesideCause(references, fields);
      });

      if (Option.isSome(tag)) {
        context.report({
          messageId: 'unknownTag',
          node: tag.value,
        });
      }
    };

    return {
      CallExpression: check,
      NewExpression: check,
    };
  },
  meta: {
    docs: {
      description: 'Disallow the literal tag `Unknown` in an error of the system built from what a function was given as the cause, which loses the kind of the failure.',
    },
    messages: {
      unknownTag:
        'This tags the failure `Unknown` whatever was thrown, so the kind the thrown error names by its code (a missing file, a missing permission) is lost. Build it with `systemFailure({ cause, method, module, pathOrDescriptor })` of `@microeinhundert/effect-kit`, which reads the tag from the code as Effect’s own services do; inside `@microeinhundert/effect-kit` itself, import it from `#src/shared/lib/system-failure.ts`.',
    },
    type: 'problem',
  },
});
