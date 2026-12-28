import { Array, Function, Option, pipe, String } from 'effect';

/**
 * Where the arguments of a story or of its file's meta name the screen.
 */
const NAMED_SCREEN = /^\s+screen: '(?<name>[^']+)',$/mu;

/**
 * Where the options of a story or of a meta end.
 */
const OPTIONS_END = /^\}?\);$/mu;

/**
 * The screen that the options at the start of the text name.
 */
const screenNamed = (text: string) => {
  return pipe(
    Array.headNonEmpty(String.split(text, OPTIONS_END)),
    String.match(NAMED_SCREEN),
    Option.flatMapNullishOr(({ groups }) => {
      return groups?.name;
    }),
  );
};

/**
 * The screens the stories of a module show, by the module's text: the one each names itself, or else the one it takes
 * from the module's meta.
 */
export const storiedScreens = (text: string): readonly string[] => {
  const [beforeStories, ...stories] = String.split(text, 'meta.story(');
  const ofMeta = pipe(String.split(beforeStories, 'preview.meta('), Array.lastNonEmpty, screenNamed);

  return Array.getSomes(
    Array.map(stories, (story) => {
      return Option.orElse(screenNamed(story), Function.constant(ofMeta));
    }),
  );
};
