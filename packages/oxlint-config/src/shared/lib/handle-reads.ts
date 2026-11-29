import { Array, HashSet, Match, Option, pipe, Result } from 'effect';
import type { ESTree, SourceCode, Variable } from 'vite-plus/lint/plugins';

import { memberName } from './member-name.ts';
import type { PropertyNode } from './node-types.ts';
import { staticKeyName } from './static-name.ts';

/**
 * A read of one output of a process handle: the stream it names (`stdout`, `stderr` or `all`) and the expression that
 * reads it (`handle.stdout`, or a variable destructured from the handle).
 */
export interface StreamRead {
  readonly name: string;
  readonly node: ESTree.Node;
}

/**
 * The members of a handle that hold output a reader has to drain.
 */
const OUTPUT_MEMBERS = HashSet.make('all', 'stderr', 'stdout');

/**
 * The read a use of a handle makes: the member it reads (`handle.stdout`); none when the handle is used any other way,
 * passed to a call or returned, so the code that receives it may read it.
 */
const memberRead = (use: ESTree.Node): Option.Option<StreamRead> => {
  return pipe(
    Option.fromNullishOr(use.parent),
    Option.filter((parent): parent is ESTree.MemberExpression => {
      return parent.type === 'MemberExpression' && parent.object === use;
    }),
    Option.flatMap((member) => {
      return Option.map(memberName(member), (name) => {
        return {
          name,
          node: member,
        };
      });
    }),
  );
};

/**
 * The reads of a handle bound to a plain name, each `handle.stdout`, `handle.stderr` and `handle.all`; none when the
 * handle escapes.
 */
const namedReads = (variable: Variable): Option.Option<readonly StreamRead[]> => {
  const uses = Array.filter(variable.references, (reference) => {
    return !Array.contains(variable.identifiers, reference.identifier);
  });

  return pipe(
    uses,
    Array.map((reference) => {
      return memberRead(reference.identifier);
    }),
    Option.all,
    Option.map(
      Array.filter((read) => {
        return HashSet.has(OUTPUT_MEMBERS, read.name);
      }),
    ),
  );
};

/**
 * The reads of the variable a destructuring binds for one stream: each use of it. A variable that is bound but never
 * used is no read.
 */
const variableReads = (variable: Variable, name: string): readonly StreamRead[] => {
  return Array.filterMap(variable.references, (reference) => {
    if (Array.contains(variable.identifiers, reference.identifier)) {
      return Result.failVoid;
    }

    return Result.succeed({
      name,
      node: reference.identifier,
    });
  });
};

/**
 * The reads of a destructured property that names an output: the reads of the variable it binds to a plain name; none
 * for a default or a nested pattern. A property that is no output holds no reads.
 */
const propertyReads = (variables: readonly Variable[], property: PropertyNode): Option.Option<readonly StreamRead[]> => {
  const key = staticKeyName(property);

  if (Option.isNone(key) || !HashSet.has(OUTPUT_MEMBERS, key.value)) {
    return Option.some<readonly StreamRead[]>([]);
  }

  return Match.value(property.value).pipe(
    Match.discriminator('type')('Identifier', ({ name: bound }) => {
      return pipe(
        Array.findFirst(variables, (variable) => {
          return variable.name === bound;
        }),
        Option.map((variable) => {
          return variableReads(variable, key.value);
        }),
      );
    }),
    Match.orElse(Option.none<readonly StreamRead[]>),
  );
};

/**
 * The reads of what a destructured member binds; none for a rest element.
 */
const memberReads = (variables: readonly Variable[], member: ESTree.ObjectPattern['properties'][number]): Option.Option<readonly StreamRead[]> => {
  return Match.value(member).pipe(
    Match.discriminator('type')('Property', (property) => {
      return propertyReads(variables, property);
    }),
    Match.orElse(Option.none<readonly StreamRead[]>),
  );
};

/**
 * The reads of a handle destructured in its declaration (`const { stdout, stderr } = yield* spawner.spawn(…)`); none
 * for a pattern with a rest element, a default or a nested pattern, which the rule cannot follow.
 */
const patternReads = (sourceCode: SourceCode, declarator: ESTree.VariableDeclarator, pattern: ESTree.ObjectPattern): Option.Option<readonly StreamRead[]> => {
  const variables = sourceCode.getDeclaredVariables(declarator);

  return pipe(
    pattern.properties,
    Array.map((property) => {
      return memberReads(variables, property);
    }),
    Option.all,
    Option.map(Array.flatten),
  );
};

/**
 * The reads of the process handle a declaration binds, through its name or a destructuring; none when they cannot be
 * told (the handle escapes to a call or a return, a rest element).
 */
export const handleReads = (sourceCode: SourceCode, declarator: ESTree.VariableDeclarator): Option.Option<readonly StreamRead[]> => {
  return Match.value(declarator.id).pipe(
    Match.discriminator('type')('ObjectPattern', (pattern) => {
      return patternReads(sourceCode, declarator, pattern);
    }),
    Match.discriminator('type')('Identifier', () => {
      return pipe(Array.head(sourceCode.getDeclaredVariables(declarator)), Option.flatMap(namedReads));
    }),
    Match.orElse(Option.none<readonly StreamRead[]>),
  );
};
