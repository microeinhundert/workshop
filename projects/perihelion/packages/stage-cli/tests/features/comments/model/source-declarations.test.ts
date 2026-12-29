import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { declaredNames } from '#tests/helpers/declared-names.ts';

describe('Source declarations', () => {
  it('finds a reflected class under its macro, with its constructor, methods and members, and no declaration in the macros of its body', () => {
    const names = declaredNames(
      'PosedMesh.h',
      unindent`
        #pragma once

        #include "PosedMesh.generated.h"

        class USkeleton;
        struct FPose;
        enum class ELayer : uint8;

        UCLASS(meta = (DisplayName = "A mesh"))
        class PERIHELION_API UPosedMesh final : public UMeshComponent, public TSharedFromThis<UPosedMesh>
        {
        \tGENERATED_BODY()

        public:
        \tUPosedMesh();
        \tvirtual ~UPosedMesh() override;

        \tUFUNCTION(BlueprintCallable, Category = "Pose")
        \tvoid ShowPose(const FPose& Pose = {}, int32 Frame = 0) const;

        \tbool operator==(const UPosedMesh& Other) const = default;
        \tUPosedMesh& operator=(const UPosedMesh&) = delete;
        \tvirtual int32 Count() const = 0;

        private:
        \tfriend class FBuilder;

        \tUPROPERTY(Transient)
        \tTObjectPtr<USkeleton> Skeleton;

        \tTFunction<FPose(const FGuid& Client)> CurrentPose;
        \tTMap<FGuid, TArray<int32>> Frames = {{FGuid(), {1, 2}}};
        \tFVector2D Places[4] = {};
        \tuint8 bIsShown : 1;
        \tdouble Seconds{0.0};
        \tstatic constexpr const TCHAR* Message = TEXT("stage; { subscribe");
        };
      `,
    );

    assert.deepStrictEqual(names, [
      '9 UPosedMesh',
      '15 UPosedMesh.UPosedMesh',
      '16 UPosedMesh.~UPosedMesh',
      '18 UPosedMesh.ShowPose',
      '21 UPosedMesh.operator==',
      '22 UPosedMesh.operator=',
      '23 UPosedMesh.Count',
      '28 UPosedMesh.Skeleton',
      '31 UPosedMesh.CurrentPose',
      '32 UPosedMesh.Frames',
      '33 UPosedMesh.Places',
      '34 UPosedMesh.bIsShown',
      '35 UPosedMesh.Seconds',
      '36 UPosedMesh.Message',
    ]);
  });

  it('finds the constants, enumerators, aliases, macros and types of a header, and none of a name it only uses', () => {
    const names = declaredNames(
      'Show.h',
      unindent`
        #define SHOW_STEP(Name) void Name()

        DECLARE_LOG_CATEGORY_EXTERN(LogShow, Log, All);
        DECLARE_MULTICAST_DELEGATE_OneParam(FOnBeat, int32);
        DECLARE_DELEGATE_RetVal(bool, FIsHeld);

        namespace Perihelion::Show
        {
        \tusing namespace UE::Math;
        \tusing Mechanics::FMotion;
        \tusing FHeights = TStaticArray<double, 4>;
        \ttypedef int32 FBeat;
        \tstatic_assert(sizeof(FBeat) == 4);

        \tinline constexpr int32 Heads = [] {
        \t\tint32 Count = 0;
        \t\treturn Count;
        \t}();

        \textern const FName Collection;

        \ttemplate <typename TShot, int32 Size = (1 > 0 ? 2 : 1)> struct TShots
        \t{
        \t\tTShot Shots[Size];
        \t};

        \tUENUM()
        \tenum class ECue : uint8
        \t{
        \t\tOpen UMETA(DisplayName = "Open, wide"),
        \t\tCross = 1 << 2,
        \t\tCount
        \t};

        \tPERIHELION_API FString Path(FStringView Package);
        \tFShare operator+(const FShare& A, const FShare& B);
        }
      `,
    );

    assert.deepStrictEqual(names, [
      '1 SHOW_STEP',
      '3 LogShow',
      '4 FOnBeat',
      '5 FIsHeld',
      '11 FHeights',
      '12 FBeat',
      '15 Heads',
      '20 Collection',
      '22 TShots',
      '24 TShots.Shots',
      '27 ECue',
      '30 ECue.Open',
      '31 ECue.Cross',
      '32 ECue.Count',
      '35 Path',
      '36 operator+',
    ]);
  });

  it('leaves the definitions of what a header declares out of a .cpp, and keeps what only the file sees', () => {
    const names = declaredNames(
      'Plume.cpp',
      unindent`
        #include "Plume.h"

        DEFINE_LOG_CATEGORY(LogShow);
        DEFINE_LOG_CATEGORY_STATIC(LogPlume, Log, All);
        IMPLEMENT_MODULE(FPlumeModule, Plume);
        UE_DEFINE_PRIVATE_MEMBER_PTR(void(UObject*, bool), PlumeRegister, UE::FBulkData, Register);

        namespace Perihelion::Plume
        {
        \tnamespace
        \t{
        \t\tbool IsHeld(const FShot& Shot, int32 Index);

        \t\tconstexpr double Gravity = 9.81;

        \t\tbool IsHeld(const FShot& Shot)
        \t\t{
        \t\t\treturn Shot.Seconds < 2.0 && Shot.Level > 0.0;
        \t\t}

        \t\tbool IsHeld(const FShot& Shot, const int32 Index)
        \t\t{
        \t\t\treturn Index == 0;
        \t\t}

        \t\tFAutoConsoleVariableRef ShownVariable(TEXT("Plume.Shown"), bIsShown, TEXT("1 draws it."), FConsoleVariableDelegate::CreateStatic(&Apply));
        \t}

        \tFBlock BlockOf(const FShot& Shot)
        \t{
        \t\treturn {};
        \t}

        \tstatic double Fade(const double Seconds)
        \t{
        \t\treturn Seconds;
        \t}
        }

        FPlume::FPlume() : Base(1.0, FVector{0.0, 1.0}), Radius{2.0}
        {
        \tRadius = 1.0;
        }

        FPlume::~FPlume() = default;

        const FName FPlume::Name = TEXT("Plume");
      `,
    );

    assert.deepStrictEqual(names, ['4 LogPlume', '6 PlumeRegister', '14 Gravity', '16 IsHeld', '21 IsHeld', '26 ShownVariable', '34 Fade']);
  });

  it('finds a specification with its helpers and fixtures, and the types and named functions inside its body', () => {
    const names = declaredNames(
      'PlumeSpec.cpp',
      unindent`
        BEGIN_DEFINE_SPEC(FPlumeSpec, "Perihelion.Plume", EAutomationTestFlags::ProductFilter)
        \tTSharedPtr<FDesk> Desk;
        \ttemplate <typename TComponent> TComponent* Find(const FString& Name) const
        \t{
        \t\treturn nullptr;
        \t}
        \tvoid TestPlace(const FString& What);
        END_DEFINE_SPEC(FPlumeSpec)

        void FPlumeSpec::TestPlace(const FString& What)
        {
        }

        void FPlumeSpec::Define()
        {
        \tusing FMoments = TArray<double>;

        \tDescribe(TEXT("a jet"), [this]() {
        \t\tIt(TEXT("rises { while it is open"), [this]() {
        \t\t\tstruct FRow
        \t\t\t{
        \t\t\t\tdouble Seconds;
        \t\t\t};

        \t\t\tconst auto HeightAt = [this](const double Seconds) -> double {
        \t\t\t\treturn Seconds;
        \t\t\t};
        \t\t\tstatic const double Mean = [] {
        \t\t\t\treturn 1.0;
        \t\t\t}();
        \t\t\tPattern.Value = [](const FVector2D Point) {
        \t\t\t\treturn Point.X;
        \t\t\t};
        \t\t\tconst double Height = HeightAt(1.0);
        \t\t\tTestTrue(TEXT("Rising"), Height > Mean);
        \t\t});
        \t});
        }
      `,
    );

    assert.deepStrictEqual(names, ['1 FPlumeSpec', '2 FPlumeSpec.Desk', '3 FPlumeSpec.Find', '7 FPlumeSpec.TestPlace', '16 FMoments', '20 FRow', '22 FRow.Seconds', '25 HeightAt']);
  });

  it("finds a project's own macro that a body follows, by the name it is given", () => {
    const names = declaredNames(
      'HazeStep.cpp',
      unindent`
        PERIHELION_GENERATOR_STEP(StageHaze, Perihelion::StepOrder::Materials, ShowCollection)
        {
        \treturn MakeValue();
        }
      `,
    );

    assert.deepStrictEqual(names, ['1 StageHaze']);
  });
});
