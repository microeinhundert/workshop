import { Array, Function, Match, Option, pipe, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { unwrapTypeParentheses } from '../../shared/lib/type-parentheses.ts';

/**
 * The suffixes of the Schemas a component defines: `<Component>Props`, `<Component>Model`, `<Component>Message` and
 * `<Component>Events`.
 */
const SCHEMA_SUFFIXES: readonly string[] = ['Props', 'Model', 'Message', 'Events'];

/**
 * The member of a Schema that names its decoded type.
 */
const TYPE_MEMBER = 'Type';

/**
 * Whether a name is a component's Schema: a name before one of the suffixes, such as `NoteEditorModel`.
 */
const isComponentSchema = (name: string): boolean => {
  return Array.some(SCHEMA_SUFFIXES, (suffix) => {
    return pipe(name, String.endsWith(suffix)) && name.length > suffix.length;
  });
};

/**
 * The type helpers of `effect` that read the decoded type of the Schema they are given, `Schema.Schema.Type<typeof X>`,
 * as written in source.
 */
const TYPE_HELPERS: readonly string[] = ['Schema.Schema.Type', 'Schema.Type'];

/**
 * The identifier a name is, when it is a component's Schema.
 */
const componentSchema = (name: ESTree.Node): Option.Option<ESTree.IdentifierReference> => {
  return Option.liftPredicate(name, (identifier): identifier is ESTree.IdentifierReference => {
    return identifier.type === 'Identifier' && isComponentSchema(identifier.name);
  });
};

/**
 * The component's Schema a `typeof` query names whole: `X` of `typeof X`.
 */
const queriedSchema = (type: ESTree.TSType): Option.Option<ESTree.IdentifierReference> => {
  return Match.value(unwrapTypeParentheses(type)).pipe(
    Match.discriminator('type')('TSTypeQuery', ({ exprName }) => {
      return componentSchema(exprName);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Whether a literal type's literal is the string `'Type'`.
 */
const isTypeKeyLiteral = (literal: ESTree.TSLiteralType['literal']): boolean => {
  return literal.type === 'Literal' && literal.value === TYPE_MEMBER;
};

/**
 * Whether a type is the string literal type `'Type'`.
 */
const isTypeKey = (type: ESTree.TSType): boolean => {
  return type.type === 'TSLiteralType' && isTypeKeyLiteral(type.literal);
};

/**
 * The Schema a type helper reads the decoded type of: `X` of `Schema.Schema.Type<typeof X>`, when its source text is
 * one of the `TYPE_HELPERS`.
 */
const helperSchema = (context: Context, helper: ESTree.Node, typeArguments: ESTree.TSTypeParameterInstantiation | null | undefined): Option.Option<ESTree.IdentifierReference> => {
  return pipe(
    Option.liftPredicate(context.sourceCode.getText(helper), (text) => {
      return Array.contains(TYPE_HELPERS, text);
    }),
    Option.flatMap(() => {
      return Array.head(typeArguments?.params ?? []);
    }),
    Option.flatMap(queriedSchema),
  );
};

/**
 * The Schema a type reads the decoded type of, when it is one of a component's Schema: `typeof X.Type`,
 * `(typeof X)['Type']` or `Schema.Schema.Type<typeof X>`.
 */
const schemaOfType = (context: Context, type: ESTree.TSType): Option.Option<ESTree.IdentifierReference> => {
  return Match.value(unwrapTypeParentheses(type)).pipe(
    Match.discriminator('type')('TSTypeQuery', ({ exprName }) => {
      return Match.value(exprName).pipe(
        Match.discriminator('type')('TSQualifiedName', ({ left, right }) => {
          return Option.filter(componentSchema(left), () => {
            return right.name === TYPE_MEMBER;
          });
        }),
        Match.orElse(() => {
          return Option.none();
        }),
      );
    }),
    Match.discriminator('type')('TSIndexedAccessType', ({ indexType, objectType }) => {
      return Option.filter(queriedSchema(objectType), () => {
        return isTypeKey(indexType);
      });
    }),
    Match.discriminator('type')('TSTypeReference', ({ typeArguments, typeName }) => {
      return helperSchema(context, typeName, typeArguments);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * The Schema an interface stands for, when it is only another name for one Schema's type: no members of its own and
 * one heritage, `interface X extends Schema.Schema.Type<typeof X> {}`.
 */
const schemaOfInterface = (context: Context, declaration: ESTree.TSInterfaceDeclaration): Option.Option<ESTree.IdentifierReference> => {
  return pipe(
    Array.head(declaration.extends),
    Option.filter(() => {
      return declaration.extends.length === 1 && Array.isReadonlyArrayEmpty(declaration.body.body);
    }),
    Option.flatMap((heritage) => {
      return helperSchema(context, heritage.expression, heritage.typeArguments);
    }),
  );
};

/**
 * Reports a type named apart from the component's Schema it stands for.
 */
const check = (context: Context, name: ESTree.BindingIdentifier, schema: Option.Option<ESTree.IdentifierReference>) => {
  Option.match(
    Option.filter(schema, (found) => {
      return found.name !== name.name;
    }),
    {
      onNone: Function.constVoid,
      onSome: (found) => {
        context.report({
          data: {
            alias: name.name,
            schema: found.name,
          },
          messageId: 'schemaTypeName',
          node: name,
        });
      },
    },
  );
};

/**
 * Requires the type alias of a component's Schema to have the Schema's name, as `@effect/ui`'s `AGENTS.md` names
 * them ("The Schemas a component defines are `<Component>Props`, `<Component>Model`, `<Component>Message` and
 * `<Component>Events`, exported or not, and the type alias has the same name"): `type NoteEditorModel = typeof
 * NoteEditorModel.Type`, never `type NoteEditorState = typeof NoteEditorModel.Type`. A type and a value may share a
 * name, so a reader finds both under one. The type is read as `typeof X.Type`, `(typeof X)['Type']` or
 * `Schema.Schema.Type<typeof X>`, by a type alias or by an interface that only extends it.
 */
export const uiSchemaTypeName = defineRule({
  create: (context) => {
    return {
      TSInterfaceDeclaration: (node) => {
        check(context, node.id, schemaOfInterface(context, node));
      },
      TSTypeAliasDeclaration: (node) => {
        check(context, node.id, schemaOfType(context, node.typeAnnotation));
      },
    };
  },
  meta: {
    docs: {
      description: "Require the type alias of a component's Props, Model, Message or Events Schema to have the Schema's name.",
    },
    messages: {
      schemaTypeName: '`{{alias}}` is the type of `{{schema}}`. Name it `{{schema}}`: a type alias and a const may share a name.',
    },
    type: 'suggestion',
  },
});
