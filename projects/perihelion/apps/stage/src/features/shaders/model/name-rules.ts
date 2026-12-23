import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Match, Option, pipe, String } from 'effect';

import type { ShaderFault } from '#src/features/shaders/model/shader-finding.ts';
import { type DeclaredName, isGlobal } from '#src/features/shaders/model/shader-names.ts';
import type { ShaderReading } from '#src/features/shaders/model/shader-reading.ts';

/**
 * Names made of whole words in PascalCase, a boolean's after its `b`.
 */
const PASCAL_CASE = /^b?[A-Z][A-Za-z\d]*$/u;

/**
 * The words of a name in PascalCase: a run of capitals is one, up to the capital that starts the next.
 */
const NAME_WORDS = /[A-Z]+(?![a-z])\d*|[A-Z][a-z\d]*/gu;

/**
 * The words that names shorten, each with the whole word. The engine's and HLSL's own (`Tan`, `Cos`, `Erf`, `Mip`) are
 * the names of what they are.
 */
const SHORTENED_WORDS = LookupTable.make({
  Cm: 'Centimetres',
  Col: 'Colour',
  Coord: 'Coordinates',
  Coords: 'Coordinates',
  Dir: 'Direction',
  Dist: 'Distance',
  Idx: 'Index',
  Len: 'Length',
  Num: 'Count',
  Pos: 'Position',
  Tex: 'Texture',
  Tmp: 'Temporary',
  UV: 'Coordinates',
  Vec: 'Vector',
});

/**
 * The shaders every custom expression of a material includes, whose names carry the project's.
 */
const SHARED_SHADERS = ['PerihelionCommon.ush', 'ShowState.ush'];

/**
 * A fault at the token of a name.
 */
const faultAt = ({ token }: DeclaredName, rule: ShaderFault['rule'], message: string): ShaderFault => {
  return {
    message,
    rule,
    token,
  };
};

/**
 * What is wrong with a name as a word, none where it is one: its length, its case, or a word it shortens.
 */
const wordFault = (name: string): Option.Option<string> => {
  if (String.length(name) === 1) {
    return Option.some(`\`${name}\` is one letter: name what it holds in whole words.`);
  }

  if (!PASCAL_CASE.test(name)) {
    return Option.some(`\`${name}\` is not in PascalCase, in which the stage writes every name but a macro: write \`${String.capitalize(name)}\`.`);
  }

  return pipe(
    Array.fromIterable(String.matchAll(name, NAME_WORDS)),
    Array.findFirst(([word]) => {
      return Option.map(SHORTENED_WORDS.lookup(word), (whole) => {
        return `\`${name}\` shortens a word: write \`${whole}\` for \`${word}\`.`;
      });
    }),
  );
};

/**
 * The names that are no whole words in PascalCase.
 */
export const shortenedNames = ({ names }: ShaderReading): readonly ShaderFault[] => {
  return Array.flatMap(names, (name) => {
    return pipe(
      wordFault(name.token.text),
      Option.map((message) => {
        return faultAt(name, 'name', message);
      }),
      Option.toArray,
    );
  });
};

/**
 * The prefix of the names a shader declares for every file that includes it.
 */
const prefixOf = ({ file }: ShaderReading) => {
  if (Array.contains(SHARED_SHADERS, file)) {
    return 'Perihelion';
  }

  return 'Stage';
};

/**
 * A name's own words: a struct's without the `F` the engine writes before one.
 */
const bareName = ({ role, token }: DeclaredName) => {
  if (role !== 'struct') {
    return token.text;
  }

  return String.replace(token.text, /^F(?=[A-Z])/u, '');
};

/**
 * What stands before a name's own words: the `F` of a struct.
 */
const markOf = ({ role }: DeclaredName) => {
  if (role !== 'struct') {
    return '';
  }

  return 'F';
};

/**
 * The names global to every file that includes a shader that do not say whose they are. The names of a layout the C++
 * reads too stand in a namespace there, and those of a `.usf` in no other file.
 */
export const unprefixedNames = (reading: ShaderReading): readonly ShaderFault[] => {
  if (!reading.isIncluded || String.endsWith(reading.file, 'Layout.ush')) {
    return [];
  }

  const prefix = prefixOf(reading);

  return Array.flatMap(reading.names, (name) => {
    const bare = bareName(name);
    const isPrefixed = name.token.text === String.concat(markOf(name), bare) && String.startsWith(bare, prefix);

    if (!isGlobal(name) || isPrefixed) {
      return [];
    }

    const whole = pipe(markOf(name), String.concat(prefix), String.concat(String.replace(bare, prefix, '')));

    return [faultAt(name, 'prefix', `\`${name.token.text}\` is global to every shader and material that includes this file: write \`${whole}\`.`)];
  });
};

/**
 * The booleans whose names do not say that they are, functions that answer one aside.
 */
export const plainBooleans = ({ names }: ShaderReading): readonly ShaderFault[] => {
  return Array.flatMap(names, (name) => {
    const { text } = name.token;

    if (name.type !== 'bool' || name.role === 'function' || /^b(?:Is|Has|Should)[A-Z]/u.test(text)) {
      return [];
    }

    return [faultAt(name, 'boolean-name', `\`${text}\` is a bool: start its name with \`bIs\`, \`bHas\` or \`bShould\`.`)];
  });
};

/**
 * The samplers that do not follow the texture they read, named after it.
 */
export const misnamedSamplers = ({ names }: ShaderReading): readonly ShaderFault[] => {
  return Array.flatMap(names, (sampler, index) => {
    const { text } = sampler.token;

    const read = Option.match(Array.get(names, index - 1), {
      onNone: Function.constant(''),
      onSome: ({ token }) => {
        return token.text;
      },
    });

    if (sampler.type !== 'SamplerState' || sampler.role !== 'parameter' || text === String.concat(read, 'Sampler')) {
      return [];
    }

    return [faultAt(sampler, 'sampler-name', `\`${text}\` reads the texture \`${read}\`: name it \`${read}Sampler\`, as a material hands the two to its HLSL, and let it follow the texture.`)];
  });
};

/**
 * What to do about a word that says how a parameter is passed.
 */
const passingFault = (word: string) => {
  return Match.value(word).pipe(
    Match.when('in', Function.constant('every parameter is passed in, so drop it.')),
    Match.when('const', Function.constant('a parameter is a copy of its own, so drop it.')),
    Match.orElse(Function.constant('return what the function makes, in a struct where that is several values.')),
  );
};

/**
 * The parameters that say how they are passed. The entry of a `.usf` answers through what the engine asks of it.
 */
export const passedParameters = ({ isIncluded, names }: ShaderReading): readonly ShaderFault[] => {
  if (!isIncluded) {
    return [];
  }

  return Array.flatMap(names, (name) => {
    if (name.role !== 'parameter') {
      return [];
    }

    return Array.map(name.qualifiers, ({ text }) => {
      return faultAt(name, 'parameter', `\`${text}\` before \`${name.token.text}\`: ${passingFault(text)}`);
    });
  });
};
