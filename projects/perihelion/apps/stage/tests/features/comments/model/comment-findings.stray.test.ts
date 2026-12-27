import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { reportedRules, reports } from '#tests/helpers/comment-reports.ts';

/**
 * What a finding says of a doc comment that documents nothing.
 */
const STRAY =
  'stray-doc: this doc comment documents no declaration: a definition of what a header declares, a type declared ahead and a friend carry none, a comment that stands apart belongs right above what it documents, and a reason among statements is written in `//`.';

describe('Doc comments that document nothing', () => {
  it('leaves the description of a shader below includes that the C++, which reads it too, passes over', () => {
    const found = reports(
      'StageTwo.ush',
      unindent`
        #pragma once

        #ifndef __cplusplus
        #include "/Project/Perihelion/StageBar.ush"
        #endif

        /**
         * Two bars.
         */

        /**
         * How wide both are.
         */
        static const float StageTwo = StageBarWidth;
      `,
    );

    assert.deepStrictEqual(found, []);
  });

  it('reports one above the definition of what a header declares, and leaves the one above a name the file alone knows', () => {
    const found = reports(
      'Plume.cpp',
      unindent`
        #include "Plume.h"

        namespace Perihelion
        {
        \tnamespace
        \t{
        \t\t/**
        \t\t * How fast a plume rises, metres a second.
        \t\t */
        \t\tdouble Speed()
        \t\t{
        \t\t\treturn 2.0;
        \t\t}
        \t}

        \t/**
        \t * The plume's height at an age, metres.
        \t */
        \tdouble FPlume::Rise(const double Age) const
        \t{
        \t\treturn Speed() * Age;
        \t}
        }
      `,
    );

    assert.deepStrictEqual(found, [`16 ${STRAY}`]);
  });

  it('reports one above a type declared ahead, above a friend, and above an include', () => {
    const found = reports(
      'Plume.h',
      unindent`
        #pragma once

        /**
         * The numbers it rises by.
         */
        #include "Numbers.h"

        /**
         * The wind it leans into.
         */
        class FWind;

        /**
         * A plume over its nozzle.
         */
        class FPlume
        {
        \t/**
        \t * The wind leans it.
        \t */
        \tfriend FWind;
        };
      `,
    );

    assert.deepStrictEqual(found, [`3 ${STRAY}`, `8 ${STRAY}`, `18 ${STRAY}`]);
  });

  it('reports one among the statements of a body, and leaves the one above a lambda held in a named variable', () => {
    const found = reports(
      'Plume.cpp',
      unindent`
        void FPlume::Lift(const double Height)
        {
        \t/**
        \t * The plume's foot, metres.
        \t */
        \tconst auto Foot = [Height]() {
        \t\treturn Height - 1.0;
        \t};

        \t/**
        \t * The renderer draws a plume at its foot.
        \t */
        \tDraw(Foot());
        }
      `,
    );

    assert.deepStrictEqual(found, [`10 ${STRAY}`]);
  });

  it('leaves the comment of a namespace, the description at the head of a file, and a comment that says nothing or is no doc comment', () => {
    const found = reports(
      'Plume.h',
      unindent`
        /**
         * The plumes and what lifts them, as the effects' part reads them.
         */

        #pragma once

        /**
         * The plumes that stand in the air.
         */
        inline namespace Plumes
        {
        }

        /**
         * What lifts them.
         */
        namespace Lift
        {
        }

        /**
         *
         */
        class FWind;

        // The renderer reads this file first, so nothing stands below it.
      `,
    );

    assert.deepStrictEqual(found, []);
  });

  it('says nothing of a file whose brackets it cannot follow, where it cannot tell what a comment documents', () => {
    const found = reportedRules(
      'Plume.cpp',
      unindent`
        void Lift()
        {
        \t/**
        \t * The plume's foot, metres.
        \t */
        \tDraw(;
        }
      `,
    );

    assert.deepStrictEqual(found, ['2 unreadable']);
  });
});
