import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Equivalence, type JsonSchema, Option, Predicate, Schema, SchemaAST, SchemaRepresentation, String } from 'effect';

import { upToComposedLengthReviver } from '#src/shared/model/measure-range.ts';

/**
 * The JSON type of the kinds of schema whose checks say something else for another type.
 */
const JSON_TYPES = LookupTable.make<'Arrays' | 'Number' | 'String', JsonSchema.Type>({
  Arrays: 'array',
  Number: 'number',
  String: 'string',
});

/**
 * A node of a schema with the name of the field it is of, a list's elements by the list's, and the path the names of
 * the fields it holds start with (`heads[]` for the elements of `heads`, empty for a whole command).
 */
interface NamedAst {
  readonly ast: SchemaAST.AST;
  readonly name: string;
  readonly path: string;
}

/**
 * Whether two nodes are one and the same, by reference: two nodes built alike are two.
 */
const isSameNode = Array.containsWith(Equivalence.strictEqual<SchemaAST.AST>());

/**
 * Whether the representation of a check is that of a text that is not empty and has a most characters
 * (`Schema.isBetweenLength` from 1). Its document says the same two numbers and is marked as taking more, since JSON
 * Schema counts code points and the check UTF-16 code units: the reference words them as characters. From 2 on the
 * document halves the least, so that it says another number than the check. The same of a text counted once it is
 * composed ({@link upToComposedLengthReviver}), whose document says its most in a keyword the reference reads.
 */
const isUpToLength = Schema.is(
  Schema.Union([
    Schema.Struct({
      id: Schema.Literal(SchemaRepresentation.isBetweenLengthReviver.id),
      payload: Schema.Struct({
        maximum: Schema.Natural,
        minimum: Schema.Literal(1),
      }),
    }),
    Schema.Struct({
      id: Schema.Literal(upToComposedLengthReviver.id),
      payload: upToComposedLengthReviver.payloadSchema,
    }),
  ]),
);

/**
 * Whether a check has schemas of its own (`Schema.isPropertyNames`).
 */
const hasSchemas = ({ annotations }: SchemaAST.Check<never>) => {
  return Array.isReadonlyArrayNonEmpty(annotations?.representation?.schemas ?? []);
};

/**
 * Whether the JSON Schema document of a node says all of a check of it. A check says what it writes there in its
 * `toJsonSchema` annotation, with a mark (`[…, true]`) where that takes more than the check does; one without the
 * annotation (`Schema.makeFilter`) writes nothing, and a group without it writes what its checks do. One with schemas
 * of its own for the annotation to compile (`Schema.isPropertyNames`) is not asked, since only the document's compiler
 * has them. An annotation that answers a bare `{}` says that the check constrains nothing, and is taken at its word.
 */
const isWritten = (check: SchemaAST.Check<never>, type: JsonSchema.Type | undefined): boolean => {
  if (hasSchemas(check)) {
    return false;
  }

  if (isUpToLength(check.annotations?.representation)) {
    return true;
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
 * Whether a list or a union has checks of the form it is written in
 * (`Schema.flip` moves a list's checks there), which its document leaves out.
 */
const hasEncodingChecks = (ast: SchemaAST.AST) => {
  if (SchemaAST.isArrays(ast) || SchemaAST.isUnion(ast)) {
    return Predicate.isNotUndefined(ast.encodingChecks);
  }

  return false;
};

/**
 * Whether a node is one of the words of a set: a literal that is a text.
 */
const isWord = (ast: SchemaAST.AST) => {
  if (SchemaAST.isLiteral(ast)) {
    return Predicate.isString(ast.literal);
  }

  return false;
};

/**
 * Whether a node is a list: any number of elements of one schema, which a tuple is not.
 */
const isList = ({ elements, rest }: SchemaAST.Arrays) => {
  return Array.isReadonlyArrayEmpty(elements) && Predicate.isTupleOf(rest, 1);
};

/**
 * Whether a node is a struct: fields that all have a text for a name, which a record's and a symbol's are not.
 */
const isStruct = ({ indexSignatures, propertySignatures }: SchemaAST.Objects) => {
  return (
    Array.isReadonlyArrayEmpty(indexSignatures) &&
    Array.every(propertySignatures, ({ name }) => {
      return Predicate.isString(name);
    })
  );
};

/**
 * Whether a node of any kind is a struct.
 */
const isStructNode = (ast: SchemaAST.AST) => {
  if (SchemaAST.isObjects(ast)) {
    return isStruct(ast);
  }

  return false;
};

/**
 * Whether the members of a union are a channel's: a single value,
 * or the struct whose fields spread values or run a phaser.
 */
const isChannel = ({ types: [, programmed] }: SchemaAST.Union) => {
  if (Predicate.isUndefined(programmed) || !SchemaAST.isObjects(programmed)) {
    return false;
  }

  return (
    isStruct(programmed) &&
    Array.some(programmed.propertySignatures, ({ name }) => {
      return name === 'values';
    })
  );
};

/**
 * Whether a node is the 0 a number takes beside its range.
 */
const isOff = (ast: SchemaAST.AST): ast is SchemaAST.Literal => {
  return SchemaAST.isLiteral(ast) && ast.literal === 0;
};

/**
 * Whether the members of a union are those of a number that may be off: 0, and a range.
 */
const isOffOrRanged = ({ types }: SchemaAST.Union) => {
  if (!Predicate.isTupleOf(types, 2)) {
    return false;
  }

  const [off, range] = types;

  return isOff(off) && SchemaAST.isNumber(range);
};

/**
 * Whether the members of a union are all words.
 */
const isWords = ({ types }: SchemaAST.Union) => {
  return Array.every(types, isWord);
};

/**
 * Whether the members of a union are structs of which a value is exactly one.
 */
const isChoice = ({ options, types }: SchemaAST.Union) => {
  return options?.mode === 'oneOf' && Array.every(types, isStructNode);
};

/**
 * The kinds the reference prints whatever they hold: a number (one that may be `NaN` or infinite is written as a union,
 * which the reader of the document refuses), a yes or no, a text, and a suspended schema, which is what it stands for.
 */
const PLAIN_KINDS = [SchemaAST.isNumber, SchemaAST.isBoolean, SchemaAST.isString, SchemaAST.isSuspend];

/**
 * Whether a node is of a kind the reference prints: a plain kind, a word, a set of words, a
 * list, a struct, a channel, a number that may be off or a union of structs that takes exactly
 * one. A kind not named here is not printed, one of a later version of Effect included.
 */
const isPrinted = (ast: SchemaAST.AST) => {
  const isPlain = Array.some(PLAIN_KINDS, (isKind) => {
    return isKind(ast);
  });

  if (isPlain) {
    return true;
  }

  if (SchemaAST.isUnion(ast)) {
    return Array.some([isChannel, isOffOrRanged, isWords, isChoice], (isKind) => {
      return isKind(ast);
    });
  }

  if (SchemaAST.isArrays(ast)) {
    return isList(ast);
  }

  if (SchemaAST.isObjects(ast)) {
    return isStruct(ast);
  }

  return isWord(ast);
};

/**
 * Whether the JSON Schema document of a node says what the node takes: the node is of a kind the
 * reference prints, is not decoded from another form (`Schema.FiniteFromString`), which the
 * document writes as the plain value of that form, and has no check the document leaves out. Of
 * the checks, those of a whole struct are let through, since its fields' descriptions tell them.
 */
const isTold = (ast: SchemaAST.AST) => {
  if (!isPrinted(ast) || Predicate.isNotUndefined(ast.encoding)) {
    return false;
  }

  if (hasEncodingChecks(ast)) {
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
 * The path of a field of a name in what a path leads to.
 */
const pathOf = (path: string, field: string) => {
  if (String.isEmpty(path)) {
    return field;
  }

  return `${path}.${field}`;
};

/**
 * The fields a struct takes, each named by its path: one it names only to forbid it is none.
 */
const fieldsOf = ({ propertySignatures }: SchemaAST.Objects, path: string): readonly NamedAst[] => {
  const taken = Array.filter(propertySignatures, ({ type }) => {
    return !SchemaAST.isNever(type);
  });

  return Array.map(taken, (field) => {
    const held = pathOf(path, String.String(field.name));

    return {
      ast: field.type,
      name: held,
      path: held,
    };
  });
};

/**
 * The members of a union a value is told by: all of them, the range alone of a number that may be off.
 */
const membersOf = (ast: SchemaAST.Union) => {
  if (isOffOrRanged(ast)) {
    return Array.drop(ast.types, 1);
  }

  return ast.types;
};

/**
 * The nodes a told node holds: the elements of a list, the fields of a struct by their paths, the
 * words of a set and members of a union of structs, the range of a number that may be off, and
 * the node a suspended schema stands for, each but a field by the name of the node that holds it.
 */
const heldBy = ({ ast, name, path }: NamedAst): readonly NamedAst[] => {
  /**
   * A node held under the name and at the path of the one that holds it.
   */
  const named = (held: SchemaAST.AST): NamedAst => {
    return {
      ast: held,
      name,
      path,
    };
  };

  if (SchemaAST.isArrays(ast)) {
    return Array.map(ast.rest, (element) => {
      return {
        ast: element,
        name,
        path: `${path}[]`,
      };
    });
  }

  if (SchemaAST.isObjects(ast)) {
    return fieldsOf(ast, path);
  }

  if (SchemaAST.isUnion(ast)) {
    return Array.map(membersOf(ast), named);
  }

  if (SchemaAST.isSuspend(ast)) {
    return [named(ast.thunk())];
  }

  return [];
};

/**
 * The paths of the fields at a node and below it of whose values the reference cannot tell all the schema says. What
 * such a node holds is not walked, since its field is already named, and the words of a set, which are of one field,
 * name it once. `above` holds the nodes on the way down to this one, so that a schema that holds itself is walked once.
 */
export const untoldFields = (node: NamedAst, above: readonly SchemaAST.AST[] = []): readonly string[] => {
  if (isSameNode(above, node.ast)) {
    return [];
  }

  if (!isTold(node.ast)) {
    return [node.name];
  }

  const within = Array.append(above, node.ast);

  const below = Array.flatMap(heldBy(node), (held) => {
    return untoldFields(held, within);
  });

  if (SchemaAST.isUnion(node.ast)) {
    return Array.dedupe(below);
  }

  return below;
};
