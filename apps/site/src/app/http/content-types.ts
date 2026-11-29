import { Option, pipe, String } from 'effect';
import { Mime } from 'effect/http';

/**
 * The `Content-Type` of the short plain-text bodies that give the reason for a refusal.
 */
export const PLAIN_TEXT = 'text/plain;charset=UTF-8';

/**
 * Whether a media type is text or JSON, which the Studio serves as UTF-8.
 */
const isUtf8Text = (mime: string) => {
  return pipe(mime, String.startsWith('text/')) || pipe(mime, String.endsWith('+json')) || mime === 'application/json' || mime === 'application/javascript';
};

/**
 * The `Content-Type` of a media type: text and JSON types carry the `utf-8` charset, as the Studio's text is UTF-8;
 * XML names its own encoding and any other type is left as it is.
 */
export const contentTypeOf = (mime: string) => {
  if (pipe(mime, String.includes('charset')) || mime === 'text/xml' || !isUtf8Text(mime)) {
    return mime;
  }

  return `${mime}; charset=utf-8`;
};

/**
 * The `Content-Type` of a file by its name, or none for a name whose type is not known.
 */
export const contentTypeOfName = (name: string) => {
  return Option.map(Mime.getType(name), contentTypeOf);
};

/**
 * Whether caches compress a media type: text and structured-text types do, images and fonts do not.
 */
export const isCompressible = (mime: string) => {
  return pipe(mime, String.startsWith('text/')) || /\+(?:json|text|xml)$/iu.test(mime) || mime === 'application/json' || mime === 'application/javascript' || mime === 'application/xml';
};
