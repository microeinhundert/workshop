import { Array, HashSet, Option, Predicate, RegExp, String } from 'effect';
import { defineRule, type ESTree, type Options, type SourceCode } from 'vite-plus/lint/plugins';

import { isConstAssertion, type TypeAssertion } from '../../shared/lib/type-assertions.ts';

/**
 * Comment marker that introduces a safety justification when the options configure none.
 */
const DEFAULT_SAFETY_MARKERS: Array.NonEmptyReadonlyArray<string> = ['SAFETY'];

/**
 * Statements and class members whose leading comments justify the assertions they contain.
 */
const COMMENT_OWNER_TYPES = HashSet.make('ExpressionStatement', 'PropertyDefinition', 'ReturnStatement', 'ThrowStatement', 'VariableDeclaration');

/**
 * An assertion under inspection, the source it appears in, and the pattern a justification comment must match.
 */
interface SafetyCheck {
  readonly assertion: TypeAssertion;
  readonly pattern: RegExp;
  readonly sourceCode: SourceCode;
}

/**
 * Trimmed, non-blank markers configured in the rule options, or the default marker when none are configured.
 */
const configuredSafetyMarkers = (option: Options[number] | undefined): Array.NonEmptyReadonlyArray<string> => {
  if (!Predicate.hasProperty(option, 'markers') || !Array.isArray(option.markers)) {
    return DEFAULT_SAFETY_MARKERS;
  }

  const markers = Array.flatMap(option.markers, (marker) => {
    if (!Predicate.isString(marker) || !String.isNonEmpty(String.trim(marker))) {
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

  return new RegExp.RegExp(globalThis.String.raw`(?:^|[^\p{L}\p{N}_])(?:${alternation})\s*:\s*\S`, 'u');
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
const isExportOf = (node: ESTree.Node, declaration: ESTree.Node): boolean => {
  return node.type === 'ExportNamedDeclaration' && node.declaration === declaration;
};

/**
 * Whether an owning statement is exported and its `export` keyword carries the justification.
 */
const isJustifiedBeforeExport = (check: SafetyCheck, owner: ESTree.Node): boolean => {
  return Option.exists(Option.fromNullishOr(owner.parent), (exportDeclaration) => {
    return isExportOf(exportDeclaration, owner) && isJustifiedBefore(check, exportDeclaration);
  });
};

/**
 * Whether a node or one of its ancestors, up to the owning statement or member, is preceded by a justification.
 */
const hasSafetyCommentFrom = (check: SafetyCheck, current: ESTree.Node): boolean => {
  if (isJustifiedBefore(check, current)) {
    return true;
  }

  if (HashSet.has(COMMENT_OWNER_TYPES, current.type)) {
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
