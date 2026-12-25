#include "Misc/AutomationTest.h"

#include "Crowd/People/PersonDesign.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The cast the crowd is made of: enough different people, told apart where the eye goes first, at the head.
 */
BEGIN_DEFINE_SPEC(FPersonDesignSpec, "Perihelion.PersonDesign", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * How many of the designs meet a condition.
 */
static int32 Count(const TFunctionRef<bool(const Perihelion::FPersonDesign& Design)>& Meets)
{
	int32 Met = 0;

	for (const Perihelion::FPersonDesign& Design : Perihelion::CrowdDesigns())
	{
		Met += Meets(Design) ? 1 : 0;
	}

	return Met;
}

END_DEFINE_SPEC(FPersonDesignSpec)

void FPersonDesignSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The crowd's cast"), [this]() {
		It(TEXT("has twelve people, half of them women, each with a name of their own"), [this]() {
			TSet<FString> Names;

			for (const FPersonDesign& Design : CrowdDesigns())
			{
				Names.Add(Design.Name);
			}

			TestEqual(TEXT("People"), CrowdDesigns().Num(), 12);
			TestEqual(TEXT("Names"), Names.Num(), 12);
			TestEqual(TEXT("Women"), Count([](const FPersonDesign& Design) {
				return Design.Shape.Feminine > 0.5;
			}),
				6);
		});

		It(TEXT("gives no two the same head seen from behind: another cut, length, volume or hat"), [this]() {
			const TConstArrayView<FPersonDesign> All = CrowdDesigns();

			for (int32 First = 0; First < All.Num(); ++First)
			{
				for (int32 Second = First + 1; Second < All.Num(); ++Second)
				{
					const FPersonDesign& A = All[First];
					const FPersonDesign& B = All[Second];
					const bool bIsOtherCut = A.Hair.Flow != B.Hair.Flow || (A.Hair.Locks == 0) != (B.Hair.Locks == 0) || FMath::Abs(A.Hair.Length - B.Hair.Length) > 0.2 * FMath::Max(A.Hair.Length, B.Hair.Length) || FMath::Abs(A.Hair.Tail - B.Hair.Tail) > 5.0;
					TestTrue(FString::Printf(TEXT("%s and %s from behind"), A.Name, B.Name), bIsOtherCut || A.Headwear != B.Headwear);
				}
			}
		});

		It(TEXT("gives no two the same face: two of its measures differ by a twentieth"), [this]() {
			const TConstArrayView<FPersonDesign> All = CrowdDesigns();

			for (int32 First = 0; First < All.Num(); ++First)
			{
				for (int32 Second = First + 1; Second < All.Num(); ++Second)
				{
					const HeadForm::FShape& A = All[First].Shape.Head;
					const HeadForm::FShape& B = All[Second].Shape.Head;
					int32 Different = 0;

					for (const double HeadForm::FShape::* const Measure :
						{&HeadForm::FShape::Breadth, &HeadForm::FShape::FaceLength, &HeadForm::FShape::Jaw, &HeadForm::FShape::Nose, &HeadForm::FShape::Fullness, &HeadForm::FShape::Lips, &HeadForm::FShape::Folds})
					{
						Different += FMath::Abs(A.*Measure - B.*Measure) > 0.045 ? 1 : 0;
					}

					TestTrue(FString::Printf(TEXT("%s and %s differ in %d measures"), All[First].Name, All[Second].Name, Different), Different >= 2);
				}
			}
		});

		It(TEXT("wears hats, glasses and beards, a few of each"), [this]() {
			const int32 Hats = Count([](const FPersonDesign& Design) {
				return Design.Headwear != EHeadwear::None;
			});
			const int32 Glasses = Count([](const FPersonDesign& Design) {
				return Design.bWearsGlasses;
			});
			const int32 Beards = Count([](const FPersonDesign& Design) {
				return Design.Beard > 0.0;
			});
			TestTrue(FString::Printf(TEXT("%d hats, %d pairs of glasses, %d beards, one to four of each"), Hats, Glasses, Beards), Hats >= 1 && Hats <= 4 && Glasses >= 1 && Glasses <= 4 && Beards >= 1 && Beards <= 4);
		});
	});
}

#endif
