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

  it('reports a comment that labels the lines below it, by a name alone, a phase of a test, a rule of dashes or the end of a part', () => {
    const labels = ['The booth set.', 'An accent ring', 'Act', 'Set up', '---- Lights ----', 'End of the lights.'];

    Array.forEach(labels, (label) => {
      assert.deepStrictEqual(reports('Plume.cpp', above(label, 'Model.Lift(Height);')), ['3 inline-comment: the comment labels the lines below it: remove it, or name what they do in a function.'], label);
    });
  });

  it('reports a comment that says again what the statement below it says', () => {
    const repeated = above("Sets the light's intensity.", 'Light.SetIntensity(Flux);');

    assert.deepStrictEqual(reports('Plume.cpp', repeated), ['3 inline-comment: the comment repeats the statement below it: remove it, or say why the statement is there.']);
    assert.deepStrictEqual(reportedRules('Plume.cpp', above('Increment the count', '++Count;')), ['3 inline-comment']);
  });

  it('leaves a comment that gives a reason, a figure or a fact the statement does not show', () => {
    const reasons = ['The baffles are 2.56 m high.', 'The engine only warns here.', 'Not thread-safe.', 'In the order of `Vectors`.', "The light's intensity is in lumens.", 'Over the looms, then down to the deck at either end.'];

    Array.forEach(reasons, (reason) => {
      assert.deepStrictEqual(reportedRules('Plume.cpp', above(reason, 'Light.SetIntensity(Flux);')), [], reason);
    });
    assert.deepStrictEqual(reportedRules('Plume.cpp', above('The count goes to 8.', '++Count;')), []);
    assert.deepStrictEqual(reportedRules('Plume.cpp', above('The count is `Count`.', '++Count;')), []);
  });

  it('reports a comment that tells what the code was, or is labelled by an issue, at the line that says so', () => {
    const found = reports('Plume.h', documenting('How many plumes stand.', 'Previously one for', 'each flame.'));

    assert.deepStrictEqual(found, ['3 history: `Previously` tells of another state of the code: say what the thing is now; the change belongs in the commit or an issue.']);

    Array.forEach(['It used to be six.', 'It was renamed for the desk.', 'The old implementation drew six.', 'TODO: count the jets.', '#2448: the count.', 'Fixes #2448.', 'It is no longer needed by the lens.'], (history) => {
      assert.deepStrictEqual(reportedRules('Plume.h', documenting(history)), ['2 history'], history);
    });
  });

  it('leaves the present told in words that also tell history, a name in backticks and the issue a reason comes from', () => {
    Array.forEach(['The files a run no longer writes are deleted.', 'A new shot ends the old one.', 'The mask used to draw the gate.', 'The `TODO` row.', 'Off by decision (#2538): it costs 4 ms.', 'What the pose was before the frame.'], (present) => {
      assert.deepStrictEqual(reportedRules('Plume.h', documenting(present)), [], present);
    });
  });

  it('reports a section cited by its heading in quotes, and a citation broken over two lines, which no check of anchors can follow', () => {
    const found = reports('Plume.h', documenting('Laid out as `atlas/CONVENTIONS.md`', '("Layout") says.'));

    assert.deepStrictEqual(found, ['2 section-citation: a section is cited by its heading in quotes: write the path from the repository root with its anchor, `<path>.md#<anchor>`.']);
    assert.deepStrictEqual(reportedRules('Plume.h', documenting('See "Layout" in atlas/CONVENTIONS.md.')), ['2 section-citation']);

    assert.deepStrictEqual(reports('Plume.h', documenting('Measured (atlas/docs/', 'nanite.md#2-on-metal).')), ['2 section-citation: the path of a document is broken in two: write it as one word, so the citation can be checked.']);
    assert.deepStrictEqual(reportedRules('Plume.h', documenting('Measured (atlas/docs/ nanite.md#2-on-metal).')), ['2 section-citation']);
    assert.deepStrictEqual(reportedRules('Plume.h', documenting('Laid out as `atlas/CONVENTIONS.md#layout` says, "Layout" being its word.')), []);
  });
});
