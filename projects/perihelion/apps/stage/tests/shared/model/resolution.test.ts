import { assert, describe, it } from '@effect/vitest';
import { assertFailure, assertNone } from '@effect/vitest/utils';
import { unexpectedAt } from '@microeinhundert/perihelion-remote-control/testing';
import { Option, Result, Schema } from 'effect';

import { resolutionSwitches, ResolutionText } from '#src/shared/model/resolution.ts';

/**
 * Decodes a resolution as a command line passes it.
 */
const decode = Schema.decodeOption(ResolutionText);

/**
 * Encodes a resolution as a command line writes it.
 */
const encode = Schema.encodeOption(ResolutionText);

/**
 * What a refused resolution says.
 */
const RESOLUTION_FORM = 'Expected <width>x<height>, each a whole number above zero, such as 2560x1440';

/**
 * Decodes any input as a resolution, telling why it is refused.
 */
const decodeUnknown = Schema.decodeUnknownResult(ResolutionText);

/**
 * What a refusal says to a person.
 */
const messageOf = ({ message }: Schema.SchemaError) => {
  return message;
};

/**
 * The resolution of the larger comparison.
 */
const QHD = {
  height: 1440,
  width: 2560,
};

describe('Resolution', () => {
  it('decodes <width>x<height> into a width and a height, and encodes it back', () => {
    assert.deepStrictEqual(decode('2560x1440'), Option.some(QHD));
    assert.deepStrictEqual(encode(QHD), Option.some('2560x1440'));
  });

  it('reads a side written with leading zeros as its number', () => {
    assert.deepStrictEqual(
      decode('0010x0020'),
      Option.some({
        height: 20,
        width: 10,
      }),
    );
  });

  it.each([
    {
      text: '99999999999999999x1080',
    },
    {
      text: '9007199254740993x1',
    },
  ])('refuses "$text", whose side is beyond the safe integers and which the template refuses after the check, saying how a resolution is written', ({ text }) => {
    assertFailure(Result.mapError(decodeUnknown(text), messageOf), RESOLUTION_FORM);
  });

  it.each([
    {
      text: '1e3x1440',
    },
    {
      text: '2560x0',
    },
  ])('refuses "$text", which the check refuses, with the same sentence', ({ text }) => {
    assertFailure(Result.mapError(decodeUnknown(text), messageOf), RESOLUTION_FORM);
  });

  it.each([
    {
      input: 42,
    },
    {
      input: undefined,
    },
  ])('refuses $input, which is no text, with the same sentence', ({ input }) => {
    assertFailure(Result.mapError(decodeUnknown(input), messageOf), RESOLUTION_FORM);
  });

  it("leaves a refusal in encoding the side's own range, naming the side", () => {
    assertFailure(
      Result.mapError(
        Schema.encodeUnknownResult(ResolutionText)({
          height: 1440,
          width: 0,
        }),
        messageOf,
      ),
      unexpectedAt(['width'], '1 or more'),
    );
  });

  it.each([
    {
      text: '2560',
    },
    {
      text: '2560x',
    },
    {
      text: 'x1440',
    },
    {
      text: '2560x0',
    },
    {
      text: '2560x14.5',
    },
    {
      text: 'wide x high',
    },
    {
      text: '-1920x1080',
    },
    {
      text: ' 2560x1440',
    },
    {
      text: '2560x 1440',
    },
    {
      text: '0b101x1440',
    },
  ])('refuses "$text"', ({ text }) => {
    assertNone(decode(text));
  });

  it.each([
    {
      text: '1920.0x1080',
    },
    {
      text: '1920x1080.',
    },
    {
      text: '.5x1080',
    },
    {
      text: '+1920x1080',
    },
    {
      text: '-0x1080',
    },
    {
      text: '1e3x1440',
    },
  ])('refuses "$text", whose side is not written in digits alone, as a count of pixels is', ({ text }) => {
    assertNone(decode(text));
  });

  it("writes a resolution as the engine's -ResX and -ResY switches", () => {
    assert.deepStrictEqual(resolutionSwitches(QHD), ['-ResX=2560', '-ResY=1440']);
  });
});
