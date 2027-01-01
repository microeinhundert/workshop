import { Array, Struct } from 'effect';

import type { MediaFeatures } from '#src/shared/model/media-features.ts';

/**
 * A way a reader's system may be set.
 */
interface StoryMode {
  /**
   * The one feature it differs in.
   */
  readonly features: { readonly [Feature in keyof MediaFeatures]: Pick<MediaFeatures, Feature> }[keyof MediaFeatures];
  readonly name: string;
  /**
   * The rules of axe that cannot be asked there.
   */
  readonly without: readonly string[];
}

/**
 * The ways a reader's system may be set beside the plain one, each by itself.
 */
const STORY_MODES: readonly StoryMode[] = [
  {
    features: {
      contrast: 'more',
    },
    name: 'with higher contrast',
    without: [],
  },
  {
    features: {
      forcedColors: 'active',
    },
    name: 'in forced colours',
    // The colours are the reader's own, and axe measures the page's: it reads
    // `-webkit-text-fill-color`, which a browser does not report as forced.
    without: ['color-contrast'],
  },
  {
    features: {
      motion: 'reduce',
    },
    name: 'with reduced motion',
    without: [],
  },
  {
    features: {
      colorScheme: 'dark',
    },
    name: 'on a dark system',
    without: [],
  },
];

/**
 * The media features under which a story is checked besides its own, by what each is called.
 */
export const modesBeside = (
  own: MediaFeatures,
): readonly (StoryMode & {
  readonly features: MediaFeatures;
})[] => {
  return Array.map(STORY_MODES, ({ features, name, without }) => {
    return {
      features: Struct.assign(own, features),
      name,
      without,
    };
  });
};
