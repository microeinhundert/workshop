import { Array, HashMap, Option, Order, pipe, String, Tuple } from 'effect';

import type { ShaderFault } from '#src/features/shaders/model/shader-finding.ts';
import { directiveWords, type ShaderReading, type ShaderSet } from '#src/features/shaders/model/shader-reading.ts';
import type { SourceToken } from '#src/features/sources/model/source-tokens.ts';

/**
 * The folder the engine finds the stage's shaders in (`Perihelion::ShaderDirectory`).
 */
const SHADER_DIRECTORY = '/Project/Perihelion/';

/**
 * An include of a shader.
 */
interface Include {
  /**
   * The name of the file, without the folders before it.
   */
  readonly file: string;
  readonly isEngine: boolean;
  readonly path: string;
  readonly token: SourceToken;
}

/**
 * The path an include names.
 */
const INCLUDE = /^#\s*include\s+"([^"]+)"/u;

/**
 * The includes of a shader, in their order.
 */
const includesOf = ({ source }: ShaderReading): readonly Include[] => {
  return Array.flatMap(source.directives, (token) => {
    return pipe(
      String.match(token.text, INCLUDE),
      Option.flatMap(Array.get(1)),
      Option.map((path): Include => {
        return {
          file: Array.lastNonEmpty(String.split(path, '/')),
          isEngine: String.startsWith(path, '/Engine/') || String.startsWith(path, '/Plugin/'),
          path,
          token,
        };
      }),
      Option.toArray,
    );
  });
};

/**
 * A fault of an include.
 */
const includeFault = ({ token }: Include, message: string): ShaderFault => {
  return {
    message,
    rule: 'include',
    token,
  };
};

/**
 * What is wrong with an include by the one before it, none where they stand in their order.
 */
const orderFault = (before: Include, include: Include): Option.Option<ShaderFault> => {
  if (include.isEngine) {
    return Option.liftPredicate(includeFault(include, 'the engine’s includes stand first, in a block of their own.'), () => {
      return !before.isEngine;
    });
  }

  return Option.liftPredicate(includeFault(include, `\`${include.file}\` stands below \`${before.file}\`: sort the stage’s includes by name.`), () => {
    return !before.isEngine && Order.isGreaterThan(String.Order)(before.file, include.file);
  });
};

/**
 * The includes out of order: the engine's first, as its own shaders order
 * them, since some rely on what stands above them, then the stage's by name.
 */
const orderFaults = (includes: readonly Include[]): readonly ShaderFault[] => {
  return Array.getSomes(
    Array.map(includes, (include, index) => {
      return Option.flatMap(Array.get(includes, index - 1), (before) => {
        return orderFault(before, include);
      });
    }),
  );
};

/**
 * The engine's stand-ins for the functions a vertex factory leaves out, which have to stand below those it has.
 */
const DEFAULT_INTERFACE = 'VertexFactoryDefaultInterface.ush';

/**
 * The includes by another path than the engine's own for the file, out of order, or below what the file says of itself.
 */
export const oddIncludes = (reading: ShaderReading): readonly ShaderFault[] => {
  const includes = Array.filter(includesOf(reading), ({ file }) => {
    return file !== DEFAULT_INTERFACE;
  });

  const paths = Array.flatMap(includes, (include) => {
    const whole = String.concat(SHADER_DIRECTORY, include.file);

    if (include.isEngine || include.path === whole) {
      return [];
    }

    return [includeFault(include, `\`${include.path}\` is found beside this file alone: write its whole path, \`${whole}\`.`)];
  });

  const late = Array.flatMap(includes, (include) => {
    const isLate = Array.some([...Array.take(reading.source.comments, 1), ...Array.take(reading.source.code, 1)], ({ start }) => {
      return start < include.token.start;
    });

    if (!isLate) {
      return [];
    }

    return [includeFault(include, 'this include stands below the description or the code: move it up, below the guard.')];
  });

  return [...paths, ...orderFaults(includes), ...late];
};

/**
 * The words a shader uses in its code and its directives, each with its token, in their order.
 */
const usedWords = ({ source }: ShaderReading): readonly (readonly [string, SourceToken])[] => {
  const inCode = Array.map(source.code, (token) => {
    return Tuple.make(token.text, token);
  });

  const inDirectives = Array.flatMap(source.directives, (token) => {
    return Array.map(directiveWords(token), (word) => {
      return Tuple.make(word, token);
    });
  });

  return [...inCode, ...inDirectives];
};

/**
 * What a shader uses of another: the other's file, the first word of it used and where.
 */
interface Use {
  readonly file: string;
  readonly token: SourceToken;
  readonly word: string;
}

/**
 * The first use a shader makes of each other shader of the stage.
 */
const usesOf = (reading: ShaderReading, { declaredIn }: ShaderSet): readonly Use[] => {
  const uses = Array.flatMap(usedWords(reading), ([word, token]) => {
    return pipe(
      HashMap.get(declaredIn, word),
      Option.filter((file) => {
        return file !== reading.file;
      }),
      Option.map((file): Use => {
        return {
          file,
          token,
          word,
        };
      }),
      Option.toArray,
    );
  });

  return Array.dedupeWith(uses, (first, second) => {
    return first.file === second.file;
  });
};

/**
 * What a shader uses without including the file that declares
 * it, once for each file, and the includes it uses nothing of.
 */
export const unevenIncludes = (reading: ShaderReading, set: ShaderSet): readonly ShaderFault[] => {
  const includes = includesOf(reading);
  const uses = usesOf(reading, set);

  const missing = Array.flatMap(uses, ({ file, token, word }): readonly ShaderFault[] => {
    const isIncluded = Array.some(includes, (include) => {
      return include.file === file;
    });

    if (isIncluded) {
      return [];
    }

    return [
      {
        message: `\`${word}\` is declared in \`${file}\`, which this file reaches only by another’s includes: add \`#include "${SHADER_DIRECTORY}${file}"\`.`,
        rule: 'include',
        token,
      },
    ];
  });

  const idle = Array.flatMap(includes, (include) => {
    const isUsed = Array.some(uses, ({ file }) => {
      return file === include.file;
    });

    if (include.isEngine || isUsed) {
      return [];
    }

    return [includeFault(include, `nothing of \`${include.file}\` is used here: remove the include.`)];
  });

  return [...missing, ...idle];
};
