import { Array, Effect, pipe, String, Struct } from 'effect';

import { readTools } from '#src/features/map/api/image-tools.ts';
import { drawnMap } from '#src/features/map/lib/drawn-map.ts';
import { blocksOf, type FlowMapDescription } from '#src/features/map/model/flow-map-description.ts';
import { LettersMissing } from '#src/features/map/model/image-failures.ts';
import type { Scheme } from '#src/features/map/model/look.ts';
import { mapWords } from '#src/features/map/model/map-words.ts';

/**
 * How an image of a map is to be.
 */
interface FlowMapImageOptions {
  /**
   * Whether the image shows what the component shows at a press. It leaves it out otherwise.
   */
  readonly isOpen: boolean;
  readonly scheme: Scheme;
  /**
   * How wide the image is, in pixels. Its height follows from what stands on the map.
   */
  readonly width: number;
}

/**
 * A map as an image.
 */
export interface FlowMapImage {
  readonly height: number;
  readonly svg: string;
  readonly width: number;
  /**
   * What the map shows, for the image's alternative text.
   */
  readonly words: string;
}

/**
 * All that an image writes. The marks stand in no words, since a number alone says nothing to whoever does not see it.
 */
const writtenIn = ({ groups }: FlowMapDescription, words: string) => {
  const marks = Array.flatMap(groups, (group) => {
    return Array.flatMap(blocksOf(group), ({ links }) => {
      return Array.map(links, Struct.get('mark'));
    });
  });

  return pipe(marks, Array.join(''), String.concat(words), String.replaceAll(/\s/gu, ''));
};

/**
 * Draws a map as an SVG that loads nothing and holds no script. Its text consists of outlines, so it needs no typeface.
 */
export const flowMapImage = Effect.fn('flowMapImage')(function* (description: FlowMapDescription, { isOpen, scheme, width }: FlowMapImageOptions) {
  const tools = yield* readTools(scheme);
  const words = mapWords(description, isOpen);
  const missing = tools.typesetter.missingIn(writtenIn(description, words));

  if (Array.isReadonlyArrayNonEmpty(missing)) {
    return yield* LettersMissing.make({
      letters: missing,
    });
  }

  const image: FlowMapImage = {
    ...drawnMap(
      description,
      {
        ...tools,
        isOpen,
        width,
      },
      words,
    ),
    width,
    words,
  };

  return image;
});
