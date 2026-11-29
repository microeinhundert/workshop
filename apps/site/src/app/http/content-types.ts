import { Array, Option, pipe, Predicate, String } from 'effect';
import { Mime } from 'effect/http';

/**
 * The `Content-Type` of the short plain-text bodies that give the reason for a refusal.
 */
export const PLAIN_TEXT = 'text/plain;charset=UTF-8';

/**
 * The `application/` types the Studio serves as UTF-8 text.
 */
const UTF8_APPLICATIONS = ['application/json', 'application/javascript'];

/**
 * The `application/` types caches compress.
 */
const COMPRESSIBLE_APPLICATIONS = [...UTF8_APPLICATIONS, 'application/xml'];

/**
 * Whether a media type is a `text/` type.
 */
const isTextType: Predicate.Predicate<string> = String.startsWith('text/');

/**
 * Whether a media type is text or JSON, which the Studio serves as UTF-8.
 */
const isUtf8Text = (mime: string) => {
  return pipe(
    isTextType,
    Predicate.or(String.endsWith('+json')),
    Predicate.or((type) => {
      return Array.contains(UTF8_APPLICATIONS, type);
    }),
  )(mime);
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
  return pipe(
    isTextType,
    Predicate.or((type) => {
      return /\+(?:json|text|xml)$/iu.test(type);
    }),
    Predicate.or((type) => {
      return Array.contains(COMPRESSIBLE_APPLICATIONS, type);
    }),
  )(mime);
};
