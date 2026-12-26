#include "Misc/AutomationTest.h"

#include "ScreenAtlas.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * Where each LED face's picture lies in the atlas.
 */
BEGIN_DEFINE_SPEC(FScreenAtlasSpec, "Perihelion.ScreenAtlas", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A face's picture with its gutter, texels.
 */
static FIntRect CellOf(const Perihelion::ScreenAtlas::FFace& Face)
{
	const FIntPoint Gutter(Perihelion::ScreenAtlas::Gutter);

	return FIntRect(Face.Corner - Gutter, Face.Corner + Face.Texels + Gutter);
}

/**
 * Whether two rectangles share a texel.
 */
static bool DoOverlap(const FIntRect& First, const FIntRect& Second)
{
	const FIntPoint Least = First.Min.ComponentMax(Second.Min);
	const FIntPoint Most = First.Max.ComponentMin(Second.Max);

	return Least.X < Most.X && Least.Y < Most.Y;
}

END_DEFINE_SPEC(FScreenAtlasSpec)

void FScreenAtlasSpec::Define()
{
	using namespace Perihelion;
	using namespace Perihelion::ScreenAtlas;

	It(TEXT("holds every LED face: the wall, ten wings, the booth's front, seven rails and both faces of twenty battens"), [this]() {
		TestEqual(TEXT("faces"), Faces().Num(), 59);
	});

	It(TEXT("gives a texel to two LEDs each way on every face"), [this]() {
		for (const FFace& Face : Faces())
		{
			TestEqual(TEXT("texels across"), static_cast<double>(Face.Texels.X), Face.Panel.Width * 22.0, 1e-6);
			TestEqual(TEXT("texels up"), static_cast<double>(Face.Texels.Y), Face.Panel.Height * 22.0, 1e-6);
		}
	});

	It(TEXT("keeps each picture and its gutter inside the atlas and clear of every other"), [this]() {
		const FIntRect Whole(FIntPoint::ZeroValue, Size);

		for (int32 First = 0; First < Faces().Num(); ++First)
		{
			const FIntRect Cell = CellOf(Faces()[First]);
			TestTrue(FString::Printf(TEXT("face %d is inside"), First), Whole.Contains(Cell.Min) && Cell.Max.X <= Whole.Max.X && Cell.Max.Y <= Whole.Max.Y);

			for (int32 Second = First + 1; Second < Faces().Num(); ++Second)
			{
				TestFalse(FString::Printf(TEXT("faces %d and %d overlap"), First, Second), DoOverlap(Cell, CellOf(Faces()[Second])));
			}
		}
	});

	It(TEXT("finds a place of a face, across and up from its middle, in its own picture"), [this]() {
		for (const FFace& Face : Faces())
		{
			const FVector2D Corner(Face.Panel.Width / 2.0, Face.Panel.Height / 2.0);
			TestTrue(TEXT("top left"), CoordinatesAt(Face, FVector2D(-Corner.X, Corner.Y)).Equals(Coordinates(Face).Min, 1e-9));
			TestTrue(TEXT("bottom right"), CoordinatesAt(Face, FVector2D(Corner.X, -Corner.Y)).Equals(Coordinates(Face).Max, 1e-9));
		}
	});

	It(TEXT("moves every face of a carrier by one offset from the first carrier of its kind"), [this]() {
		for (const FFace& Face : Faces())
		{
			const FFace* const First = Faces().FindByPredicate([&Face](const FFace& Other) {
				return Other.Carrier == Face.Carrier && Other.bIsBack == Face.bIsBack && (Face.Carrier != ECarrier::Fixed || Other.Corner == Face.Corner);
			});

			if (!TestNotNull(TEXT("the first of its kind"), First))
			{
				return;
			}

			const FVector2D Offset = CarrierOffset(Face.Carrier, Face.CarrierIndex);
			TestTrue(TEXT("offset"), Coordinates(Face).Min.Equals(Coordinates(*First).Min + Offset, 1e-9));
			TestTrue(TEXT("offset of the far corner"), Coordinates(Face).Max.Equals(Coordinates(*First).Max + Offset, 1e-9));
		}
	});
}

#endif
