import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Array } from 'effect';

import { findingsIn, printedFinding, sortedFindings } from '#src/features/source-lint/model/lint-finding.ts';

/**
 * The stage project's folder in the examples.
 */
const ROOT = '/work/stage';

/**
 * What clang-tidy prints on standard output for a source file with two warnings, one of
 * them with a note and the fix-it excerpt below it, and one compile error in a header.
 */
const CLANG_TIDY_OUTPUT = unindent`
  /work/stage/Source/Perihelion/Private/Score/Cues.cpp:42:7: warning: variable 'Beat' of type 'double' can be declared 'const' [misc-const-correctness]
     42 |       double Beat = Score.Beat();
        |       ^
        |             const
  /work/stage/Source/Perihelion/Public/Score.h:12:2: warning: invalid case style for function 'beatAt' [readability-identifier-naming]
  /work/stage/Source/Perihelion/Public/Score.h:9:1: note: previous declaration is here
  /work/stage/Source/Perihelion/Public/Views.h:3:10: error: 'Missing.h' file not found [clang-diagnostic-error]
`;

describe('Lint finding', () => {
  it('findingsIn reads each warning and error with its place relative to the project, its check and its message, and skips notes and excerpts', () => {
    assert.deepStrictEqual(Array.map(findingsIn(CLANG_TIDY_OUTPUT, ROOT), printedFinding), [
      "Source/Perihelion/Private/Score/Cues.cpp:42:7 misc-const-correctness variable 'Beat' of type 'double' can be declared 'const'",
      "Source/Perihelion/Public/Score.h:12:2 readability-identifier-naming invalid case style for function 'beatAt'",
      "Source/Perihelion/Public/Views.h:3:10 clang-diagnostic-error 'Missing.h' file not found",
    ]);
  });

  it("findingsIn drops a finding outside the project's Source/, as the static analyzer reports in an engine header it reached from the project's code", () => {
    const output = unindent`
      Runtime/Core/Public/Misc/AutomationTest.h:150:1: warning: The value '67108895' provided to the cast expression is not in the valid range of values for 'EAutomationTestFlags' [clang-analyzer-optin.core.EnumCastOutOfRange]
      /engine/Source/Runtime/Core/Public/Misc/Optional.h:5:1: warning: macro is not used [clang-diagnostic-unused-macros]
      /work/stage/Intermediate/Build/Mac/UnrealEditor/Inc/Perihelion/UHT/Score.gen.cpp:20:1: warning: variable 'Z_Construct' is non-const [misc-const-correctness]
      /work/stage/Source/Perihelion/Private/Score/Score.cpp:94:45: warning: use of a signed integer operand with a binary bitwise operator [bugprone-signed-bitwise]
    `;

    assert.deepStrictEqual(Array.map(findingsIn(output, ROOT), printedFinding), ['Source/Perihelion/Private/Score/Score.cpp:94:45 bugprone-signed-bitwise use of a signed integer operand with a binary bitwise operator']);
  });

  it("findingsIn drops a finding inside the expansion of an engine's or the reflection tool's macro, which the project did not write", () => {
    const output = unindent`
      /work/stage/Source/Perihelion/Private/Props/PropsPart.h:20:2: warning: single-argument constructors must be marked explicit to avoid unintentional implicit conversions [misc-explicit-constructor]
         20 |         GENERATED_BODY()
            |         ^
      Runtime/CoreUObject/Public/UObject/ObjectMacros.h:801:29: note: expanded from macro 'GENERATED_BODY'
      /work/stage/Intermediate/Build/Mac/UnrealEditor/Inc/Perihelion/UHT/PropsPart.generated.h:14:1: note: expanded from macro 'FID_PropsPart_h_20_GENERATED_BODY'
      /work/stage/Source/Perihelion/Private/Crowd/CrowdLens.cpp:9:3: warning: boolean expression can be simplified by DeMorgan's theorem [readability-simplify-boolean-expr]
          9 |                 check(Selected.Num() > 0 && Selected.Num() <= MaximumPeople);
            |                 ^
      Runtime/Core/Public/Misc/AssertionMacros.h:244:38: note: expanded from macro 'check'
      note: (skipping 2 expansions in backtrace; use -fmacro-backtrace-limit=0 to see all)
      /work/stage/Source/Perihelion/Private/Score/Score.cpp:94:45: warning: use of a signed integer operand with a binary bitwise operator [bugprone-signed-bitwise]
    `;

    assert.deepStrictEqual(Array.map(findingsIn(output, ROOT), printedFinding), ['Source/Perihelion/Private/Score/Score.cpp:94:45 bugprone-signed-bitwise use of a signed integer operand with a binary bitwise operator']);
  });

  it("findingsIn keeps a finding of the project's own code whose explanation passes through an engine's macro, which places a step of it and not the finding", () => {
    const output = unindent`
      /work/stage/Source/Perihelion/Private/Crowd/CrowdPart.cpp:122:28: warning: function 'Lay' has cognitive complexity of 93 (threshold 25) [readability-function-cognitive-complexity]
        122 | bool UPerihelionCrowdPart::Lay()
            |                            ^
      /work/stage/Source/Perihelion/Private/Crowd/CrowdPart.cpp:126:2: note: +1, including nesting penalty of 0, nesting level increased to 1
        126 |         if (!Crowd || Crowd->Bodies.IsEmpty() || Crowd->Motions.Num() != PerihelionCrowdMotionCount)
            |         ^
      /work/stage/Source/Perihelion/Private/Crowd/CrowdPart.cpp:128:3: note: +2, including nesting penalty of 1, nesting level increased to 2
        128 |                 UE_LOGFMT(LogPerihelionCrowd, Warning, "The crowd {Crowd} has not been generated: the floor stays empty.", CrowdAssets::Path(CrowdAssets::Crowd));
            |                 ^
      Runtime/Core/Public/Logging/StructuredLog.h:49:80: note: expanded from macro 'UE_LOGFMT'
         49 | #define UE_LOGFMT(CategoryName, Verbosity, Format, ...) UE_PRIVATE_LOGFMT_CALL(UE_LOGFMT_EX, (CategoryName, Verbosity, Format UE_PRIVATE_LOGFMT_FIELDS(__VA_ARGS__)))
            |                                                                                ^
    `;

    assert.deepStrictEqual(Array.map(findingsIn(output, ROOT), printedFinding), ["Source/Perihelion/Private/Crowd/CrowdPart.cpp:122:28 readability-function-cognitive-complexity function 'Lay' has cognitive complexity of 93 (threshold 25)"]);
  });

  it("findingsIn drops a finding whose own backtrace, printed before the notes that explain it, lies in the engine's macros, though the explanation names a place in the project's code", () => {
    const output = unindent`
      /work/stage/Source/Perihelion/Private/Air/AirPart.h:28:2: warning: 'UPerihelionAirPart::operator delete' shadows method with the same name in class 'UPerihelionStagePart' [bugprone-derived-method-shadowing-base-method]
         28 |         GENERATED_BODY()
            |         ^
      Runtime/CoreUObject/Public/UObject/ObjectMacros.h:795:43: note: expanded from macro 'BODY_MACRO_COMBINE_INNER'
      note: (skipping 1 expansions in backtrace; use -fmacro-backtrace-limit=0 to see all)
        795 | #define BODY_MACRO_COMBINE_INNER(A,B,C,D) A##B##C##D
            |                                           ^
      Runtime/CoreUObject/Public/UObject/ObjectMacros.h:1943:2: note: expanded from macro 'DECLARE_CLASS2'
       1943 |         inline void operator delete(void* InMem) \
            |         ^
      /work/stage/Source/Perihelion/Public/StagePart.h:31:2: note: previous definition of 'operator delete' is here
         31 |         GENERATED_BODY()
            |         ^
      Runtime/CoreUObject/Public/UObject/ObjectMacros.h:801:29: note: expanded from macro 'GENERATED_BODY'
        801 | #define GENERATED_BODY(...) BODY_MACRO_COMBINE(CURRENT_FILE_ID,_,__LINE__,_GENERATED_BODY);
            |                             ^
    `;

    assert.deepStrictEqual(findingsIn(output, ROOT), []);
  });

  it('findingsIn keeps a finding at a name the project hands to an engine macro, below which clang-tidy notes no expansion, and drops one of the macro itself on the same line', () => {
    const output = unindent`
      /work/stage/Source/Perihelion/Private/Tests/AlternationSpec.cpp:13:19: warning: class 'FAlternationSpec' can be moved into an anonymous namespace to enforce internal linkage [misc-use-internal-linkage]
         13 | BEGIN_DEFINE_SPEC(FAlternationSpec, "Perihelion.Alternation", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
            |                   ^
      /work/stage/Source/Perihelion/Private/Tests/AlternationSpec.cpp:13:19: warning: single-argument constructors must be marked explicit to avoid unintentional implicit conversions [misc-explicit-constructor]
         13 | BEGIN_DEFINE_SPEC(FAlternationSpec, "Perihelion.Alternation", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
            |                   ^
            |                   explicit
      Runtime/Core/Public/Misc/AutomationTest.h:4827:29: note: expanded from macro 'BEGIN_DEFINE_SPEC'
       4827 |                 BEGIN_DEFINE_SPEC_PRIVATE(TClass, PrettyName, TFlags, __FILE__, __LINE__, ##__VA_ARGS__)
            |                                           ^
      Runtime/Core/Public/Misc/AutomationTest.h:4748:3: note: expanded from macro 'BEGIN_DEFINE_SPEC_PRIVATE'
       4748 |                 TClass( const FString& InName ) \
            |                 ^
    `;

    assert.deepStrictEqual(Array.map(findingsIn(output, ROOT), printedFinding), [
      "Source/Perihelion/Private/Tests/AlternationSpec.cpp:13:19 misc-use-internal-linkage class 'FAlternationSpec' can be moved into an anonymous namespace to enforce internal linkage",
    ]);
  });

  it("findingsIn reads past a line of a macro's backtrace that names no place, which begins no explanation of the finding", () => {
    const output = unindent`
      /work/stage/Source/Perihelion/Private/Score/Cues.cpp:30:3: warning: macro argument should be enclosed in parentheses [bugprone-macro-parentheses]
      /work/stage/Source/Perihelion/Private/Score/Cues.h:5:30: note: expanded from macro 'PERIHELION_BEATS'
      note: (skipping 2 expansions in backtrace; use -fmacro-backtrace-limit=0 to see all)
      Runtime/Core/Public/Misc/AssertionMacros.h:244:38: note: expanded from macro 'check'
    `;

    assert.deepStrictEqual(findingsIn(output, ROOT), []);
  });

  it("findingsIn drops a finding whose backtrace names an engine's macro before one of the project's own", () => {
    const output = unindent`
      /work/stage/Source/Perihelion/Private/Score/Cues.cpp:30:3: warning: macro argument should be enclosed in parentheses [bugprone-macro-parentheses]
      Runtime/Core/Public/Misc/AssertionMacros.h:244:38: note: expanded from macro 'check'
      /work/stage/Source/Perihelion/Private/Score/Cues.h:5:30: note: expanded from macro 'PERIHELION_BEATS'
    `;

    assert.deepStrictEqual(findingsIn(output, ROOT), []);
  });

  it("findingsIn keeps a finding inside the project's own macro, and one in the argument of an assertion, which the check reads there by design", () => {
    const output = unindent`
      /work/stage/Source/Perihelion/Private/Score/Cues.cpp:30:3: warning: macro argument should be enclosed in parentheses [bugprone-macro-parentheses]
      /work/stage/Source/Perihelion/Private/Score/Cues.h:5:30: note: expanded from macro 'PERIHELION_BEATS'
      /work/stage/Source/Perihelion/Private/Score/Cues.cpp:41:9: warning: side effect in check() condition discarded in release builds [bugprone-assert-side-effect]
      Runtime/Core/Public/Misc/AssertionMacros.h:244:38: note: expanded from macro 'check'
    `;

    assert.deepStrictEqual(Array.map(findingsIn(output, ROOT), printedFinding), [
      'Source/Perihelion/Private/Score/Cues.cpp:30:3 bugprone-macro-parentheses macro argument should be enclosed in parentheses',
      'Source/Perihelion/Private/Score/Cues.cpp:41:9 bugprone-assert-side-effect side effect in check() condition discarded in release builds',
    ]);
  });

  it('findingsIn reads a message that holds colons and brackets to the check in the last brackets, and skips a line that names no check', () => {
    const output = unindent`
      /work/stage/Source/Perihelion/Private/Score/Cues.cpp:7:3: warning: 'Beats[Index]' reads past the end: index 8, size 8 [clang-analyzer-security.ArrayBound]
      /work/stage/Source/Perihelion/Private/Score/Cues.cpp:9:3: warning: a warning without a check
      /work/stage/Source/Perihelion/Private/Score/Cues.cpp:11:3: warning: a check followed by text [misc-unused-parameters] at the end
    `;

    assert.deepStrictEqual(Array.map(findingsIn(output, ROOT), printedFinding), ["Source/Perihelion/Private/Score/Cues.cpp:7:3 clang-analyzer-security.ArrayBound 'Beats[Index]' reads past the end: index 8, size 8"]);
  });

  it('findingsIn reads nothing from output without a finding', () => {
    assert.deepStrictEqual(findingsIn('', ROOT), []);
    assert.deepStrictEqual(findingsIn('Suppressed 12 warnings (12 in non-user code).\n', ROOT), []);
  });

  it('sortedFindings orders by file, line, column and check, and keeps a finding that several translation units report once', () => {
    const header = findingsIn(CLANG_TIDY_OUTPUT, ROOT);

    const again = findingsIn(
      unindent`
        /work/stage/Source/Perihelion/Public/Score.h:12:2: warning: invalid case style for function 'beatAt' [readability-identifier-naming]
        /work/stage/Source/Perihelion/Public/Score.h:2:10: warning: duplicate include [readability-duplicate-include]
        /work/stage/Source/Perihelion/Public/Score.h:12:2: warning: declaration uses identifier 'beatAt', which is reserved [bugprone-reserved-identifier]
      `,
      ROOT,
    );

    assert.deepStrictEqual(Array.map(sortedFindings([...header, ...again]), printedFinding), [
      "Source/Perihelion/Private/Score/Cues.cpp:42:7 misc-const-correctness variable 'Beat' of type 'double' can be declared 'const'",
      'Source/Perihelion/Public/Score.h:2:10 readability-duplicate-include duplicate include',
      "Source/Perihelion/Public/Score.h:12:2 bugprone-reserved-identifier declaration uses identifier 'beatAt', which is reserved",
      "Source/Perihelion/Public/Score.h:12:2 readability-identifier-naming invalid case style for function 'beatAt'",
      "Source/Perihelion/Public/Views.h:3:10 clang-diagnostic-error 'Missing.h' file not found",
    ]);
  });
});
