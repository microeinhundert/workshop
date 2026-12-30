#include "Misc/AutomationTest.h"

#include "Backdrop.h"
#include "Score.h"
#include "Score/Opening.h"
#include "Score/OpeningPanels.h"
#include "Screens/OpeningPictures.h"
#include "Screens/ScreenPanels.h"
#include "Screens/ScreenPictures.h"
#include "Screens/ScreenUses.h"
#include "Tests/ShownOnPanel.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	using namespace Perihelion;

	/**
	 * How much light the LED wall shows of a drawing at a place, from the ring's middle in half the wall's height.
	 */
	double LightAt(const FScreenDrawing& Drawing, const FVector2D& Place)
	{
		return ShownOnPanel::At(Drawing, 0, FVector2D(Place.X * Backdrop::WallHeight / Backdrop::WallWidth, Place.Y)).GetLuminance();
	}

	/**
	 * The most light of the wall between two distances from the ring's middle, round the whole of it.
	 */
	double MostBetween(const FScreenDrawing& Drawing, const double From, const double To)
	{
		double Most = 0.0;

		for (int32 Turn = 0; Turn < 48; ++Turn)
		{
			const double Angle = UE_DOUBLE_TWO_PI * Turn / 48.0;

			for (int32 Step = 0; Step <= 12; ++Step)
			{
				const double Away = FMath::Lerp(From, To, Step / 12.0);
				Most = FMath::Max(Most, LightAt(Drawing, Away * FVector2D(FMath::Cos(Angle), FMath::Sin(Angle))));
			}
		}

		return Most;
	}
}

/**
 * The opening's fourth shot, the ring (`projects/perihelion/docs/design-sheet/opening.md`): a thread of light on black.
 */
BEGIN_DEFINE_SPEC(FOpeningRingSpec, "Perihelion.OpeningRing", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FOpeningRingSpec)

void FOpeningRingSpec::Define()
{
	It(TEXT("stands on the wall and the booth alone, on the plane before the stage"), [this]() {
		for (const double Beat : {30.2, 35.0, 39.9})
		{
			for (const OpeningPictures::FPicture& Picture : OpeningPictures::PicturesAt({}, Beat))
			{
				TestFalse(FString::Printf(TEXT("Beat %.1f: framed by its panel, or as the floor sees it"), Beat), Picture.bIsFramedByPanel || Picture.bIsFromFloor);

				for (const int32 Panel : Picture.Panels)
				{
					TestEqual(FString::Printf(TEXT("Beat %.1f: panel %d is the wall or the booth"), Beat, Panel), Opening::RankOf(ScreenPanels::All()[Panel]), 0.0);
				}
			}
		}
	});

	It(TEXT("is black within, and brightest at a rim .735 of the shots' unit from the middle"), [this]() {
		const FScreenDrawing Drawing = ShownOnPanel::DrawingAt(36.0);
		constexpr double Rim = 0.735 * Opening::ShotUnit;
		const double OnRim = MostBetween(Drawing, 0.99 * Rim, 1.06 * Rim);
		TestTrue(FString::Printf(TEXT("The rim gives %.3f"), OnRim), OnRim > 0.2);
		TestTrue(TEXT("Black within"), MostBetween(Drawing, 0.0, 0.95 * Rim) < 0.001);
		TestTrue(TEXT("Dark far out"), MostBetween(Drawing, 1.4 * Rim, 1.5 * Rim) < 0.15 * OnRim);
	});

	It(TEXT("comes out of the black without a swing that a flash would need"), [this]() {
		TestTrue(TEXT("Black as the sun is covered"), MostBetween(ShownOnPanel::DrawingAt(Opening::CoveredBeat), 0.0, 1.0) < 0.001);
		double Most = 0.0;
		double Least = TNumericLimits<double>::Max();

		for (int32 Step = 0; Step < 98; ++Step)
		{
			const double Beat = Opening::CoveredBeat + 0.1 * Step;
			const FShowState State = Opening::StateAt(Beat * 60.0 / Score::Tempo);
			const double Light = ScreenUses::LightOver(State, {}, State.Clock.Beat).MeanOf(EPerihelionScreenSurfaces::Wall).GetLuminance();
			Least = FMath::Min(Least, Light);
			Most = FMath::Max(Most, Light - Least);
		}

		TestTrue(FString::Printf(TEXT("The wall rises by %.4f of its white at most"), Most), Most < 0.05);
	});
}

#endif
