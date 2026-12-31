import { Array, Effect, HashSet, pipe, Predicate, RegExp, Schema, String } from 'effect';
import { defineRule, type ESTree, type Options, type SourceCode } from 'vite-plus/lint/plugins';

import { ruleOptions } from '../../shared/lib/rule-options.ts';
import { isConstAssertion, type TypeAssertion } from '../../shared/lib/type-assertions.ts';

/**
 * Comment marker that introduces a safety justification when the options configure none.
 */
const DEFAULT_SAFETY_MARKERS: readonly [string, ...string[]] = ['SAFETY'];

/**
 * Class members whose leading comments justify the assertions they contain, beside statements.
 */
const MEMBER_OWNER_TYPES = HashSet.make('PropertyDefinition');

/**
 * Whether a node type is one of a statement or a declaration.
 */
const isStatementType: Predicate.Predicate<string> = pipe(String.endsWith('Statement'), Predicate.or(String.endsWith('Declaration')));

/**
 * Whether a node owns the assertions inside it: a statement or declaration, or a class field. The innermost owner
 * ends the search for a justification, so the comment of an outer statement never covers a nested one.
 */
const isCommentOwner = (node: ESTree.Node): boolean => {
  return isStatementType(node.type) || HashSet.has(MEMBER_OWNER_TYPES, node.type);
};

/**
 * An assertion under inspection, the source it appears in, and the pattern a justification comment must match.
 */
interface SafetyCheck {
  readonly assertion: TypeAssertion;
  readonly pattern: RegExp;
  readonly sourceCode: SourceCode;
}

/**
 * The rule options: the comment markers that introduce a safety justification.
 */
const readOptions = ruleOptions(
  Schema.Struct({
    markers: Schema.String.pipe(Schema.Array, Schema.withDecodingDefaultKey(Effect.succeed([]))),
  }),
);

/**
 * Trimmed, non-blank markers configured in the rule options, or the default marker when none are configured.
 */
const configuredSafetyMarkers = (option: Options[number] | undefined): readonly [string, ...string[]] => {
  const markers = Array.flatMap(readOptions(option).markers, (marker) => {
    if (!String.isNonEmpty(String.trim(marker))) {
      return [];
    }

    return [String.trim(marker)];
  });

  if (!Array.isReadonlyArrayNonEmpty(markers)) {
    return DEFAULT_SAFETY_MARKERS;
  }

  return markers;
};

/**
 * Pattern for a comment that starts a word with one of the markers, then a colon and a non-blank justification.
 */
const markerPattern = (markers: readonly string[]): RegExp => {
  const alternation = Array.join(Array.map(markers, RegExp.escape), '|');

  return new RegExp.RegExp(String.String.raw`(?:^|[^\p{L}\p{N}_])(?:${alternation})\s*:\s*\S`, 'u');
};

/**
 * Whether a comment before a node, and before the assertion itself, states a safety justification.
 */
const isJustifiedBefore = (check: SafetyCheck, owner: ESTree.Node): boolean => {
  return Array.some(check.sourceCode.getCommentsBefore(owner), (comment) => {
    return comment.end <= check.assertion.start && check.pattern.test(comment.value);
  });
};

/**
 * Whether a node is a named export of the given declaration.
 */
const isExportOf = (node: ESTree.Node, declaration: ESTree.Node): node is ESTree.ExportNamedDeclaration => {
  return node.type === 'ExportNamedDeclaration' && node.declaration === declaration;
};

/**
 * Whether an owning statement is exported and its `export` keyword carries the justification.
 */
const isJustifiedBeforeExport = (check: SafetyCheck, owner: ESTree.Node): boolean => {
  const { parent } = owner;

  if (Predicate.isNull(parent)) {
    return false;
  }

  return isExportOf(parent, owner) && isJustifiedBefore(check, parent);
};

/**
 * Whether a node or one of its ancestors, up to the innermost statement
 * or class field that owns it, is preceded by a justification.
 */
const hasSafetyCommentFrom = (check: SafetyCheck, current: ESTree.Node): boolean => {
  if (isJustifiedBefore(check, current)) {
    return true;
  }

  if (isCommentOwner(current)) {
    return isJustifiedBeforeExport(check, current);
  }

  const { parent } = current;

  if (Predicate.isNull(parent) || parent.type === 'Program') {
    return false;
  }

  return hasSafetyCommentFrom(check, parent);
};

/**
 * Requires every non-const type assertion to state the invariant TypeScript cannot express.
 */
export const requireSafetyCommentForTypeAssertion = defineRule({
  create: (context) => {
    const markers = configuredSafetyMarkers(context.options[0]);
    const pattern = markerPattern(markers);

    /**
     * Reports a non-const assertion that no safety comment justifies.
     */
    const checkAssertion = (assertion: TypeAssertion) => {
      if (
        isConstAssertion(assertion) ||
        hasSafetyCommentFrom(
          {
            assertion,
            pattern,
            sourceCode: context.sourceCode,
          },
          assertion,
        )
      ) {
        return;
      }

      context.report({
        data: {
          marker: Array.headNonEmpty(markers),
        },
        messageId: 'missingSafetyComment',
        node: assertion,
      });
    };

    return {
      TSAsExpression: checkAssertion,
      TSTypeAssertion: checkAssertion,
    };
  },
  meta: {
    defaultOptions: [
      {
        markers: ['SAFETY'],
      },
    ],
    docs: {
      description: 'Require a nearby SAFETY comment for every TypeScript type assertion except const assertions.',
    },
    messages: {
      missingSafetyComment: 'This type assertion has no `{{marker}}:` justification. State the checked invariant immediately before the assertion or its containing statement.',
    },
    schema: [
      {
        additionalProperties: false,
        properties: {
          markers: {
            items: {
              minLength: 1,
              type: 'string',
            },
            minItems: 1,
            type: 'array',
            uniqueItems: true,
          },
        },
        type: 'object',
      },
    ],
    type: 'problem',
  },
});
