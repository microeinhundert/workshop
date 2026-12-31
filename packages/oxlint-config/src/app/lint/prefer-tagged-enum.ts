import { Array, Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
import { createTypeAliasEnvironment, matchesResolvedType, type ResolvedTypeMatcher, type TypeAliasEnvironment, visibleTypeAlias } from '../../shared/lib/type-alias-resolution.ts';

/**
 * Whether a member of a type literal is its `_tag` property.
 */
const isTagMember = (member: ESTree.TSSignature): member is ESTree.TSPropertySignature => {
  return member.type === 'TSPropertySignature' && Option.contains(staticKeyName(member), '_tag');
};

/**
 * Whether a type is an object type written by hand with a `_tag` property: `{ readonly _tag: 'Open'; … }`.
 */
const isTaggedTypeLiteral = (type: ESTree.TSType): type is ESTree.TSTypeLiteral => {
  return type.type === 'TSTypeLiteral' && Array.some(type.members, isTagMember);
};

/**
 * Matches a hand-written tagged object type, alone, parenthesized or as a member of a union, through local aliases.
 */
const HAND_WRITTEN_TAGGED: ResolvedTypeMatcher = (type, matches) => {
  return Match.value(type).pipe(
    Match.when(isTaggedTypeLiteral, Function.constTrue),
    Match.discriminator('type')('TSParenthesizedType', (parenthesized) => {
      return matches(parenthesized.typeAnnotation);
    }),
    Match.discriminator('type')('TSUnionType', (union) => {
      return Array.some(union.types, matches);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a type is a union of object types each written by hand
 * with a `_tag` property, which `Data.TaggedEnum` writes for it.
 */
const isHandWrittenTaggedUnion = (type: ESTree.TSType): type is ESTree.TSUnionType => {
  return type.type === 'TSUnionType' && Array.every(type.types, isTaggedTypeLiteral);
};

/**
 * Whether a type argument names a local alias that is a hand-written tagged union, which its own declaration reports.
 */
const namesReportedAlias = (argument: ESTree.TSType, environment: TypeAliasEnvironment): boolean => {
  if (argument.type !== 'TSTypeReference' || argument.typeName.type !== 'Identifier') {
    return false;
  }

  return Option.exists(visibleTypeAlias(argument.typeName.name, argument, environment), ({ typeAnnotation }) => {
    return isHandWrittenTaggedUnion(typeAnnotation);
  });
};

/**
 * Requires `Data.TaggedEnum` for a union of tagged cases instead of a hand-written `{ readonly _tag: … } | …` union:
 * as the type argument of `Data.taggedEnum` (directly or through a local alias), and as any type alias that is a union
 * of object types each with a `_tag` property. A field-less case is `{ readonly [Key in never]: never }`.
 */
export const preferTaggedEnum = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');
    const environment = createTypeAliasEnvironment(context.sourceCode.ast, context.sourceCode.visitorKeys);

    return {
      CallExpression: (node) => {
        const argument = Array.get(node.typeArguments?.params ?? [], 0);

        const handWritten = Option.filter(argument, (type) => {
          return matchesResolvedType(type, environment, HAND_WRITTEN_TAGGED) && !namesReportedAlias(type, environment);
        });

        if (Option.isNone(handWritten) || !isReferenceTo(references, node.callee, ['Data.taggedEnum'])) {
          return;
        }

        context.report({
          messageId: 'argument',
          node: handWritten.value,
        });
      },
      TSTypeAliasDeclaration: (node) => {
        if (isHandWrittenTaggedUnion(node.typeAnnotation)) {
          context.report({
            data: {
              alias: node.id.name,
            },
            messageId: 'union',
            node: node.id,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require Data.TaggedEnum for a union of tagged cases instead of a hand-written `_tag` union.',
    },
    messages: {
      argument: 'Give `Data.taggedEnum` a `Data.TaggedEnum<{ … }>` type, one key per case, instead of a hand-written `{ readonly _tag: … }` union; a case without fields is `{ readonly [Key in never]: never }`.',
      union: 'Write `{{alias}}` as `Data.TaggedEnum<{ … }>`, one key per case, instead of a hand-written union of `{ readonly _tag: … }` objects; a case without fields is `{ readonly [Key in never]: never }`.',
    },
    type: 'suggestion',
  },
});
