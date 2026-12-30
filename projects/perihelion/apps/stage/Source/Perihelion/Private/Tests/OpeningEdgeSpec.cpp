#include "Misc/AutomationTest.h"

#include "Flash.h"
#include "Score.h"
#include "Score/Opening.h"
#include "Score/OpeningHeart.h"
#include "Score/OpeningPanels.h"
#include "Screens/OpeningPictures.h"
#include "Screens/ScreenPanels.h"
#include "Screens/ScreenUses.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	using namespace Perihelion;

	/**
	 * Whether a panel is a rail or a flown batten, which hang over the hall.
	 */
	bool IsStrip(const int32 Panel)
	{
		const EPerihelionScreenSurfaces Group = ScreenPanels::All()[Panel].Group;

		return Group == EPerihelionScreenSurfaces::Rails || Group == EPerihelionScreenSurfaces::Battens;
	}
}

/**
 * The opening's first shot, the star's edge across the hall (`projects/perihelion/docs/design-sheet/opening.md`):
 * what each screen shows of it, how the heart lifts it, and that nothing in it is a flash.
 */
BEGIN_DEFINE_SPEC(FOpeningEdgeSpec, "Perihelion.OpeningEdge", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FOpeningEdgeSpec)

void FOpeningEdgeSpec::Define()
{
	It(TEXT("shows the edge as one picture over the stage's front on the LED wall, the booth and the wings, and one line on every strip"), [this]() {
		for (const double Beat : {0.0, 4.0, 8.0, 11.9})
		{
			TArray<int32> Shown;

			for (const OpeningPictures::FPicture& Picture : OpeningPictures::PicturesAt({}, Beat))
			{
				Shown.Append(Picture.Panels);
				TestEqual(FString::Printf(TEXT("Beat %.1f: layers"), Beat), Picture.Layers.Num(), 1);
				TestFalse(FString::Printf(TEXT("Beat %.1f: framed by its panel"), Beat), Picture.bIsFramedByPanel);
				TestFalse(FString::Printf(TEXT("Beat %.1f: as the floor sees it"), Beat), Picture.bIsFromFloor);

				for (const int32 Panel : Picture.Panels)
				{
					TestTrue(FString::Printf(TEXT("Beat %.1f: panel %d"), Beat, Panel), Picture.Layers[0].Generator == (IsStrip(Panel) ? EScreenGenerator::Blade : EScreenGenerator::Edge));
				}

				if (Picture.Layers[0].Generator == EScreenGenerator::Edge)
				{
					TestEqual(FString::Printf(TEXT("Beat %.1f: the shot's unit"), Beat), Picture.Layers[0].Scale, Opening::ShotUnit);
					TestEqual(FString::Printf(TEXT("Beat %.1f: how far the shot has come"), Beat), Picture.Layers[0].Density, Beat / Opening::SkinBeat);
				}
			}

			Shown.Sort();
			TestEqual(FString::Printf(TEXT("Beat %.1f: panels"), Beat), Shown.Num(), ScreenPanels::Count);

			for (int32 Panel = 0; Panel < Shown.Num(); ++Panel)
			{
				TestEqual(FString::Printf(TEXT("Beat %.1f: each once"), Beat), Shown[Panel], Panel);
			}
		}
	});

	It(TEXT("comes out of the black within the first third of a beat"), [this]() {
		TestEqual(TEXT("Half up at the first beat"), OpeningPictures::PicturesAt({}, 0.0)[0].Layers[0].Level, 0.5, 1e-9);
		TestEqual(TEXT("Up"), OpeningPictures::PicturesAt({}, 0.3)[0].Layers[0].Level, 1.0, 1e-9);
	});

	It(TEXT("lifts the edge with the heart, a rank 85 ms after the one before it"), [this]() {
		const double Delay = 0.085 * Score::Tempo / 60.0;
		const double Beat = 8.2;
		const double Rest = 0.05 + 0.55 * FMath::Square(Beat / Opening::SkinBeat);
		int32 Ranks = 0;

		for (const OpeningPictures::FPicture& Picture : OpeningPictures::PicturesAt({}, Beat))
		{
			if (Picture.Layers[0].Generator == EScreenGenerator::Edge)
			{
				const double Rank = Opening::RankOf(ScreenPanels::All()[Picture.Panels[0]]);
				TestEqual(FString::Printf(TEXT("Rank %.0f"), Rank), Picture.Layers[0].Glow, Rest + 0.9 * Opening::HeartAt(Beat - Delay * Rank), 1e-9);
				++Ranks;
			}
		}

		// The wall with the booth, and five wings a side.
		TestEqual(TEXT("Ranks"), Ranks, 6);
	});

	It(TEXT("lights the line on a strip with the heart from beat 3 on, and all but not between two strokes"), [this]() {
		/**
		 * The level of the brightest strip's line at a beat.
		 */
		const auto LineAt = [](const double Beat) {
			double Brightest = 0.0;

			for (const OpeningPictures::FPicture& Picture : OpeningPictures::PicturesAt({}, Beat))
			{
				if (Picture.Layers[0].Generator == EScreenGenerator::Blade)
				{
					Brightest = FMath::Max(Brightest, Picture.Layers[0].Level);
				}
			}

			return Brightest;
		};

		TestEqual(TEXT("Dark at beat 3"), LineAt(3.0), 0.0, 1e-9);
		TestTrue(TEXT("Lit a quarter beat into a pair"), LineAt(10.4) > 0.1);
		TestTrue(TEXT("Nearly dark before the next"), LineAt(11.95) < 0.2 * LineAt(10.4));
	});

	It(TEXT("is no flash: no group of screens swings by a tenth of its full light before the cut to the skin"), [this]() {
		// A tenth of a group's full light is a mean of about a twentieth of its white.
		constexpr double Swing = 0.05;
		constexpr double Step = Score::Tempo / 60.0 / 44.0;

		for (const EPerihelionScreenSurfaces Group : {EPerihelionScreenSurfaces::Wall, EPerihelionScreenSurfaces::Wings, EPerihelionScreenSurfaces::Booth, EPerihelionScreenSurfaces::Rails, EPerihelionScreenSurfaces::Battens})
		{
			double Most = 0.0;

			for (int32 Taken = 0; Taken * Step < Opening::SkinBeat; Taken += 4)
			{
				const FShowState State = Opening::StateAt(Taken * Step * 60.0 / Score::Tempo);
				Most = FMath::Max(Most, static_cast<double>(ScreenUses::LightOver(State, {}, State.Clock.Beat).MeanOf(Group).GetLuminance()));
			}

			TestTrue(FString::Printf(TEXT("Group %d: at most %.4f of its white"), static_cast<int32>(Group), Most), Most < Swing);
		}
	});
}

#endif
