import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Array } from 'effect';

import { compactJson } from '#src/shared/model/compact-json.ts';

describe('compactJson', () => {
  it('keeps an object that fits a line on it, and gives each member of a longer one a line of its own', () => {
    const text = compactJson({
      Beams: {
        Beams: 5,
      },
      Pattern: {
        Pattern: 'Line',
      },
      Width: {
        Width: 30,
      },
    });

    assert.strictEqual(
      text,
      unindent`
        {
          "Beams": {"Beams": 5},
          "Pattern": {"Pattern": "Line"},
          "Width": {"Width": 30}
        }
      `,
    );
  });

  it('opens an object or a list that holds one long member on the line of its member', () => {
    const text = compactJson({
      Lasers: [
        {
          Index: 1,
          Parameters: {
            Beams: {
              Beams: 5,
            },
            Pattern: {
              Pattern: 'Line',
            },
          },
        },
      ],
    });

    assert.strictEqual(
      text,
      unindent`
        {"Lasers": [{
          "Index": 1,
          "Parameters": {
            "Beams": {"Beams": 5},
            "Pattern": {"Pattern": "Line"}
          }
        }]}
      `,
    );
  });

  it('counts what stands before a value as part of its line, and keeps plain members together on one', () => {
    const text = compactJson({
      Beams: {
        Beams: 5,
      },
      Color: {
        Color: {
          Blue: 0,
          Green: 1,
          Red: 0,
        },
      },
    });

    assert.strictEqual(
      text,
      unindent`
        {
          "Beams": {"Beams": 5},
          "Color": {"Color": {
            "Blue": 0, "Green": 1, "Red": 0
          }}
        }
      `,
    );
  });

  it('gives each plain member of a list a line of its own where they are too long to share one', () => {
    const text = compactJson({
      Colors: ['Magenta', 'Turquoise', 'Ultraviolet', 'Vermilion'],
    });

    assert.strictEqual(
      text,
      unindent`
        {"Colors": [
          "Magenta",
          "Turquoise",
          "Ultraviolet",
          "Vermilion"
        ]}
      `,
    );
  });

  it('writes an empty object,an empty list and plain values as they are', () => {
    const texts = Array.map([{}, [], 'Crane', 9.4, false], (value) => {
      return compactJson(value);
    });

    assert.deepStrictEqual(texts, ['{}', '[]', '"Crane"', '9.4', 'false']);
  });
});
