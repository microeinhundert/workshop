import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { declaredNames } from '#tests/helpers/declared-names.ts';

describe('Source declarations by what stands before and after their names', () => {
  it('finds a variable whose type is spelled with its keyword, and none in a type declared ahead', () => {
    const names = declaredNames(
      'Shot.h',
      unindent`
        struct FShot;
        class PERIHELION_API FDesk;
        enum class ECue : uint8;
        struct FShot Last;
        struct FShot First{1.0};
        enum ECue Cue = ECue::Open;
        class PERIHELION_API FDesk final
        {
        \tstruct FShot* Held;
        };
        struct FDesk::FHeld
        {
        };
        struct FDesk::FShown Shown;
      `,
    );

    assert.deepStrictEqual(names, ['4 Last', '5 First', '6 Cue', '7 FDesk', '9 FDesk.Held', '11 FHeld', '14 Shown']);
  });

  it('finds a pointer to a function or a method by the name inside its brackets', () => {
    const names = declaredNames(
      'Reader.h',
      unindent`
        typedef void (*FCallback)(int32 Beat);
        struct FReader
        {
        \tvoid (*OnBeat)(int32 Beat) = nullptr;
        \tdouble (FDesk::*Reader)(int32 Head) const;
        \tbool (&Test)(const FString& Name);
        };
      `,
    );

    assert.deepStrictEqual(names, ['1 FCallback', '2 FReader', '4 FReader.OnBeat', '5 FReader.Reader', '6 FReader.Test']);
  });

  it('finds every name of a declaration of several, each to be documented on its own', () => {
    const names = declaredNames(
      'Bars.h',
      unindent`
        struct FBars
        {
        \tfloat Left = 0.0f, *Right = nullptr,
        \t\tTable[2] = {1.0f, 2.0f};
        \tuint8 bIsHeld : 1, bIsShown : 1;
        \tTMap<FName, int32> Names, Others;
        \tint32 Sum(int32 First, int32 Second);
        };
      `,
    );

    assert.deepStrictEqual(names, ['1 FBars', '3 FBars.Left', '3 FBars.Right', '4 FBars.Table', '5 FBars.bIsHeld', '5 FBars.bIsShown', '6 FBars.Names', '6 FBars.Others', '7 FBars.Sum']);
  });

  it('finds the functions a .cpp defines for another language, in a block of its linkage or alone, and no more of their bodies than of others', () => {
    const names = declaredNames(
      'Outlines.cpp',
      unindent`
        void Declared()
        {
        }

        extern "C"
        {
        \tvoid* Take(size_t Bytes)
        \t{
        \t\tint32 Taken = 0;
        \t\treturn nullptr;
        \t}

        \tvoid Free(void* Held);
        }

        extern "C" void Alone()
        {
        \tint32 Times = 0;
        }
      `,
    );

    assert.deepStrictEqual(names, ['7 Take', '13 Free', '16 Alone']);
  });

  it('asks once for a comment where a function of another language is declared in a block and defined alone, or the other way round', () => {
    const names = declaredNames(
      'Outlines.cpp',
      unindent`
        extern "C"
        {
        \tvoid Free(void* Held);
        }

        extern "C" void Free(void* Held)
        {
        }

        extern "C" void Take(void* Held);

        extern "C"
        {
        \tvoid Take(void* Held)
        \t{
        \t}
        }
      `,
    );

    assert.deepStrictEqual(names, ['6 Free', '14 Take']);
  });

  it('takes a category a .cpp defines for the definition of what a header declares, which one file cannot tell', () => {
    assert.deepStrictEqual(declaredNames('Bench.cpp', 'CSV_DEFINE_CATEGORY(PerihelionBench, true);\nCSV_DEFINE_CATEGORY_STATIC(PerihelionParts, true);\n'), ['2 PerihelionParts']);
  });
});
