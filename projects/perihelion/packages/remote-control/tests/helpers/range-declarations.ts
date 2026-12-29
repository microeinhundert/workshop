import { Array, Function, Match, Option, Result } from 'effect';

import { COMMAND_RANGES_FILE } from '#tests/helpers/cpp-constants.ts';
import { requireValue, type Resolve } from '#tests/helpers/cpp-expression.ts';
import { requirePaths, type Texts } from '#tests/helpers/cpp-paths.ts';
import { callsOf } from '#tests/helpers/cpp-text.ts';

/**
 * The kinds of declaration that give a range.
 */
type RangedKind = 'ranged' | 'ranged-or-off';

/**
 * A declaration that gives a range.
 */
interface Bounded<Kind extends RangedKind> {
  readonly highest: number;
  readonly kind: Kind;
  readonly lowest: number;
  readonly path: string;
}

/**
 * A field of a command the stage's guard declares in `CommandRanges.cpp`, by its path from the
 * function's name (`SetFixtures.Command.Fixtures[].Parameters.Pan`): one ranged from its lowest
 * to its highest value, alone or with 0 beside the range, one that takes any finite number (the
 * stage wraps it), a head's index within the group its entry names, a text of one character to
 * its longest, an artist's name, a digest, a preset's or a layer's name, or one refused.
 */
export type Declared =
  | Bounded<'ranged'>
  | Bounded<'ranged-or-off'>
  | {
      readonly kind: 'artist-name' | 'digest' | 'group-index' | 'layer-name' | 'preset-name' | 'refused' | 'wrapped';
      readonly path: string;
    }
  | {
      readonly kind: 'free-text';
      readonly longest: number;
      readonly path: string;
    };

/**
 * A kind of declaration and the C++ function that makes it.
 */
interface Declaration {
  readonly kind: Declared['kind'];
  readonly maker: string;
}

/**
 * Every kind of declaration of `CommandRanges.cpp`.
 */
const DECLARATIONS: readonly Declaration[] = [
  { kind: 'ranged', maker: 'Ranged' },
  { kind: 'ranged-or-off', maker: 'RangedOrOff' },
  { kind: 'wrapped', maker: 'Wrapped' },
  { kind: 'free-text', maker: 'FreeText' },
  { kind: 'artist-name', maker: 'ArtistName' },
  { kind: 'digest', maker: 'Digest' },
  { kind: 'group-index', maker: 'GroupIndex' },
  { kind: 'layer-name', maker: 'LayerName' },
  { kind: 'preset-name', maker: 'PresetName' },
  { kind: 'refused', maker: 'Refused' },
];

/**
 * Where a function's declarations are read: the paths its texts name and the resolver of its numbers.
 */
interface Scope {
  readonly resolve: Resolve;
  readonly texts: Texts;
}

/**
 * The argument of a call at an index, empty where the call has none.
 */
const argumentAt = (call: readonly string[], index: number) => {
  return Option.getOrElse(Array.get(call, index), Function.constant(''));
};

/**
 * The value of the bound a call's argument at an index names.
 */
const requireBound = (call: readonly string[], index: number, resolve: Resolve) => {
  return requireValue(
    {
      file: COMMAND_RANGES_FILE,
      text: argumentAt(call, index),
    },
    resolve,
  );
};

/**
 * What makes the declarations of one call of `FreeText`, its longest evaluated.
 */
const requireFreeText = (paths: readonly string[], call: readonly string[], resolve: Resolve) => {
  return (kind: 'free-text') => {
    return Result.map(requireBound(call, 1, resolve), (longest) => {
      return Array.map(paths, (path): Declared => {
        return {
          kind,
          longest,
          path,
        };
      });
    });
  };
};

/**
 * What makes the ranged declarations of one call of `Ranged` or `RangedOrOff`, its bounds evaluated.
 */
const requireRanged = (paths: readonly string[], call: readonly string[], resolve: Resolve) => {
  return (kind: RangedKind) => {
    return Result.map(Result.all([requireBound(call, 1, resolve), requireBound(call, 2, resolve)]), ([lowest, highest]) => {
      return Array.map(paths, (path): Declared => {
        return {
          highest,
          kind,
          lowest,
          path,
        };
      });
    });
  };
};

/**
 * The declarations of one call of `Wrapped`, `ArtistName`,
 * `Digest`, `GroupIndex`, `LayerName`, `PresetName` or `Refused`.
 */
const unrangedAt = (paths: readonly string[], kind: Exclude<Declared['kind'], 'free-text' | RangedKind>) => {
  return Array.map(paths, (path): Declared => {
    return {
      kind,
      path,
    };
  });
};

/**
 * The declarations of one call of a declaration's maker, a path for each its pattern names.
 */
const requireCall = ({ kind }: Declaration, call: readonly string[], scope: Scope) => {
  return Result.flatMap(requirePaths(argumentAt(call, 0), scope.texts), (paths) => {
    return Match.value(kind).pipe(
      Match.when(Match.is('ranged', 'ranged-or-off'), requireRanged(paths, call, scope.resolve)),
      Match.when(Match.is('free-text'), requireFreeText(paths, call, scope.resolve)),
      Match.when(Match.is('wrapped', 'artist-name', 'digest', 'group-index', 'layer-name', 'preset-name', 'refused'), (unranged) => {
        return Result.succeed(unrangedAt(paths, unranged));
      }),
      Match.exhaustive,
    );
  });
};

/**
 * Every declaration a function's body makes itself, its paths and bounds read in the scope given.
 */
export const requireOwn = (body: string, scope: Scope) => {
  const calls = Array.flatMap(DECLARATIONS, (declaration) => {
    return Array.map(callsOf(body, declaration.maker), (call) => {
      return requireCall(declaration, call, scope);
    });
  });

  return Result.map(Result.all(calls), Array.flatten);
};
