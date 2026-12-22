import { Function, Match, Option, pipe, String } from 'effect';

/**
 * The languages of the stage's sources.
 */
export type SourceLanguage = 'cpp' | 'csharp' | 'hlsl';

/**
 * The language of a file by its ending, none for a file in another one.
 */
export const languageOf = (file: string): Option.Option<SourceLanguage> => {
  return pipe(
    file,
    String.match(/\.(\w+)$/u),
    Option.flatMap(([, ending]) => {
      return Match.value(ending).pipe(
        Match.whenOr('cpp', 'h', Function.constant(Option.some<SourceLanguage>('cpp'))),
        Match.whenOr('usf', 'ush', Function.constant(Option.some<SourceLanguage>('hlsl'))),
        Match.when('cs', Function.constant(Option.some<SourceLanguage>('csharp'))),
        Match.orElse(Option.none<SourceLanguage>),
      );
    }),
  );
};
