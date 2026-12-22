import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, HashSet, type JsonSchema, Option, Predicate, SchemaAST, String } from 'effect';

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
 * annotation (`Schema.makeFilter`) writes nothing, and a group without it writes what its checks do. One with schemas
 * of its own for the annotation to compile (`Schema.isPropertyNames`) is not asked, since only the document's compiler
 * has them. An annotation that answers a bare `{}` says that the check constrains nothing, and is taken at its word.
 */
const isWritten = (check: SchemaAST.Check<never>, type: JsonSchema.Type | undefined): boolean => {
  if (Array.isReadonlyArrayNonEmpty(check.annotations?.representation?.schemas ?? [])) {
    return false;
  }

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
 * Whether a list or a union has checks of the form it is written in (`Schema.flip` moves a list's checks there), which
 * its document leaves out.
 */
const hasEncodingChecks = (ast: SchemaAST.AST) => {
  if (SchemaAST.isArrays(ast) || SchemaAST.isUnion(ast)) {
    return Predicate.isNotUndefined(ast.encodingChecks);
  }

  return false;
};

/**
 * Whether a node takes values it has no name or kind for: a record, whose fields are not named, or any value at all.
 */
const isOpen = (ast: SchemaAST.AST) => {
  if (SchemaAST.isObjects(ast)) {
    return Array.isReadonlyArrayNonEmpty(ast.indexSignatures);
  }

  return SchemaAST.isUnknown(ast) || SchemaAST.isAny(ast);
};

/**
 * Whether the JSON Schema document of a node says what the node takes. It does not say a type of its own
 * (`Schema.URL`), nor a value decoded from another form (`Schema.FiniteFromString`): it writes each as the plain value
 * of that form. Nor does it name what a record or a value of any kind (`Schema.Unknown`) takes: a record of such values
 * reads as an object of no field. Of the checks, those of a whole struct are let through, since its fields'
 * descriptions tell them.
 */
const isTold = (ast: SchemaAST.AST) => {
  if (SchemaAST.isDeclaration(ast) || isOpen(ast)) {
    return false;
  }

  if (Predicate.isNotUndefined(ast.encoding) || hasEncodingChecks(ast)) {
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
 * The nodes a node holds: the elements of a list, the fields of an object by their names, the members of a union and
 * the node a suspended schema stands for, each but a field by the name of the node that holds it.
 */
const heldBy = ({ ast, name }: NamedAst): readonly NamedAst[] => {
  /**
   * A node held under the name of the one that holds it.
   */
  const named = (held: SchemaAST.AST): NamedAst => {
    return {
      ast: held,
      name,
    };
  };

  if (SchemaAST.isArrays(ast)) {
    return Array.map([...ast.elements, ...ast.rest], named);
  }

  if (SchemaAST.isObjects(ast)) {
    return Array.map(ast.propertySignatures, (field) => {
      return {
        ast: field.type,
        name: String.String(field.name),
      };
    });
  }

  if (SchemaAST.isUnion(ast)) {
    return Array.map(ast.types, named);
  }

  if (SchemaAST.isSuspend(ast)) {
    return [named(ast.thunk())];
  }

  return [];
};

/**
 * The names of the fields at a node and below it of whose values the JSON Schema document says less than the schema.
 * `above` holds the nodes on the way down to this one, so that a schema that holds itself is walked once.
 */
export const untoldFields = (node: NamedAst, above = HashSet.empty<SchemaAST.AST>()): readonly string[] => {
  if (HashSet.has(above, node.ast)) {
    return [];
  }

  const own = isTold(node.ast) ? [] : [node.name];
  const within = HashSet.add(above, node.ast);

  const below = Array.flatMap(heldBy(node), (held) => {
    return untoldFields(held, within);
  });

  return [...own, ...below];
};
