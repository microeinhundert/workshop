import { assert, describe, it } from '@effect/vitest';
import { Function, Result } from 'effect';

import { requireSvgImage } from '#src/shared/model/svg-image.ts';
import { problemOf, textBytes } from '#tests/helpers/raster-bytes.ts';

/**
 * The code of a refused SVG, or an empty text for an accepted one.
 */
const codeOf = (svg: string) => {
  return Result.match(requireSvgImage(textBytes(svg)), {
    onFailure: (problem) => {
      return problem.code;
    },
    onSuccess: Function.constant(''),
  });
};

describe('requireSvgImage', () => {
  it('reads the declared width and height', () => {
    assert.deepStrictEqual(
      requireSvgImage(textBytes('<svg width="64" height="64px"></svg>')),
      Result.succeed({
        format: 'svg',
        height: 64,
        width: 64,
      }),
    );
    assert.deepStrictEqual(
      requireSvgImage(textBytes("<svg width='48.0' height=' 48 '/>")),
      Result.succeed({
        format: 'svg',
        height: 48,
        width: 48,
      }),
    );
  });

  it('falls back to the size of the viewBox, split by spaces or commas', () => {
    assert.deepStrictEqual(
      requireSvgImage(textBytes('<svg viewBox="0 0 100 100"></svg>')),
      Result.succeed({
        format: 'svg',
        height: 100,
        width: 100,
      }),
    );
    assert.deepStrictEqual(
      requireSvgImage(textBytes('<svg viewBox=" 0,0, 64 ,64 "></svg>')),
      Result.succeed({
        format: 'svg',
        height: 64,
        width: 64,
      }),
    );
  });

  it('skips a prolog of declaration, comments, doctype and space', () => {
    const prolog = '<?xml version="1.0"?>\n<!-- a -->\n<!DOCTYPE svg PUBLIC "x" "y">\n  <svg width="64" height="64"></svg>';

    assert.strictEqual(codeOf(prolog), '');
  });

  it('accepts a prefixed root element', () => {
    assert.strictEqual(codeOf('<svg:svg width="64" height="64"></svg:svg>'), '');
  });

  it('refuses text that has no root element', () => {
    assert.strictEqual(codeOf('not xml'), 'svg_xml_malformed');
    assert.strictEqual(codeOf(''), 'svg_xml_malformed');
    assert.strictEqual(problemOf(requireSvgImage(new Uint8Array([0xff, 0xfe]))).code, 'svg_xml_malformed');
  });

  it('refuses another root element and names it', () => {
    const result = requireSvgImage(textBytes('<html width="64" height="64"></html>'));

    assert.strictEqual(problemOf(result).code, 'svg_root_element_invalid');
    assert.match(problemOf(result).message, /not <html>/u);
  });

  it('requires a declared size', () => {
    assert.strictEqual(codeOf('<svg></svg>'), 'svg_dimensions_missing');
    assert.strictEqual(codeOf('<svg width="64"></svg>'), 'svg_dimensions_missing');
    assert.strictEqual(codeOf('<svg viewBox="0 0 64"></svg>'), 'svg_dimensions_missing');
  });

  it('requires the size in plain pixels', () => {
    assert.strictEqual(codeOf('<svg width="100%" height="100%"></svg>'), 'svg_dimensions_not_numeric');
    assert.strictEqual(codeOf('<svg width="4em" height="64"></svg>'), 'svg_dimensions_not_numeric');
    assert.strictEqual(codeOf('<svg viewBox="0 0 a b"></svg>'), 'svg_dimensions_not_numeric');
  });

  it('requires a positive size', () => {
    assert.strictEqual(codeOf('<svg width="0" height="0"></svg>'), 'svg_dimensions_not_positive');
    assert.strictEqual(codeOf('<svg width="-64" height="64"></svg>'), 'svg_dimensions_not_positive');
  });

  it('reads an image of any size, square or not', () => {
    assert.strictEqual(codeOf('<svg width="16" height="16"></svg>'), '');
    assert.deepStrictEqual(
      requireSvgImage(textBytes('<svg width="64" height="48"></svg>')),
      Result.succeed({
        format: 'svg',
        height: 48,
        width: 64,
      }),
    );
  });
});
