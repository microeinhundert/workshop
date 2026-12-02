import { Function, Option, pipe, Result, String, Struct } from 'effect';
import { Url } from 'effect/http';

import type { ResultCardImageSchema } from '#src/features/results/model/result-card.ts';

/**
 * The links of an image of the result card, each absent for a link that is not offered.
 */
type CardLinks = Pick<typeof ResultCardImageSchema.Type, 'detailsUrl' | 'downloadUrl'>;

/**
 * The parsed `href` of the link when it is an https URL on the origin without userinfo: the Studio's own pages and
 * files. Anything else, a plain-http, foreign-origin, userinfo-carrying or unparseable link, is none.
 */
export const siteLink = (origin: string, link: string | undefined) => {
  return pipe(
    Option.fromUndefinedOr(link),
    Option.flatMap((address) => {
      return Result.getSuccess(Url.fromString(address));
    }),
    Option.filter(({ origin: linked, protocol }) => {
      return protocol === 'https:' && linked === origin;
    }),
    Option.filter(({ password, username }) => {
      return String.isEmpty(username) && String.isEmpty(password);
    }),
    Option.map(({ href }) => {
      return href;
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
