import { Array, Function, HashSet, Match, Option, pipe, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { staticKeyName } from '../../shared/lib/static-name.ts';

/**
 * A name in backticks in a comment's text, with the `?` of an optional member allowed after it (`` `name` ``,
 * `` `name?` ``).
 */
const BACKTICKED_NAME = /`(?<name>[A-Za-z_$][\w$]*)\??`/gu;

/**
 * The members of an object type a comment can explain: its properties and its methods.
 */
const NAMED_MEMBERS = HashSet.make('TSMethodSignature', 'TSPropertySignature');

/**
 * A declaration of an object type whose members the rule checks.
 */
type ObjectTypeDeclaration = ESTree.TSInterfaceDeclaration | ESTree.TSTypeAliasDeclaration;

/**
 * A member of an object type that has a name: a property or a method signature.
 */
type NamedMember = ESTree.TSMethodSignature | ESTree.TSPropertySignature;

/**
 * The members of the object type literal an alias names; none for an alias of any other type.
 */
const literalMembers = (alias: ESTree.TSTypeAliasDeclaration): readonly ESTree.TSSignature[] => {
  if (alias.typeAnnotation.type !== 'TSTypeLiteral') {
    return [];
  }

  return alias.typeAnnotation.members;
};

/**
 * The members of an interface, or of the object type literal an alias names; none for an alias of any other type.
 */
const objectTypeMembers = (declaration: ObjectTypeDeclaration): readonly ESTree.TSSignature[] => {
  return Match.value(declaration).pipe(
    Match.discriminator('type')('TSInterfaceDeclaration', (face) => {
      return face.body.body;
    }),
    Match.discriminator('type')('TSTypeAliasDeclaration', literalMembers),
    Match.exhaustive,
  );
};

/**
 * Whether a member of an object type is a property or a method signature.
 */
const isNamedMember = (member: ESTree.TSSignature): member is NamedMember => {
  return HashSet.has(NAMED_MEMBERS, member.type);
};

/**
 * The statement a declaration's comment precedes: its `export` wrapper when it has one, else the declaration itself.
 */
const commentTarget = (declaration: ObjectTypeDeclaration): ESTree.Node => {
  const { parent } = declaration;

  if (parent.type !== 'ExportNamedDeclaration' && parent.type !== 'ExportDefaultDeclaration') {
    return declaration;
  }

  return parent;
};

/**
 * The names a declaration's own block comment spells in backticks.
 */
const namesInComment = (context: Context, declaration: ObjectTypeDeclaration): HashSet.HashSet<string> => {
  return pipe(
    Array.last(context.sourceCode.getCommentsBefore(commentTarget(declaration))),
    Option.filter((comment) => {
      return comment.type === 'Block';
    }),
    Option.map((comment) => {
      return pipe(
        comment.value,
        String.matchAll(BACKTICKED_NAME),
        Array.fromIterable,
        Array.flatMapNullishOr((match) => {
          return match.groups?.name;
        }),
        HashSet.fromIterable,
      );
    }),
    Option.getOrElse(HashSet.empty<string>),
  );
};

/**
 * Reports each member of a declaration that the declaration's own comment names.
 */
const reportMembers = (context: Context, declaration: ObjectTypeDeclaration): void => {
  const named = namesInComment(context, declaration);

  if (HashSet.isEmpty(named)) {
    return;
  }

  Array.forEach(Array.filter(objectTypeMembers(declaration), isNamedMember), (member) => {
    Option.match(
      Option.filter(staticKeyName(member), (name) => {
        return HashSet.has(named, name);
      }),
      {
        onNone: Function.constVoid,
        onSome: (name) => {
          context.report({
            data: {
              member: name,
              type: declaration.id.name,
            },
            messageId: 'memberDoc',
            node: member.key,
          });
        },
      },
    );
  });
};

/**
 * Requires a member of an interface or of an object type alias to be documented on the member itself, never in the
 * declaration's comment: a comment that names one of the type's own members in backticks (a list of
 * `` - `name`: … `` or a sentence that explains `` `name` ``) is reported at that member. An editor shows a member's
 * own comment where the member is used, the type's comment stays about the type, and a renamed or removed member takes
 * its description with it.
 */
export const memberDocOnMember = defineRule({
  create: (context) => {
    return {
      TSInterfaceDeclaration: (declaration) => {
        reportMembers(context, declaration);
      },
      TSTypeAliasDeclaration: (declaration) => {
        reportMembers(context, declaration);
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the members of an interface or object type to be documented on the member, not in the comment of the type.',
    },
    messages: {
      memberDoc: 'The comment of `{{type}}` explains its member `{{member}}`: move that explanation into a JSDoc on `{{member}}` itself and keep the comment of `{{type}}` about the type as a whole.',
    },
    type: 'suggestion',
  },
});
