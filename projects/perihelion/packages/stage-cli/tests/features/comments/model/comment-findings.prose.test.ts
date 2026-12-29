import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Array } from 'effect';

import { reportedRules, reports } from '#tests/helpers/comment-reports.ts';

/**
 * A function's body with a comment above one statement, whose comment stands on line 3.
 */
const above = (comment: string, statement: string) => {
  return unindent`
    void FPlume::Rise()
    {
    \t// ${comment}
    \t${statement}
    }
  `;
};

/**
 * A documented constant whose comment says the given lines, the first on line 2.
 */
const documenting = (...lines: readonly string[]) => {
  return Array.join(
    [
      '/**',
      ...Array.map(lines, (line) => {
        return ` * ${line}`;
      }),
      ' */',
      'constexpr int32 Count = 1;',
    ],
    '\n',
  );
};

describe('Comment findings in what a comment says', () => {
  it('reports a comment that labels the declarations below it, and leaves the reason of a statement that declares nothing', () => {
    const found = reports(
      'Venue.h',
      unindent`
        namespace Perihelion
        {
        \t// The hall.

        \t/**
        \t * The front edge.
        \t */
        \tinline constexpr double Edge = 5.5;

        \t// The stage.
        \t/**
        \t * The deck's height.
        \t */
        \tinline constexpr double Deck = 1.5;

        \t// The engine packs four floats to a vector.
        \tstatic_assert(sizeof(FVector4f) == 16);
        }
      `,
    );

    assert.deepStrictEqual(found, ['3 inline-comment: the comment labels the declarations below it: remove it, or say it in their doc comments.', '10 inline-comment: the comment labels the declarations below it: remove it, or say it in their doc comments.']);
  });

  it.each([
    {
      label: 'The booth set.',
    },
    {
      label: 'An accent ring',
    },
    {
      label: 'Act',
    },
    {
      label: 'Set up',
    },
    {
      label: '---- Lights ----',
    },
    {
      label: 'End of the lights.',
    },
  ])('reports `$label` as a label of the lines below it', ({ label }) => {
    assert.deepStrictEqual(reports('Plume.cpp', above(label, 'Model.Lift(Height);')), ['3 inline-comment: the comment labels the lines below it: remove it, or name what they do in a function.']);
  });

  it('reports a comment that says again what the statement below it says', () => {
    const repeated = above("Sets the light's intensity.", 'Light.SetIntensity(Flux);');

    assert.deepStrictEqual(reports('Plume.cpp', repeated), ['3 inline-comment: the comment repeats the statement below it: remove it, or say why the statement is there.']);
    assert.deepStrictEqual(reportedRules('Plume.cpp', above('Increment the count', '++Count;')), ['3 inline-comment']);
  });

  it.each([
    {
      reason: 'The baffles are 2.56 m high.',
      statement: 'Light.SetIntensity(Flux);',
    },
    {
      reason: 'The engine only warns here.',
      statement: 'Light.SetIntensity(Flux);',
    },
    {
      reason: 'Not thread-safe.',
      statement: 'Light.SetIntensity(Flux);',
    },
    {
      reason: 'In the order of `Vectors`.',
      statement: 'Light.SetIntensity(Flux);',
    },
    {
      reason: "The light's intensity is in lumens.",
      statement: 'Light.SetIntensity(Flux);',
    },
    {
      reason: 'Over the looms, then down to the deck at either end.',
      statement: 'Light.SetIntensity(Flux);',
    },
    {
      reason: 'The count goes to 8.',
      statement: '++Count;',
    },
    {
      reason: 'The count is `Count`.',
      statement: '++Count;',
    },
  ])('leaves `$reason` above `$statement`, a reason, a figure or a fact the statement does not show', ({ reason, statement }) => {
    assert.deepStrictEqual(reportedRules('Plume.cpp', above(reason, statement)), []);
  });

  it('reports a comment that tells what the code was, or is labelled by an issue, at the line that says so', () => {
    const found = reports('Plume.h', documenting('How many plumes stand.', 'Previously one for', 'each flame.'));

    assert.deepStrictEqual(found, ['3 history: `Previously` tells of another state of the code: say what the thing is now; the change belongs in the commit or an issue.']);
  });

  it.each([
    {
      history: 'It used to be six.',
    },
    {
      history: 'It was renamed for the desk.',
    },
    {
      history: 'The old implementation drew six.',
    },
    {
      history: 'TODO: count the jets.',
    },
    {
      history: '#2448: the count.',
    },
    {
      history: 'Fixes #2448.',
    },
    {
      history: 'It is no longer needed by the lens.',
    },
  ])('reports `$history` as history', ({ history }) => {
    assert.deepStrictEqual(reportedRules('Plume.h', documenting(history)), ['2 history']);
  });

  it.each([
    {
      present: 'The files a run no longer writes are deleted.',
    },
    {
      present: 'A new shot ends the old one.',
    },
    {
      present: 'The mask used to draw the gate.',
    },
    {
      present: 'The `TODO` row.',
    },
    {
      present: 'Off by decision (#2538): it costs 4 ms.',
    },
    {
      present: 'What the pose was before the frame.',
    },
  ])('leaves `$present`, the present told in words that also tell history, a name in backticks or the issue a reason comes from', ({ present }) => {
    assert.deepStrictEqual(reportedRules('Plume.h', documenting(present)), []);
  });

  it('reports a section cited by its heading in quotes, and a citation broken over two lines, which no check of anchors can follow', () => {
    const found = reports('Plume.h', documenting('Laid out as `atlas/CONVENTIONS.md`', '("Layout") says it is.'));

    assert.deepStrictEqual(found, ['2 section-citation: a section is cited by its heading in quotes: write the path from the repository root with its anchor, `<path>.md#<anchor>`.']);
    assert.deepStrictEqual(reportedRules('Plume.h', documenting('See "Layout" in atlas/CONVENTIONS.md.')), ['2 section-citation']);

    assert.deepStrictEqual(reports('Plume.h', documenting('Measured (atlas/docs/', 'nanite.md#2-on-metal).')), ['2 section-citation: the path of a document is broken in two: write it as one word, so the citation can be checked.']);
    assert.deepStrictEqual(reportedRules('Plume.h', documenting('Measured (atlas/docs/ nanite.md#2-on-metal).')), ['2 section-citation']);
    assert.deepStrictEqual(reportedRules('Plume.h', documenting('Laid out as `atlas/CONVENTIONS.md#layout` says, "Layout" being its word.')), []);
  });
});
