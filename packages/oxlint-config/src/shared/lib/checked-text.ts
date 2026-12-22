import { Array, Data, Function, Match, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { holdsNode } from './child-nodes.ts';
import { stableConstInitializer } from './local-definitions.ts';
import { isMemberNamed } from './member-name.ts';
import { isNodeOfType } from './node-types.ts';
import { pipeCall } from './pipe-calls.ts';
import { isReferenceStartingWith, isReferenceTo, type References } from './references.ts';
import { resolveVariable } from './scope.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * What one look at a schema tells of the text it decodes: whether a check says which numbers the text may spell, or
 * that it is the text of another schema, to look at next. A schema the file does not show, such as one of another
 * module, counts as checked.
 */
type TextEvidence = Data.TaggedEnum<{
  readonly Decided: {
    readonly isUnchecked: boolean;
  };
  readonly TextOf: {
    readonly schema: ESTree.Node;
  };
}>;

/**
 * Constructors and the exhaustive matcher for {@link TextEvidence}.
 */
const { $match: matchTextEvidence, Decided, TextOf } = Data.taggedEnum<TextEvidence>();

/**
 * The checks of a text that say which numbers it may spell.
 */
const TEXT_CHECKS = ['Schema.isPattern', 'Schema.isStringFinite'];

/**
 * The prefix of every schema and combinator of `effect/Schema`.
 */
const SCHEMA = 'Schema.';

/**
 * The evidence of text a check covers, or of a schema the file does not show.
 */
const NOT_UNCHECKED = Decided({
  isUnchecked: false,
});

/**
 * The evidence of a schema whose text is that of another one.
 */
const textOf = (schema: ESTree.Node): TextEvidence => {
  return TextOf({
    schema,
  });
};

/**
 * What a `const` of the file holds, for an expression that names one.
 */
const constValue = (references: References, expression: ESTree.Node): Option.Option<ESTree.Node> => {
  return pipe(
    Option.liftPredicate(expression, isNodeOfType('Identifier')),
    Option.flatMap((identifier) => {
      return resolveVariable(references.sourceCode, identifier);
    }),
    Option.flatMap(stableConstInitializer),
  );
};

/**
 * Whether one of the checks a schema is given is a check of its text, written out or held by a `const`.
 */
const holdsTextCheck = (references: References, checks: readonly ESTree.Node[]): boolean => {
  return Array.some(checks, (check) => {
    const written = Option.getOrElse(constValue(references, check), Function.constant(check));

    return holdsNode(written, references.sourceCode.visitorKeys, (node) => {
      return isReferenceTo(references, node, TEXT_CHECKS);
    });
  });
};

/**
 * What a step of a pipe tells of the text: `Schema.check` may check it, and `Schema.decodeTo` puts another schema in
 * its place; none for any other step, such as a brand, which keeps it.
 */
const stepEvidence = (references: References, step: ESTree.Node): Option.Option<TextEvidence> => {
  if (step.type !== 'CallExpression') {
    return Option.none();
  }

  if (isReferenceTo(references, step.callee, ['Schema.decodeTo'])) {
    return Option.map(Array.head(step.arguments), textOf);
  }

  if (!isReferenceTo(references, step.callee, ['Schema.check']) || !holdsTextCheck(references, step.arguments)) {
    return Option.none();
  }

  return Option.some(NOT_UNCHECKED);
};

/**
 * What the steps of a pipe tell of its text: what the last one that tells anything does, and the pipe's value where
 * none does.
 */
const pipeEvidence = (references: References, value: ESTree.Node, steps: readonly ESTree.Node[]): TextEvidence => {
  const told = Array.flatMap(steps, (step) => {
    return Option.toArray(stepEvidence(references, step));
  });

  return Option.getOrElse(Array.last(told), () => {
    return textOf(value);
  });
};

/**
 * What a method of a schema tells: `.check(…)` may check its text, and any other keeps the text of its schema.
 */
const methodEvidence = (references: References, callee: ESTree.MemberExpression, passed: readonly ESTree.Node[]): TextEvidence => {
  if (isMemberNamed(callee, 'check') && holdsTextCheck(references, passed)) {
    return NOT_UNCHECKED;
  }

  return textOf(callee.object);
};

/**
 * What a call tells: the steps of a pipe, or a method of a schema. A call of a combinator of `effect/Schema`, such as
 * `Schema.Struct(…)`, reads on at the module, whose schemas nothing checks.
 */
const callEvidence = (references: References, call: ESTree.CallExpression): TextEvidence => {
  return Option.match(pipeCall(references, call), {
    onNone: () => {
      if (call.callee.type !== 'MemberExpression') {
        return NOT_UNCHECKED;
      }

      return methodEvidence(references, call.callee, call.arguments);
    },
    onSome: ({ steps, value }) => {
      return pipeEvidence(references, value, steps);
    },
  });
};

/**
 * What one look at a schema tells.
 */
const schemaEvidence = (references: References, schema: ESTree.Node): TextEvidence => {
  return Match.value(unwrapSyntax(schema)).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return callEvidence(references, call);
    }),
    Match.orElse((node) => {
      if (isReferenceStartingWith(references, node, SCHEMA) || isReferenceTo(references, node, ['Schema'])) {
        return Decided({
          isUnchecked: true,
        });
      }

      return Option.match(constValue(references, node), {
        onNone: Function.constant(NOT_UNCHECKED),
        onSome: textOf,
      });
    }),
  );
};

/**
 * Whether evidence, followed from schema to schema, ends at text nothing checks.
 */
const endsUnchecked = (references: References, evidence: TextEvidence): boolean => {
  return matchTextEvidence(evidence, {
    Decided: ({ isUnchecked }) => {
      return isUnchecked;
    },
    TextOf: ({ schema }) => {
      return endsUnchecked(references, schemaEvidence(references, schema));
    },
  });
};

/**
 * Whether a file shows that nothing checks the text the value of a pipe stands for, once the given steps ran:
 * `Schema.String` has no check, `Schema.String.check(…)` has one where the check is of the text itself, and a `const`
 * is what it holds. A pattern on a part of the schema, such as a key of a struct, checks that part alone.
 */
export const isTextUnchecked = (references: References, value: ESTree.Node, steps: readonly ESTree.Node[]): boolean => {
  return endsUnchecked(references, pipeEvidence(references, value, steps));
};
