import { Function, Option, pipe, Result, Struct } from 'effect';
import { Url } from 'effect/http';

import type { ResultCardImageSchema } from '#src/features/results/model/result-card.ts';

/**
 * The links of an image of the result card, each absent for a link that is not offered.
 */
type CardLinks = Pick<typeof ResultCardImageSchema.Type, 'detailsUrl' | 'downloadUrl'>;

/**
 * The link when it is an https URL on the origin: the Studio's own pages and files. Anything else, a plain-http,
 * foreign-origin or unparseable link, is none.
 */
const siteLink = (origin: string, link: string | undefined) => {
  return pipe(
    Option.fromUndefinedOr(link),
    Option.filter((address) => {
      return pipe(
        Url.fromString(address),
        Result.getSuccess,
        Option.exists(({ origin: linked, protocol }) => {
          return protocol === 'https:' && linked === origin;
        }),
      );
    }),
  );
};

/**
 * The image with only the links it may offer: those that are https URLs on the origin. A link that fails stays out of
 * the image, so the card draws no button for it.
 */
export const withSiteLinks = (origin: string, image: typeof ResultCardImageSchema.Type): typeof ResultCardImageSchema.Type => {
  const details = Option.match(siteLink(origin, image.detailsUrl), {
    onNone: Function.constant<CardLinks>({}),
    onSome: (detailsUrl): CardLinks => {
      return {
        detailsUrl,
      };
    },
  });

  const download = Option.match(siteLink(origin, image.downloadUrl), {
    onNone: Function.constant<CardLinks>({}),
    onSome: (downloadUrl): CardLinks => {
      return {
        downloadUrl,
      };
    },
  });

  return pipe(image, Struct.omit(['detailsUrl', 'downloadUrl']), Struct.assign(details), Struct.assign(download));
};
