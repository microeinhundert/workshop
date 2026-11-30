import { Option, Predicate, String } from 'effect';

import { optionalHeader } from '#src/app/http/optional-header.ts';
import type { SceneCredit } from '#src/shared/model/scene-credit.ts';

/**
 * A text as a header value: a lone surrogate, which a provider's text may hold and which `encodeURIComponent` throws on,
 * becomes the replacement character first, and the text is percent-encoded.
 */
const encodeText = (text: string) => {
  return encodeURIComponent(String.toWellFormed(text));
};

/**
 * The credit of a download's scene as response headers, percent-encoded since header values are ASCII: the credit line
 * (`x-scene-attribution`), the page of the photograph (`x-scene-source`) and, for a share-alike scene, the warning that
 * the composite carries share-alike obligations (`x-scene-warning`). A download without a scene credit has none.
 */
export const creditHeaders = (credit: SceneCredit | undefined) => {
  if (Predicate.isUndefined(credit)) {
    return {};
  }

  return {
    'x-scene-attribution': encodeText(credit.attribution),
    'x-scene-source': encodeText(credit.sourceUrl),
    ...optionalHeader('x-scene-warning', Option.map(Option.fromUndefinedOr(credit.warning), encodeText)),
  };
};
