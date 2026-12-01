import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { isNodeOfType, parentOfType } from '../../shared/lib/node-types.ts';
import { isPipeMethod, pipeCall } from '../../shared/lib/pipe-calls.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * Whether a node is the object property `cause`.
 */
const isCauseProperty = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Property', ({ key }) => {
      return Match.value(key).pipe(
        Match.discriminator('type')('Identifier', ({ name }) => {
          return name === 'cause';
        }),
        Match.discriminator('type')('Literal', ({ value }) => {
          return value === 'cause';
        }),
        Match.orElse(Function.constFalse),
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The schemas that give a `cause` field an encoded form: `Schema.Defect()` encodes the name, message and cause of the
 * wrapped error, `Schema.ErrorInstance()` encodes an error the same way, `Schema.Json` and `Schema.MutableJson` encode any
 * JSON value, and `Schema.Unknown` and `Schema.Any` encode whatever value is put in.
 */
const ENCODING_SCHEMAS = ['Schema.Any', 'Schema.Defect', 'Schema.ErrorInstance', 'Schema.Json', 'Schema.MutableJson', 'Schema.Unknown'];

/**
 * The prefixes of the schema functions that decode or encode a value with a schema, whose result is no field declaration.
 */
const CODEC_PREFIXES = ['Schema.decode', 'Schema.encode'];

/**
 * The schema functions that check a value against a schema, by their whole name (`Schema.is`, not every `Schema.is…`
 * builder), whose result is no field declaration either.
 */
const CHECKING_FUNCTIONS = ['Schema.asserts', 'Schema.is'];

/**
 * Whether a callee decodes, encodes or checks a value with a schema, and so makes no schema of it.
 */
const isCodecFunction = (references: References, callee: ESTree.Node): boolean => {
  return (
    isReferenceTo(references, callee, CHECKING_FUNCTIONS) ||
    Array.some(CODEC_PREFIXES, (prefix) => {
      return isReferenceStartingWith(references, callee, prefix);
    })
  );
};

/**
 * Whether a callee is a function of `Schema` that builds a schema from the schemas it is given
 * (`Schema.optionalKey(schema)`, `Schema.NullOr(schema)`, `Schema.Union([schema])`), not one that decodes or encodes a
 * value with one.
 */
const isSchemaBuilder = (references: References, callee: ESTree.Node): boolean => {
  return isReferenceStartingWith(references, callee, 'Schema.') && !isCodecFunction(references, callee);
};

/**
 * Whether a call takes the node as the schema its schema builder wraps, or as the value of a `pipe` function.
 */
const isWrappedBy = (references: References, call: ESTree.CallExpression, node: ESTree.Node): boolean => {
  const isArgument = Array.some(call.arguments, (argument) => {
    return argument === node;
  });

  if (!isArgument) {
    return false;
  }

  const isPipedValue = Option.exists(pipeCall(references, call), ({ value }) => {
    return value === node;
  });

  return isSchemaBuilder(references, call.callee) || isPipedValue;
};

/**
 * The call of a schema builder that takes the node, or that applies it, as `Schema.Defect()` applies `Schema.Defect`.
 */
const callBuiltFrom = (references: References, call: ESTree.CallExpression, node: ESTree.Node): Option.Option<ESTree.Node> => {
  return Option.liftPredicate(call, (candidate) => {
    return candidate.callee === node || isWrappedBy(references, candidate, node);
  });
};

/**
 * The `.pipe(…)` call that runs steps on the node, when the member reads `pipe` of the node and is the callee of that call.
 */
const pipedCallBuiltFrom = (member: ESTree.MemberExpression, node: ESTree.Node): Option.Option<ESTree.Node> => {
  const isPipeOfNode = member.object === node && isPipeMethod(member);

  return pipe(
    Option.fromNullishOr(member.parent),
    Option.filter(isNodeOfType('CallExpression')),
    Option.filter(Function.constant(isPipeOfNode)),
    Option.filter(({ callee }) => {
      return callee === member;
    }),
  );
};

/**
 * The node that builds a larger schema out of this one: the call that applies it (`Schema.Defect()`), the call of a
 * schema builder that takes it (`Schema.optionalKey(…)`, `Schema.NullOr(…)`), the array of a `Schema.Union([…])` that
 * lists it, or the `.pipe(…)` call that runs steps on it; none for any other use.
 */
const builtFrom = (references: References, node: ESTree.Node): Option.Option<ESTree.Node> => {
  return Option.flatMap(Option.fromNullishOr(node.parent), (holder) => {
    return Match.value(holder).pipe(
      Match.withReturnType<Option.Option<ESTree.Node>>(),
      Match.discriminator('type')('CallExpression', (call) => {
        return callBuiltFrom(references, call, node);
      }),
      Match.discriminator('type')('ArrayExpression', (list) => {
        return Option.some(list);
      }),
      Match.discriminator('type')('MemberExpression', (member) => {
        return pipedCallBuiltFrom(member, node);
      }),
      Match.orElse(() => {
        return Option.none();
      }),
    );
  });
};

/**
 * The field schema a schema node ends up as: the node, or the outermost schema built from it.
 */
const fieldSchema = (references: References, node: ESTree.Node): ESTree.Node => {
  return Option.match(builtFrom(references, node), {
    onNone: Function.constant(node),
    onSome: (built) => {
      return fieldSchema(references, built);
    },
  });
};

/**
 * The `cause` property a schema node is the field schema of, if it is; a schema used inside a cause's value, such as
 * one a `Schema.decode*` call there decodes with, declares no field.
 */
const causeOf = (references: References, node: ESTree.Node): Option.Option<ESTree.Node> => {
  const field = fieldSchema(references, node);

  return Option.filter(parentOfType(field, 'Property'), (property) => {
    return property.value === field && isCauseProperty(property);
  });
};

/**
 * Whether an expression is a string as written: a string literal or a template literal.
 */
const isStringText = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Literal', ({ value }) => {
      return Predicate.isString(value);
    }),
    Match.discriminator('type')('TemplateLiteral', Function.constTrue),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an object is the argument of a failure's construction: `Failed.make({ … })` or `new Failed({ … })`.
 */
const isConstructionArgument = (object: ESTree.Node): boolean => {
  return pipe(
    Option.fromNullishOr(object.parent),
    Option.exists((holder) => {
      return Match.value(holder).pipe(
        Match.discriminator('type')('CallExpression', ({ callee }) => {
          return callee.type === 'MemberExpression' && isMemberNamed(callee, 'make');
        }),
        Match.discriminator('type')('NewExpression', Function.constTrue),
        Match.orElse(Function.constFalse),
      );
    }),
  );
};

/**
 * The `cause` property of a failure's construction whose value is a string: text is no error, and a failure's cause holds
 * the error it wraps.
 */
const textCauseOf = (node: ESTree.Node): Option.Option<ESTree.Node> => {
  return pipe(
    Option.liftPredicate(node, isCauseProperty),
    Option.filter((property) => {
      return property.type === 'Property' && isStringText(property.value);
    }),
    Option.filter((property) => {
      return Option.exists(Option.fromNullishOr(property.parent), isConstructionArgument);
    }),
  );
};

/**
 * The path of the encoding schema a node references, such as `Schema.Defect`.
 */
const encodingSchemaOf = (references: References, node: ESTree.Node): Option.Option<string> => {
  return Option.filter(referencePath(references, node), (path) => {
    return Array.contains(ENCODING_SCHEMAS, path);
  });
};

/**
 * Reports the property when it is the text `cause` of a failure's construction.
 */
const reportTextCause = (context: Context, node: ESTree.Node): void => {
  Option.match(textCauseOf(node), {
    onNone: Function.constVoid,
    onSome: (cause) => {
      context.report({
        messageId: 'textCause',
        node: cause,
      });
    },
  });
};

/**
 * Bans a `cause` field declared with `Schema.Any`, `Schema.Defect`, `Schema.ErrorInstance`, `Schema.Json`,
 * `Schema.MutableJson` or `Schema.Unknown`, which encode the wrapped error or value and so send them to whoever
 * receives the failure, and a string or template literal passed as the `cause` of a failure's construction, which holds
 * text where the wrapped error belongs. A failure spreads `FAILURE_FIELDS`, whose cause never encodes.
 */
export const noEncodedFailureCause = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    /**
     * Reports the `cause` property a reference to one of the encoding schemas is declared in.
     */
    const reportCause = (callee: ESTree.Node) => {
      const schema = encodingSchemaOf(references, callee);

      if (Option.isNone(schema)) {
        return;
      }

      Option.match(causeOf(references, callee), {
        onNone: Function.constVoid,
        onSome: (cause) => {
          context.report({
            data: {
              schema: schema.value,
            },
            messageId: 'encodedCause',
            node: cause,
          });
        },
      });
    };

    return {
      MemberExpression: (node) => {
        reportCause(node);
      },
      Property: (node) => {
        reportTextCause(context, node);
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a cause field declared with Schema.Any, Defect, ErrorInstance, Json, MutableJson or Unknown, which encode the wrapped error for the receiver, and a string or template literal passed as the cause of a failure.',
    },
    messages: {
      encodedCause:
        '`{{schema}}` encodes the wrapped error or value into the wire form of this failure; so do `Schema.Any`, `Schema.Defect`, `Schema.ErrorInstance`, `Schema.Json`, `Schema.MutableJson` and `Schema.Unknown`. In the Site, spread `FAILURE_FIELDS`, whose `cause` stays on the server; in a package (`@studio/ui`, `@studio/image-search`), spread `ServerOnlyCause` of `@studio/effect-kit`; inside `@studio/effect-kit` itself, import it by its `#src` path (`#src/shared/lib/server-only-cause.ts`).',
      textCause: "A `cause` holds the error a failure wraps, not text. Put the text in the failure's `message`, or in a field of its own (an exit code, a list of diagnostics).",
    },
    type: 'problem',
  },
});
