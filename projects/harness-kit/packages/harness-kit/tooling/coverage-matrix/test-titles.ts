import { Array, Function, Match, Option, Order, pipe, Predicate, Record, Struct } from 'effect';
import { type Argument, type ArrayExpressionElement, type CallExpression, type Expression, type Node, type ObjectPropertyKind, parseSync, visitorKeys } from 'oxc-parser';

/**
 * A test title as a test file declares it, with where it starts in the file, which orders the titles.
 */
interface DeclaredTitle {
  readonly start: number;
  readonly title: string;
}

/**
 * The names a test is declared with: `it(…)`, `test(…)` and their members (`it.effect(…)`, `it.skip(…)`).
 */
const TEST_FUNCTIONS = ['it', 'test'];

/**
 * The titles in the order the file declares them.
 */
const BY_START: Order.Order<DeclaredTitle> = Order.mapInput(Order.Number, Struct.get('start'));

/**
 * Whether a value is a node of the syntax tree.
 */
const isNode = (value: unknown): value is Node => {
  return Predicate.hasProperty(value, 'type') && Predicate.isString(value.type);
};

/**
 * The nodes one field of a node holds: the node itself, or the nodes among the elements of a list.
 */
const nodesInField = (node: Node, key: string): readonly Node[] => {
  if (!Predicate.hasProperty(node, key)) {
    return [];
  }

  return Array.filter(Array.ensure(node[key]), isNode);
};

/**
 * The nodes right below a node, in source order, read through the visitor keys of its type.
 */
const childNodes = (node: Node): readonly Node[] => {
  const keys = Option.getOrElse(Record.get(visitorKeys, node.type), Function.constant([]));

  return Array.flatMap(keys, (key) => {
    return nodesInField(node, key);
  });
};

/**
 * Whether a node is the identifier of a name.
 */
const isIdentifierNamed = (node: Node, name: string) => {
  return node.type === 'Identifier' && node.name === name;
};

/**
 * The text of a string literal or of a template literal without expressions, or nothing for any other argument.
 */
const literalText = (argument: Argument): Option.Option<string> => {
  return Match.value(argument).pipe(
    Match.discriminator('type')('Literal', ({ value }) => {
      return Option.liftPredicate(value, Predicate.isString);
    }),
    Match.discriminator('type')('TemplateLiteral', ({ expressions, quasis }) => {
      return pipe(
        Array.head(quasis),
        Option.filter(() => {
          return Array.isReadonlyArrayEmpty(expressions);
        }),
        Option.flatMapNullishOr(({ value }) => {
          return value.cooked;
        }),
      );
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Whether a callee is a test function or a member of one (`it`, `it.effect`, `test.skip`), but not its `each`.
 */
const isTestCallee = (callee: Expression): boolean => {
  return Match.value(callee).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      return Array.contains(TEST_FUNCTIONS, name);
    }),
    Match.discriminator('type')('MemberExpression', ({ object, property }) => {
      return isTestCallee(object) && !isIdentifierNamed(property, 'each');
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a callee is the `each` of a test function (`it.each`, `it.effect.each`).
 */
const isEachCallee = (callee: Expression): boolean => {
  return Match.value(callee).pipe(
    Match.discriminator('type')('MemberExpression', ({ object, property }) => {
      return isIdentifierNamed(property, 'each') && isTestCallee(object);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The rows of the table a test call's callee is the `each` call of (`it.each([…])`, `it.effect.each<Row>([…])`), when
 * the table is an array literal.
 */
const eachRows = (callee: Expression): Option.Option<readonly ArrayExpressionElement[]> => {
  return pipe(
    Option.liftPredicate(callee, (node): node is CallExpression => {
      return node.type === 'CallExpression' && isEachCallee(node.callee);
    }),
    Option.flatMap(({ arguments: table }) => {
      return Array.head(table);
    }),
    Option.flatMap((table) => {
      return Match.value(table).pipe(
        Match.discriminator('type')('ArrayExpression', ({ elements }) => {
          return Option.some(elements);
        }),
        Match.orElse(() => {
          return Option.none();
        }),
      );
    }),
  );
};

/**
 * The literal value of a property named `name`, or nothing for any other property.
 */
const nameValue = (property: ObjectPropertyKind): Option.Option<string> => {
  return Match.value(property).pipe(
    Match.discriminator('type')('Property', ({ key, value }) => {
      return pipe(
        Option.liftPredicate(value, () => {
          return isIdentifierNamed(key, 'name');
        }),
        Option.flatMap(literalText),
      );
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * The literal `name` of a row of an `each` table, or nothing when the row has none.
 */
const rowName = (row: ArrayExpressionElement): Option.Option<string> => {
  return Match.value(row).pipe(
    Match.discriminator('type')('ObjectExpression', ({ properties }) => {
      return Array.findFirst(properties, nameValue);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * The titles of the named rows of an `each` table, each as the template and the row's name in brackets.
 */
const rowTitles = (rows: readonly ArrayExpressionElement[], template: string): readonly DeclaredTitle[] => {
  return Array.flatMap(rows, (row) => {
    return pipe(
      Option.fromNullOr(row),
      Option.flatMap(rowName),
      Option.map((name) => {
        return {
          start: row?.start ?? 0,
          title: `${template} [${name}]`,
        };
      }),
      Option.toArray,
    );
  });
};

/**
 * The titles a test call with a literal title declares: its own for `it('…')`, one per named row for an `each` table.
 */
const titlesOf = (call: CallExpression, title: string): readonly DeclaredTitle[] => {
  return Option.match(eachRows(call.callee), {
    onNone: () => {
      if (!isTestCallee(call.callee)) {
        return [];
      }

      return [
        {
          start: call.start,
          title,
        },
      ];
    },
    onSome: (rows) => {
      return rowTitles(rows, title);
    },
  });
};

/**
 * The titles the nodes of a tree declare, depth first.
 */
const nodeTitles = (node: Node): readonly DeclaredTitle[] => {
  const own = Match.value(node).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return pipe(
        Array.head(call.arguments),
        Option.flatMap(literalText),
        Option.match({
          onNone: Function.constant([]),
          onSome: (title) => {
            return titlesOf(call, title);
          },
        }),
      );
    }),
    Match.orElse(Function.constant([])),
  );

  return [...own, ...Array.flatMap(childNodes(node), nodeTitles)];
};

/**
 * The titles of the tests a test file declares: `it(…)`, `it.effect(…)`, `test(…)` and the like with a literal title,
 * and for an `each` table of literal rows (`it.each([…])('<template>', …)`) each row that has a literal `name`, as
 * `<template> [<name>]`.
 */
export const declaredTestTitles = (source: string): readonly string[] => {
  const { program } = parseSync('test.ts', source, {
    lang: 'ts',
  });

  return pipe(nodeTitles(program), Array.sort(BY_START), Array.map(Struct.get('title')));
};
