import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, type JsonSchema, Option, Predicate, SchemaAST, String } from 'effect';

/**
 * The JSON type of the kinds of schema whose checks say something else for another type.
 */
const JSON_TYPES = LookupTable.make<'Arrays' | 'Number' | 'String', JsonSchema.Type>({
  Arrays: 'array',
  Number: 'number',
  String: 'string',
});

/**
 * A node of a schema with the name of the field it is of, a list's elements by the list's.
 */
interface NamedAst {
  readonly ast: SchemaAST.AST;
  readonly name: string;
}

/**
 * Whether the JSON Schema document of a node says all of a check of it. A check says what it writes there in its
 * `toJsonSchema` annotation, with a mark (`[…, true]`) where that takes more than the check does; one without the
 * annotation (`Schema.makeFilter`) writes nothing, and a group without it writes what its checks do.
 */
const isWritten = (check: SchemaAST.Check<never>, type: JsonSchema.Type | undefined): boolean => {
  const written = check.annotations?.toJsonSchema?.({
    schemas: [],
    type,
  });

  if (Predicate.isNotUndefined(written)) {
    return !Array.isArray(written);
  }

  return (
    Predicate.isTagged(check, 'FilterGroup') &&
    Array.every(check.checks, (held) => {
      return isWritten(held, type);
    })
  );
};

/**
 * Whether the JSON Schema document of a node says what the node takes: it says a type of its own (`Schema.URL`) and a
 * value decoded from another form (`Schema.FiniteFromString`) as the plain value they are written as. A check of a
 * whole object is let through, since its fields' descriptions tell it.
 */
const isTold = (ast: SchemaAST.AST) => {
  if (SchemaAST.isDeclaration(ast) || Predicate.isNotUndefined(ast.encoding)) {
    return false;
  }

  const type = Option.getOrUndefined(JSON_TYPES.lookup(ast._tag));

  return (
    SchemaAST.isObjects(ast) ||
    Array.every(ast.checks ?? [], (check) => {
      return isWritten(check, type);
    })
  );
};

/**
 * The nodes a node holds: the elements of a list, and the fields of an object by their names.
 */
const heldBy = ({ ast, name }: NamedAst): readonly NamedAst[] => {
  if (SchemaAST.isArrays(ast)) {
    return Array.map([...ast.elements, ...ast.rest], (element) => {
      return {
        ast: element,
        name,
      };
    });
  }

  if (SchemaAST.isObjects(ast)) {
    return Array.map(ast.propertySignatures, (field) => {
      return {
        ast: field.type,
        name: String.String(field.name),
      };
    });
  }

  return [];
};

/**
 * The names of the fields at a node and below it of whose values the JSON Schema document says less than the schema.
 */
export const untoldFields = (node: NamedAst): readonly string[] => {
  const own = isTold(node.ast) ? [] : [node.name];

  return [...own, ...Array.flatMap(heldBy(node), untoldFields)];
};
