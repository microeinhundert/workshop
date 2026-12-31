import { Array, Data, Function } from 'effect';

import { countOf } from '#src/shared/model/wording.ts';

/**
 * What the page can say about what waits for the owner: nothing yet, nothing at all, nothing for sure, or how much.
 */
export type Headline = Data.TaggedEnum<{
  readonly Incomplete: { readonly [Key in never]: never };
  readonly Known: {
    readonly mergeCount: number;
    readonly taskCount: number;
    readonly workingCount: number;
  };
  readonly Loading: { readonly [Key in never]: never };
  readonly Lost: { readonly [Key in never]: never };
}>;

/**
 * Makes a headline and tells its states apart.
 */
export const Headline = Data.taggedEnum<Headline>();

/**
 * How much waits for the owner.
 */
const dueWords = ({ mergeCount, taskCount }: Data.TaggedEnum.Value<Headline, 'Known'>) => {
  const merges = mergeCount === 0 ? [] : [countOf(mergeCount, 'merge', 'merges')];
  const steps = taskCount === 0 ? [] : [countOf(taskCount, 'step', 'steps')];
  const parts = [...merges, ...steps];

  if (Array.isReadonlyArrayEmpty(parts)) {
    return 'Nothing for you right now';
  }

  return `${Array.join(parts, ' and ')} for you`;
};

/**
 * The first words of the page.
 */
export const headlineWords = (headline: Headline): string => {
  return Headline.$match(headline, {
    Incomplete: Function.constant('A part of the dashboard is missing'),
    Known: dueWords,
    Loading: Function.constant('Loading…'),
    Lost: Function.constant('The dashboard did not load'),
  });
};
