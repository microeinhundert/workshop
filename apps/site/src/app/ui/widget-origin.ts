import { Function, Option, Schema } from 'effect';

import { OriginSchema, STUDIO_ORIGIN, STUDIO_ORIGIN_META } from '#src/shared/model/studio-origin.ts';

/**
 * Whether a value is an origin the widget can open links on.
 */
const isOrigin = Schema.is(OriginSchema);

/**
 * The origin the widget opens links on: the content of the `studio-origin` meta element the server wrote into the HTML
 * it served the widget in, or the Studio's own origin (`STUDIO_ORIGIN`) when the document carries none or one that is no
 * https origin.
 */
export const pinnedOrigin = (content: Option.Option<string>) => {
  return Option.filter(content, isOrigin).pipe(Option.getOrElse(Function.constant(STUDIO_ORIGIN)));
};

/**
 * The origin the widget in `document` opens links on: {@link pinnedOrigin} of the content of the document's
 * `studio-origin` meta element.
 */
export const documentOrigin = (document: Pick<Document, 'querySelector'>) => {
  const content = Option.fromNullishOr(document.querySelector(`meta[name="${STUDIO_ORIGIN_META}"]`)).pipe(
    Option.flatMap((element) => {
      return Option.fromNullishOr(element.getAttribute('content'));
    }),
  );

  return pinnedOrigin(content);
};
