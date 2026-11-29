import { Array, Option, pipe, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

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
 * The Schema a type alias reads the type of, when it is `typeof <Schema>.Type` of a component's Schema.
 */
const schemaOfType = (type: ESTree.TSType): Option.Option<ESTree.IdentifierReference> => {
  if (type.type !== 'TSTypeQuery' || type.exprName.type !== 'TSQualifiedName') {
    return Option.none();
  }

  const { left, right } = type.exprName;

  if (left.type !== 'Identifier' || right.name !== TYPE_MEMBER || !isComponentSchema(left.name)) {
    return Option.none();
  }

  return Option.some(left);
};

/**
 * Requires the type alias of a component's Schema to have the Schema's name, as `@effect/ui`'s `AGENTS.md` names
 * them ("The Schemas a component defines are `<Component>Props`, `<Component>Model`, `<Component>Message` and
 * `<Component>Events`, exported or not, and the type alias has the same name"): `type NoteEditorModel = typeof
 * NoteEditorModel.Type`, never `type NoteEditorState = typeof NoteEditorModel.Type`. A type and a value may share a
 * name, so a reader finds both under one.
 */
export const uiSchemaTypeName = defineRule({
  create: (context) => {
    return {
      TSTypeAliasDeclaration: (node) => {
        const schema = schemaOfType(node.typeAnnotation);

        if (Option.isNone(schema) || schema.value.name === node.id.name) {
          return;
        }

        context.report({
          data: {
            alias: node.id.name,
            schema: schema.value.name,
          },
          messageId: 'schemaTypeName',
          node: node.id,
        });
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
