import { Array, Function, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { namedDefinition } from '../called-definition.ts';
import { listContainsNode } from '../node-types.ts';
import type { References } from '../references.ts';
import { unwrapSyntax } from '../typed-wrappers.ts';
import { isConstruction, mayGiveFailure } from './failure-constructions.ts';
import { alternativesOf, heldBy } from './held-values.ts';

/**
 * How many names a value is followed through to what it stands for, which ends a constant that names itself.
 */
const DEPTH_LIMIT = 10;

/**
 * What a search for a failure knows: whether it found one, and what it looked into already.
 */
interface Search {
  readonly found: boolean;
  readonly seen: readonly ESTree.Node[];
}

/**
 * What a value stands for: what the `const` of the file it names holds, through further names, else itself.
 */
const standsFor = (references: References, value: ESTree.Node, depth = 0): ESTree.Node => {
  const written = unwrapSyntax(value);

  if (depth > DEPTH_LIMIT) {
    return written;
  }

  return Option.match(namedDefinition(references.sourceCode, written), {
    onNone: Function.constant(written),
    onSome: (definition) => {
      return standsFor(references, definition, depth + 1);
    },
  });
};

/**
 * Goes on with a search in a value: what it stands for, then what that holds ({@link heldBy}) and gives on each branch
 * of a conditional. What a `const` stands for is looked into once, however many values name it, so the search takes a
 * step per value the file writes and ends where constants name each other.
 */
const searched = (references: References, search: Search, value: ESTree.Node): Search => {
  const written = standsFor(references, value);

  if (search.found || listContainsNode(search.seen, written)) {
    return search;
  }

  const seen = Array.append(search.seen, written);

  if (isConstruction(written) && mayGiveFailure(references, written)) {
    return {
      found: true,
      seen,
    };
  }

  const held = heldBy(references, written, (spread) => {
    return standsFor(references, spread);
  });

  const branches = Array.filter(alternativesOf(written), (alternative) => {
    return alternative !== written;
  });

  const next: Search = {
    found: false,
    seen,
  };

  return Array.reduce([...held, ...branches], next, (before, part) => {
    return searched(references, before, part);
  });
};

/**
 * Whether a value is a failure or holds one ({@link heldBy}), on one branch of a conditional at least, in place, by a
 * `const` or by a function of the file. A field read from a failure, or what another function makes of one, is none.
 */
export const holdsFailure = (references: References, value: ESTree.Node): boolean => {
  const { found } = searched(
    references,
    {
      found: false,
      seen: [],
    },
    value,
  );

  return found;
};
