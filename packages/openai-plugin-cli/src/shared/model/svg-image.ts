import { Array, Function, Number, Option, pipe, Predicate, Record, Result, String, Tuple } from 'effect';

import { utf8Text } from '#src/shared/model/encoded-text.ts';
import { type ImageInfo, imageProblem, type ImageProblem, requireSides } from '#src/shared/model/image-sides.ts';

/**
 * What comes before an SVG's root element: an XML declaration, comments, processing instructions, a doctype and space.
 */
const SVG_PROLOG = /^(?:\s+|<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>]*>)*/u;

/**
 * The name and attributes of an element's start tag.
 */
const START_TAG = /^<([A-Za-z_][\w.:-]*)(\s[^>]*)?\/?>/u;

/**
 * An attribute and its quoted value.
 */
const ATTRIBUTE = /([\w.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gu;

/**
 * A length an SVG declares: a number, optionally in pixels.
 */
const SVG_LENGTH = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*(?:px)?\s*$/iu;

/**
 * The separators between the numbers of a `viewBox`.
 */
const VIEW_BOX_SEPARATOR = /[\s,]+/u;

/**
 * No text, for a capture group that matched nothing.
 */
const noText = Function.constant('');

/**
 * The attributes of a start tag.
 */
const attributesOf = (tag: string) => {
  return pipe(
    String.matchAll(tag, ATTRIBUTE),
    Array.fromIterable,
    Array.map((match) => {
      return Tuple.make(Option.getOrElse(Array.get(match, 1), noText), match[2] ?? match[3] ?? '');
    }),
    Record.fromEntries,
  );
};

/**
 * The number an SVG length holds, or none when it is no plain number of pixels.
 */
const svgLength = (text: string) => {
  return pipe(String.match(text, SVG_LENGTH), Option.flatMap(Array.get(1)), Option.flatMap(Number.parse));
};

/**
 * The width and height an SVG's `viewBox` declares.
 */
const viewBoxSides = (box: string) => {
  const parts = String.split(String.trim(box), VIEW_BOX_SEPARATOR);

  if (!Predicate.isTupleOf(parts, 4)) {
    return Option.none<readonly [string, string]>();
  }

  return Option.some(Tuple.make(parts[2], parts[3]));
};

/**
 * The declared width and height of an SVG: its `width` and `height`, else the size of its `viewBox`.
 */
const svgDeclaredSides = (attributes: { readonly [name: string]: string }) => {
  return pipe(
    Option.all([Record.get(attributes, 'width'), Record.get(attributes, 'height')]),
    Option.orElse(() => {
      return pipe(Record.get(attributes, 'viewBox'), Option.flatMap(viewBoxSides));
    }),
  );
};

/**
 * Requires declared SVG sides to be positive numbers of pixels within the host's limits.
 */
const requireSvgSides = (declared: readonly [string, string]): Result.Result<ImageInfo, ImageProblem> => {
  const declaredText = `${declared[0]} by ${declared[1]}`;
  const numbers = Option.all([svgLength(declared[0]), svgLength(declared[1])]);

  if (Option.isNone(numbers)) {
    return Result.fail(imageProblem('svg_dimensions_not_numeric', `must declare its size in pixels, not ${declaredText}`));
  }

  if (!Array.every(numbers.value, Number.isGreaterThan(0))) {
    return Result.fail(imageProblem('svg_dimensions_not_positive', `must declare a size above zero, not ${declaredText}`));
  }

  return requireSides('svg', {
    format: 'svg',
    height: numbers.value[1],
    width: numbers.value[0],
  });
};

/**
 * The start tag of an SVG's root element, after its prolog.
 */
const rootTagOf = (bytes: Uint8Array) => {
  return pipe(
    utf8Text(bytes),
    Option.flatMap((text) => {
      return String.match(String.replace(text, SVG_PROLOG, ''), START_TAG);
    }),
  );
};

/**
 * Requires an SVG image to have an `<svg>` root element with a declared square size, and reads that size.
 */
export const requireSvgImage = (bytes: Uint8Array): Result.Result<ImageInfo, ImageProblem> => {
  const root = rootTagOf(bytes);

  if (Option.isNone(root)) {
    return Result.fail(imageProblem('svg_xml_malformed', 'is not well-formed SVG'));
  }

  const name = pipe(root.value, Array.get(1), Option.getOrElse(noText));

  if (pipe(name, String.split(':'), Array.lastNonEmpty) !== 'svg') {
    return Result.fail(imageProblem('svg_root_element_invalid', `must have <svg> as its root element, not <${name}>`));
  }

  return pipe(
    root.value,
    Array.get(2),
    Option.flatMapNullishOr(Function.identity),
    Option.getOrElse(noText),
    attributesOf,
    svgDeclaredSides,
    Option.match({
      onNone: () => {
        return Result.fail(imageProblem('svg_dimensions_missing', 'must declare width and height, or a viewBox'));
      },
      onSome: requireSvgSides,
    }),
  );
};
