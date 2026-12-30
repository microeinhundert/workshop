#include "Misc/AutomationTest.h"

#include "Score.h"
#include "Score/Opening.h"
#include "Score/OpeningCrossing.h"
#include "Score/OpeningPanels.h"
#include "ScreenAtlas.h"
#include "Screens/OpeningPictures.h"
#include "Screens/ScreenLight.h"
#include "Screens/ScreenPanels.h"
#include "Screens/ScreenPictures.h"
#include "Screens/ScreenUses.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	using namespace Perihelion;

	/**
	 * The screens' pictures at a beat of the opening.
	 */
	FScreenDrawing DrawingAt(const double Beat)
	{
		return ScreenPictures::DrawingOf(Opening::RigFrom(Opening::StateAt(Beat * 60.0 / Score::Tempo)));
	}

	/**
	 * What a panel shows of some pictures at a place of its own, from -1 to 1 each way.
	 */
	FLinearColor ShownAt(const FScreenDrawing& Drawing, const int32 Panel, const FVector2D& Within)
	{
		const ScreenAtlas::FFace& Face = ScreenAtlas::Faces()[ScreenPanels::All()[Panel].Front];
		FLinearColor Color = FLinearColor::Black;

		for (const FScreenUseDrawing& Use : Drawing.Uses)
		{
			for (const ScreenText::FStageFaceMap& Map : Use.Faces)
			{
				if (Face.Corner == FIntPoint(Map.CornerAcross, Map.CornerDown))
				{
					Color = ScreenLight::ComposedOver(Color, Use, Map, Within);
				}
			}
		}

		return ScreenLight::HeldToWhite(Color);
	}

	/**
	 * The most light of a panel along its middle, from its foot to its head.
	 */
	double MostUp(const FScreenDrawing& Drawing, const int32 Panel, const double Across)
	{
		double Most = 0.0;

		for (int32 Place = 0; Place < 41; ++Place)
		{
			Most = FMath::Max(Most, static_cast<double>(ShownAt(Drawing, Panel, FVector2D(Across, Place / 20.0 - 1.0)).GetLuminance()));
		}

		return Most;
	}

	/**
	 * The wing of a side, -1 for the left, by its place from the wall.
	 */
	int32 WingAt(const double Side, const int32 Rank)
	{
		const TConstArrayView<FScreenPanel> Panels = ScreenPanels::All();

		for (int32 Panel = 0; Panel < Panels.Num(); ++Panel)
		{
			if (Panels[Panel].Group == EPerihelionScreenSurfaces::Wings && Panels[Panel].Across * Side > 0.0 && Opening::RankOf(Panels[Panel]) == Rank)
			{
				return Panel;
			}
		}

		return INDEX_NONE;
	}

	/**
	 * Whether a panel is a rail or a flown batten, which hang over the hall.
	 */
	bool HangsOver(const FScreenPanel& Panel)
	{
		return Panel.Group == EPerihelionScreenSurfaces::Rails || Panel.Group == EPerihelionScreenSurfaces::Battens;
	}
}

/**
 * The opening's third shot, the crossing (`projects/perihelion/docs/design-sheet/opening.md`):
 * the way of the Earth before the sun, and what each screen shows of the two.
 */
BEGIN_DEFINE_SPEC(FOpeningCrossingSpec, "Perihelion.OpeningCrossing", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FOpeningCrossingSpec)

void FOpeningCrossingSpec::Define()
{
	Describe(TEXT("the Earth"), [this]() {
		It(TEXT("comes from beyond the left wings, 4.6 times as large as it ends, and draws away without a halt until it covers the sun at beat 30.2"), [this]() {
			const Opening::FEarth Coming = Opening::EarthAt(20.0);
			const double OutermostWing = -Backdrop::WingOffset(4) / (Opening::ShotUnit * Backdrop::WallHeight / 2.0);
			TestEqual(TEXT("As large as it comes"), Coming.Radius, 4.6 * 0.725, 1e-9);
			TestTrue(TEXT("All of it left of the wings"), Coming.Centre.X + Coming.Radius < OutermostWing);
			TestEqual(TEXT("The whole sun shows"), Opening::SunShownAt(20.0), 1.0);

			double Edge = Coming.Centre.X + Coming.Radius;
			double Radius = Coming.Radius;

			for (int32 Step = 1; Step <= 40; ++Step)
			{
				const double Beat = 20.0 + 0.25 * Step;
				const Opening::FEarth Earth = Opening::EarthAt(Beat);
				TestTrue(FString::Printf(TEXT("Beat %.2f: its leading edge moves on"), Beat), Earth.Centre.X + Earth.Radius > Edge);
				TestTrue(FString::Printf(TEXT("Beat %.2f: it grows no larger"), Beat), Earth.Radius <= Radius);
				Edge = Earth.Centre.X + Earth.Radius;
				Radius = Earth.Radius;
			}

			TestEqual(TEXT("The sun is covered"), Opening::SunShownAt(Opening::CoveredBeat), 0.0, 0.01);
			TestTrue(TEXT("By a disc hardly larger than itself"), Opening::EarthAt(Opening::CoveredBeat).Radius < 1.06 * Opening::SunRadius);
		});

		It(TEXT("hides the left wings one after another as it comes, and gives them back as it draws away"), [this]() {
			const int32 Outermost = WingAt(-1.0, 5);
			const int32 Innermost = WingAt(-1.0, 1);
			const FScreenDrawing Coming = DrawingAt(20.2);
			const FScreenDrawing Near = DrawingAt(23.5);
			const FScreenDrawing Hiding = DrawingAt(25.6);
			TestTrue(TEXT("Both lit as it comes"), MostUp(Coming, Outermost, 0.0) > 0.005 && MostUp(Coming, Innermost, 0.0) > 0.01);
			TestTrue(TEXT("The outermost hidden first"), MostUp(Near, Outermost, 0.0) < 0.2 * MostUp(Near, Innermost, 0.0));
			TestTrue(TEXT("Both hidden"), MostUp(Hiding, Outermost, 0.0) < 0.002 && MostUp(Hiding, Innermost, 0.0) < 0.002);
			TestTrue(TEXT("The outermost given back"), MostUp(DrawingAt(27.8), Outermost, 0.0) > 0.004);
		});
	});

	Describe(TEXT("the screens"), [this]() {
		It(TEXT("each show the crossing once, the wall, the booth and the left wings as one picture on the plane before the stage"), [this]() {
			for (const double Beat : {20.0, 24.0, 27.0, 30.1})
			{
				TArray<int32> Shown;

				for (const OpeningPictures::FPicture& Picture : OpeningPictures::PicturesAt({}, Beat))
				{
					Shown.Append(Picture.Panels);
					TestTrue(FString::Printf(TEXT("Beat %.1f: the sun"), Beat), Picture.Layers[0].Generator == EScreenGenerator::Sun);
					TestFalse(FString::Printf(TEXT("Beat %.1f: framed by its panel, or as the floor sees it"), Beat), Picture.bIsFramedByPanel || Picture.bIsFromFloor);
				}

				Shown.Sort();
				TestEqual(FString::Printf(TEXT("Beat %.1f: panels"), Beat), Shown.Num(), ScreenPanels::Count);

				for (int32 Panel = 0; Panel < Shown.Num(); ++Panel)
				{
					TestEqual(FString::Printf(TEXT("Beat %.1f: each once"), Beat), Shown[Panel], Panel);
				}
			}
		});

		It(TEXT("over the hall show the haze alone, never a cut of the sun, though it stands behind them"), [this]() {
			const TConstArrayView<FScreenPanel> Panels = ScreenPanels::All();
			TestTrue(TEXT("The sun on the wall"), MostUp(DrawingAt(21.0), 0, 0.05) > 0.2);

			for (const double Beat : {20.5, 23.0, 26.0})
			{
				const FScreenDrawing Drawing = DrawingAt(Beat);

				for (int32 Panel = 0; Panel < Panels.Num(); ++Panel)
				{
					if (!HangsOver(Panels[Panel]))
					{
						continue;
					}

					double Most = 0.0;

					for (int32 Place = 0; Place < 21; ++Place)
					{
						Most = FMath::Max(Most, static_cast<double>(ShownAt(Drawing, Panel, FVector2D(Place / 10.0 - 1.0, 0.0)).GetLuminance()));
					}

					TestTrue(FString::Printf(TEXT("Beat %.1f: strip %d gives %.3f at most"), Beat, Panel, Most), Most < 0.15);
				}
			}
		});

		It(TEXT("on the right narrow to a line in the middle of each wing and go out, the outermost last to narrow"), [this]() {
			const FScreenDrawing Narrowing = DrawingAt(27.0);
			const FScreenDrawing Narrow = DrawingAt(28.0);
			const FScreenDrawing Last = DrawingAt(30.1);

			for (int32 Rank = 1; Rank <= 5; ++Rank)
			{
				const int32 Wing = WingAt(1.0, Rank);
				const double Middle = MostUp(Narrow, Wing, 0.0);
				TestTrue(FString::Printf(TEXT("Wing %d: a line, %.3f in its middle"), Rank, Middle), Middle > 0.04 && MostUp(Narrow, Wing, 0.8) < 0.5 * Middle);
				TestTrue(FString::Printf(TEXT("Wing %d: out before the ring"), Rank), MostUp(Last, Wing, 0.0) < 0.002);
			}

			TestTrue(TEXT("The innermost is the finest"), MostUp(Narrowing, WingAt(1.0, 1), 0.8) / MostUp(Narrowing, WingAt(1.0, 1), 0.0) < MostUp(Narrowing, WingAt(1.0, 5), 0.8) / MostUp(Narrowing, WingAt(1.0, 5), 0.0));
		});

		It(TEXT("give their light once at the cut and take it back over the whole shot, with no swing on the way that a flash would need"), [this]() {
			double Most = 0.0;
			double Least = TNumericLimits<double>::Max();

			for (int32 Step = 0; Step < 97; ++Step)
			{
				const double Beat = 20.5 + 0.1 * Step;
				const FShowState State = Opening::StateAt(Beat * 60.0 / Score::Tempo);
				const double Light = ScreenUses::LightOver(State, {}, State.Clock.Beat).MeanOf(EPerihelionScreenSurfaces::Wall).GetLuminance();
				Least = FMath::Min(Least, Light);
				Most = FMath::Max(Most, Light - Least);
			}

			// A twentieth of white is a tenth of what a flash of the wall is counted from.
			TestTrue(FString::Printf(TEXT("The wall rises again by %.4f of its white at most"), Most), Most < 0.05);
		});
	});
}

#endif
