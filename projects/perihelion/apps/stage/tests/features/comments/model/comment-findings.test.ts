import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { String } from 'effect';

import { reportedRules, reports } from '#tests/helpers/comment-reports.ts';

describe('Comment findings', () => {
  it('passes a file whose every declaration carries a block that says what it is', () => {
    const found = reports(
      'Plume.h',
      unindent`
        #pragma once

        /**
         * The plumes that stand in the air.
         */
        namespace Perihelion::Plume
        {
        \t/**
        \t * A plume over its nozzle.
        \t *
        \t * - the stem
        \t * - the cap
        \t */
        \tUSTRUCT()
        \tstruct FPlume
        \t{
        \t\t/**
        \t\t * The stem's radius at its foot, metres.
        \t\t */
        \t\t// NOLINTNEXTLINE(readability-magic-numbers): the maker's own figure.
        \t\tdouble StemRadius = 0.25;
        \t};
        }
      `,
    );

    assert.deepStrictEqual(found, []);
  });

  it('reports a declaration with no comment above it, one whose comment belongs to the line before or stands apart, and one whose comment says nothing', () => {
    const found = reports(
      'Plume.h',
      unindent`
        /**
         * The stem's radius, metres.
         */
        constexpr double StemRadius = 0.25; // The maker's figure.
        constexpr double CapRadius = 0.5;

        /**
         * Everything about the wind.
         */

        constexpr double Wind = 1.0;

        /**
         *
         */
        constexpr double Rain = 1.0;
      `,
    );

    assert.deepStrictEqual(found, [
      '5 missing-doc: `CapRadius` has no doc comment: say what it is or does in a block above it, `/**`, ` * …`, ` */`.',
      '7 stray-doc: this doc comment documents no declaration: a definition of what a header declares, a type declared ahead and a friend carry none, a comment that stands apart belongs right above what it documents, and a reason among statements is written in `//`.',
      '11 missing-doc: `Wind` has no doc comment: say what it is or does in a block above it, `/**`, ` * …`, ` */`.',
      '16 missing-doc: `Rain` has no doc comment: say what it is or does in a block above it, `/**`, ` * …`, ` */`.',
    ]);
  });

  it('reports a doc comment in any form but the block: on one line, with text beside its opener or closer, with its stars out of line, or in slashes', () => {
    const found = reports(
      'Plume.h',
      unindent`
        /** The stem's radius, metres. */
        constexpr double StemRadius = 0.25;

        /** The cap's radius,
         * metres.
         */
        constexpr double CapRadius = 0.5;

        /**
        * The wind, metres a second.
        */
        constexpr double Wind = 1.0;

        // The rain, millimetres an hour.
        constexpr double Rain = 1.0;

        /// The snow, millimetres an hour.
        constexpr double Snow = 1.0;

        /* The hail, millimetres an hour. */
        constexpr double Hail = 1.0;
      `,
    );

    assert.deepStrictEqual(found, [
      '1 doc-form: a doc comment on one line, or beside its opener or closer: write a block, `/**`, ` * …` and ` */` on lines of their own.',
      '4 doc-form: a doc comment on one line, or beside its opener or closer: write a block, `/**`, ` * …` and ` */` on lines of their own.',
      '9 doc-form: a doc comment on one line, or beside its opener or closer: write a block, `/**`, ` * …` and ` */` on lines of their own.',
      '14 doc-form: `Rain` is documented in `//`: write a block, `/**`, ` * …` and ` */` on lines of their own.',
      '17 doc-form: `Snow` is documented in `///`: write a block, `/**`, ` * …` and ` */` on lines of their own.',
      '20 doc-form: `Hail` is documented in `/* … */`: write a block, `/**`, ` * …` and ` */` on lines of their own.',
    ]);
  });

  it("reports the description of a shader in slashes at the head of its file, and a doc comment beside a declaration, which it can't move", () => {
    const found = reports(
      'StagePuff.ush',
      unindent`
        #pragma once

        // A puff of dense fog.

        /**
         * How many reads.
         */
        #define STAGE_PUFF_TAPS 32

        /**
         * A puff's body.
         */
        struct FStagePuff
        {
        \tfloat Body; ///< How deep the ray runs.
        };
      `,
    );

    assert.deepStrictEqual(found, [
      '3 doc-form: the file is described in `//`: write a block, `/**`, ` * …` and ` */` on lines of their own.',
      '15 missing-doc: `Body` has no doc comment: say what it is or does in a block above it, `/**`, ` * …`, ` */`.',
      '15 doc-form: a doc comment beside the code: write it above what it documents, as a block.',
    ]);
  });

  it("reports a member the comment of its type explains by name, at the member, and leaves the names of other types' members alone", () => {
    const found = reports(
      'Plume.h',
      unindent`
        /**
         * A plume (\`FPlume\`): \`StemRadius\` is its foot, \`Rise()\` lifts it, and \`CapRadius\` is another type's.
         */
        struct FPlume
        {
        \t/**
        \t * A plume that is not there.
        \t */
        \tFPlume();

        \t/**
        \t * The stem's radius, metres.
        \t */
        \tdouble StemRadius = 0.25;

        \t/**
        \t * Lifts it.
        \t */
        \tvoid Rise();
        };

        /**
         * A cue: \`Open\` opens the heads.
         */
        enum class ECue
        {
        \t/**
        \t * The heads open.
        \t */
        \tOpen,
        };
      `,
    );

    assert.deepStrictEqual(found, [
      "14 member-doc: `StemRadius` is explained in the comment of `FPlume`: say it in the doc comment of `StemRadius`, and keep the type's about the type as a whole.",
      "19 member-doc: `Rise` is explained in the comment of `FPlume`: say it in the doc comment of `Rise`, and keep the type's about the type as a whole.",
      "30 member-doc: `Open` is explained in the comment of `ECue`: say it in the doc comment of `Open`, and keep the type's about the type as a whole.",
    ]);
  });

  it('reports a line past 120 columns, a tab of its indentation counted as four, once for each comment and at its first wide line', () => {
    const words = String.repeat('the stage plan holds metres and the ', 3);

    const found = reports(
      'Plume.cpp',
      unindent`
        /**
         * ${words}
         */
        static void Rise()
        {
        \t// Short.
        \tLift();

        \t// ${words}fog
        \tLift();

        \t\t// ${words}fogs
        \t\t// ${words}fogs
        \tLift();
        }
      `,
    );

    assert.deepStrictEqual(found, ['12 comment-width: the comment is wider than 120 columns, an indenting tab as 4: wrap it.']);
  });

  it('reports a paragraph that ends in a stray word, and passes one whose last line is half as wide', () => {
    const found = reportedRules(
      'Plume.cpp',
      unindent`
        /**
         * The haze that hangs in the hall and under the
         * roof.
         */
        static void Rise();

        /**
         * The haze that hangs in the hall and under the
         * roof of it, and the wind that moves it.
         */
        static void Fall();
      `,
    );

    assert.deepStrictEqual(found, ['3 comment-balance']);
  });

  it('leaves a directive, a commented argument and the text of a string alone', () => {
    const found = reportedRules(
      'Plume.cpp',
      unindent`
        // clang-format off

        void FPlume::Rise(IConsoleVariable* /*Changed*/)
        {
        \tconst TCHAR* Text = TEXT("/** no comment */ // nor this");
        }

        // clang-format on
      `,
    );

    assert.deepStrictEqual(found, []);
  });

  it('says where it loses the thread of the brackets, since it cannot tell what lies in what past there', () => {
    const found = reports(
      'Plume.cpp',
      unindent`
        #if WITH_EDITOR
        void FPlume::Rise()
        {
        #else
        void FPlume::Fall()
        {
        #endif
        \tLift();
        }
      `,
    );

    assert.deepStrictEqual(found, ['3 unreadable: this bracket has no pair, so what lies below it is not checked: let both branches of an `#if` open and close what they open.']);
  });

  it('reports an issue number in the name of a specification, a group or a case, and none in what a case checks', () => {
    const found = reports(
      'DeskSpec.cpp',
      unindent`
        /**
         * The desk.
         */
        BEGIN_DEFINE_SPEC(FDeskSpec, "Perihelion.Desk.#2101", EAutomationTestFlags::ProductFilter)
        END_DEFINE_SPEC(FDeskSpec)

        void FDeskSpec::Define()
        {
        \tDescribe(TEXT("a desk (#2384)"), [this]() {
        \t\tIt(TEXT("holds a cue")
        \t\t\tTEXT(" once (#2423)"), [this]() {
        \t\t\tTestEqual(TEXT("The answer names #2458"), Desk.Name(), TEXT("#2458"));
        \t\t});
        \t\tIt(TEXT("lights its first of 12 heads"), [this]() {
        \t\t});
        \t});
        }
      `,
    );

    assert.deepStrictEqual(found, [
      '4 spec-name: `#2101` labels a specification: say in its name what the code does now; the issue belongs in the commit.',
      '9 spec-name: `#2384` labels a specification: say in its name what the code does now; the issue belongs in the commit.',
      '11 spec-name: `#2423` labels a specification: say in its name what the code does now; the issue belongs in the commit.',
    ]);
  });
});
