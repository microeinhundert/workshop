#include "Misc/AutomationTest.h"

#include "Flash.h"
#include "Score.h"
#include "Score/Opening.h"
#include "Score/OpeningHeart.h"
#include "Score/OpeningIgnition.h"
#include "Score/OpeningPanels.h"
#include "Screens/OpeningPictures.h"
#include "Screens/ScreenPanels.h"
#include "Screens/ScreenUses.h"
#include "ShownOnPanel.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	using namespace Perihelion;

	/**
	 * The step these specs read the screens' light in, beats: a desk's, 44 a second.
	 */
	constexpr double Step = Score::Tempo / 60.0 / 44.0;

	/**
	 * The mean light of the LED wall's picture at a beat of the opening, a share of its white.
	 */
	double WallLightAt(const double Beat)
	{
		const FShowState State = Opening::StateAt(Beat * 60.0 / Score::Tempo);

		return ScreenUses::LightOver(State, {}, State.Clock.Beat).MeanOf(EPerihelionScreenSurfaces::Wall).GetLuminance();
	}

	/**
	 * The pictures of the star's skin at a beat, the LED wall's first.
	 */
	TArray<OpeningPictures::FPicture> SkinAt(const double Beat)
	{
		return OpeningPictures::PicturesAt({}, Beat).FilterByPredicate([](const OpeningPictures::FPicture& Picture) {
			return Picture.Layers[0].Generator == EScreenGenerator::Skin;
		});
	}

	/**
	 * How often a panel is among those of some pictures.
	 */
	int32 TimesIn(const TConstArrayView<OpeningPictures::FPicture> Pictures, const int32 Panel)
	{
		int32 Times = 0;

		for (const OpeningPictures::FPicture& Picture : Pictures)
		{
			Times += Picture.Panels.Contains(Panel) ? 1 : 0;
		}

		return Times;
	}

	/**
	 * The mean light of every panel at a beat, a share of its white, by places spread over it.
	 */
	TArray<double> LightOfPanels(const double Beat)
	{
		constexpr int32 Across = 5;
		constexpr int32 Up = 41;
		const FScreenDrawing Drawing = ShownOnPanel::DrawingAt(Beat);
		TArray<double> Light;

		for (int32 Panel = 0; Panel < ScreenPanels::Count; ++Panel)
		{
			double Sum = 0.0;

			for (int32 Place = 0; Place < Across * Up; ++Place)
			{
				const int32 Row = Place / Across;
				const FVector2D Within(2.0 * (Place % Across + 0.5) / Across - 1.0, 2.0 * (Row + 0.5) / Up - 1.0);
				Sum += ShownOnPanel::At(Drawing, Panel, Within).GetLuminance();
			}

			Light.Add(Sum / (Across * Up));
		}

		return Light;
	}
}

/**
 * The opening's second shot, the star's skin on every screen
 * (`projects/perihelion/docs/design-sheet/opening.md`): how it catches fire from the edge, which screen catches
 * when, and how the heart shows on it. That the limit on flicker leaves out none of it is `DeskOpeningSpec`'s.
 */
BEGIN_DEFINE_SPEC(FOpeningSkinSpec, "Perihelion.OpeningSkin", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FOpeningSkinSpec)

void FOpeningSkinSpec::Define()
{
	Describe(TEXT("the heart"), [this]() {
		It(TEXT("has 39 strokes in order, in pairs half a beat apart but for the last three"), [this]() {
			const TConstArrayView<Opening::FStroke> Strokes = Opening::Strokes();

			if (!TestEqual(TEXT("Strokes"), Strokes.Num(), 39))
			{
				return;
			}

			for (int32 Stroke = 1; Stroke < Strokes.Num(); ++Stroke)
			{
				TestTrue(FString::Printf(TEXT("Stroke %d comes after the one before it"), Stroke), Strokes[Stroke].Beat > Strokes[Stroke - 1].Beat);
			}

			for (int32 Pair = 0; Pair < 18; ++Pair)
			{
				TestEqual(FString::Printf(TEXT("Pair %d: beats apart"), Pair), Strokes[2 * Pair + 1].Beat - Strokes[2 * Pair].Beat, 0.5, 1e-9);
				TestEqual(FString::Printf(TEXT("Pair %d: the second's strength"), Pair), Strokes[2 * Pair + 1].Strength / Strokes[2 * Pair].Strength, 0.7, 0.01);
			}
		});

		It(TEXT("swells once with a pair of strokes: no fall between the two that a rise could follow as a second flash"), [this]() {
			const TConstArrayView<Opening::FStroke> Strokes = Opening::Strokes();

			for (int32 Pair = 0; Pair < 18; ++Pair)
			{
				const double First = Strokes[2 * Pair].Beat;
				double Most = 0.0;
				double Fallen = 0.0;
				double Risen = 0.0;
				double Lowest = TNumericLimits<double>::Max();

				for (int32 Taken = 0; Taken * Step < 1.5; ++Taken)
				{
					const double Beat = First + Taken * Step;
					const double Swell = Opening::SwellAt(Beat);
					Most = FMath::Max(Most, Swell);
					Fallen = FMath::Max(Fallen, Most - Swell);
					Lowest = Most - Swell > 0.0 ? FMath::Min(Lowest, Swell) : Lowest;
					Risen = FMath::Max(Risen, Swell - FMath::Min(Lowest, Swell));
				}

				TestTrue(FString::Printf(TEXT("Pair %d rises again by %.3f of its most %.3f"), Pair, Risen, Most), Risen < 0.02 * Most);
			}
		});

		It(TEXT("is up within a seventh of a beat of a stroke, and both strokes of a pair show in what moves"), [this]() {
			TestTrue(TEXT("Up"), Opening::HeartAt(12.0 + 1.0 / 7.0) > 0.85 * Opening::HeartAt(12.2));
			TestTrue(TEXT("Fallen before the second"), Opening::HeartAt(12.49) < 0.6 * Opening::HeartAt(12.2));
			TestTrue(TEXT("Up again with the second"), Opening::HeartAt(12.7) > 1.5 * Opening::HeartAt(12.49));
			TestTrue(TEXT("Carried on by each"), Opening::CarriedAt(12.4) > Opening::CarriedAt(12.0) + 0.5 && Opening::CarriedAt(12.9) > Opening::CarriedAt(12.4) + 0.4);
		});
	});

	Describe(TEXT("the ranks"), [this]() {
		It(TEXT("are 0 for the LED wall and the booth, 1 to 5 for the wings outward on both sides, and later for a strip the further out and back it hangs"), [this]() {
			const TConstArrayView<FScreenPanel> Panels = ScreenPanels::All();
			TMap<double, int32> Wings;

			for (const FScreenPanel& Panel : Panels)
			{
				const double Rank = Opening::RankOf(Panel);

				switch (Panel.Group)
				{
					case EPerihelionScreenSurfaces::Wall:
					case EPerihelionScreenSurfaces::Booth:
						TestEqual(TEXT("The middle"), Rank, 0.0);
						break;
					case EPerihelionScreenSurfaces::Wings:
						++Wings.FindOrAdd(Rank);
						break;
					default:
						TestTrue(FString::Printf(TEXT("A strip's rank %.2f"), Rank), Rank >= 1.15 && Rank <= 4.0 && FMath::Frac(Rank) != 0.0);
						break;
				}
			}

			TestEqual(TEXT("Ranks of wings"), Wings.Num(), 5);

			for (int32 Rank = 1; Rank <= 5; ++Rank)
			{
				TestEqual(FString::Printf(TEXT("Wings of rank %d"), Rank), Wings.FindRef(Rank), 2);
			}
		});
	});

	Describe(TEXT("the ignition"), [this]() {
		It(TEXT("spreads over the LED wall from beat 9.9 to 12.9, slowly at first, never back, and faster with each stroke"), [this]() {
			TestEqual(TEXT("Nothing has caught"), Opening::SpreadAt(Opening::IgnitionBeat), 0.0);
			TestEqual(TEXT("All of it has"), Opening::SpreadAt(Opening::IgnitedBeat), 1.0);
			TestTrue(TEXT("Little in the first third"), Opening::SpreadAt(10.9) < 0.25);

			const int32 Steps = FMath::CeilToInt32((Opening::IgnitedBeat - Opening::IgnitionBeat) / Step);

			for (int32 Index = 0; Index < Steps; ++Index)
			{
				const double Beat = Opening::IgnitionBeat + Index * Step;
				TestTrue(FString::Printf(TEXT("Beat %.2f: no less than before"), Beat), Opening::SpreadAt(Beat + Step) >= Opening::SpreadAt(Beat));
			}

			for (const double Stroke : {10.5, 12.0, 12.5})
			{
				const double Before = Opening::SpreadAt(Stroke) - Opening::SpreadAt(Stroke - 0.1);
				const double After = Opening::SpreadAt(Stroke + 0.1) - Opening::SpreadAt(Stroke);
				TestTrue(FString::Printf(TEXT("The stroke at beat %.1f drives it: by %.3f after %.3f"), Stroke, After, Before), After > 1.2 * Before || Opening::SpreadAt(Stroke + 0.1) == 1.0);
			}
		});

		It(TEXT("catches at the edge first, in a deep red"), [this]() {
			const FScreenDrawing Before = ShownOnPanel::DrawingAt(9.8);
			const FScreenDrawing Caught = ShownOnPanel::DrawingAt(11.5);
			double Reddest = 0.0;
			double AtTheFoot = 0.0;

			for (int32 Place = 0; Place < 41 * 21; ++Place)
			{
				const int32 Row = Place / 41;
				const FVector2D Within(Place % 41 / 20.0 - 1.0, Row / 10.0 - 1.0);
				const FLinearColor Color = ShownOnPanel::At(Caught, 0, Within);

				if (Color.R > 0.05f)
				{
					Reddest = FMath::Max(Reddest, 1.0 - Color.G / Color.R);
				}

				if (Within.Y < -0.95)
				{
					AtTheFoot = FMath::Max(AtTheFoot, static_cast<double>(Color.R - ShownOnPanel::At(Before, 0, Within).R));
				}
			}

			TestTrue(FString::Printf(TEXT("Red without yellow somewhere: %.2f"), Reddest), Reddest > 0.8);
			TestTrue(FString::Printf(TEXT("Its foot has not caught yet: %.3f"), AtTheFoot), AtTheFoot < 0.02);
		});

		It(TEXT("hardly moves the skin at first, and has it at its own pace once the wall has caught"), [this]() {
			TestEqual(TEXT("Where its movement begins"), Opening::SkinBeatAt(Opening::IgnitionBeat), Opening::SkinBeat);
			TestTrue(TEXT("Hardly in the first beat"), Opening::SkinBeatAt(10.9) - Opening::SkinBeat < 0.05);
			TestEqual(TEXT("Its own pace at the end"), (Opening::IgnitedBeat - Opening::SkinBeatAt(Opening::IgnitedBeat - 0.01)) / 0.01, 1.0, 0.02);
			TestEqual(TEXT("Its own beat from there"), Opening::SkinBeatAt(15.0), 15.0);
		});

		It(TEXT("leaves every screen beside the LED wall its part of the edge until its turn, half a beat after the rank before it"), [this]() {
			const TConstArrayView<FScreenPanel> Panels = ScreenPanels::All();

			for (const double Beat : {9.95, 12.0, 12.4, 12.6, 13.1, 13.9, 14.6, 16.0, 18.4})
			{
				const TArray<OpeningPictures::FPicture> Skins = SkinAt(Beat);
				const TArray<OpeningPictures::FPicture> All = OpeningPictures::PicturesAt({}, Beat);

				for (int32 Panel = 0; Panel < Panels.Num(); ++Panel)
				{
					const double Rank = Opening::RankOf(Panels[Panel]);
					const bool bIsDue = Rank == 0.0 || Beat > Opening::SkinBeat + Opening::PanelDelays::SkinCutBeats * Rank;
					TestEqual(FString::Printf(TEXT("Beat %.2f: panel %d shows the skin"), Beat, Panel), TimesIn(Skins, Panel), bIsDue ? 1 : 0);
					TestTrue(FString::Printf(TEXT("Beat %.2f: panel %d shows the edge until then"), Beat, Panel), bIsDue || TimesIn(All, Panel) == 1);
				}
			}

			TestEqual(TEXT("Nothing is left of the edge at beat 17"), OpeningPictures::PicturesAt({}, 17.0).Num(), SkinAt(17.0).Num());
		});

		It(TEXT("brings no panel's light up or down at once as it catches"), [this]() {
			const TConstArrayView<FScreenPanel> Panels = ScreenPanels::All();
			TArray<double> Before = LightOfPanels(9.9 - Step);
			TArray<double> Largest;
			TArray<double> Most = Before;
			Largest.SetNumZeroed(Before.Num());

			// Until the outermost wings have caught.
			const int32 Steps = FMath::CeilToInt32((15.1 - 9.9) / Step);

			for (int32 Index = 0; Index < Steps; ++Index)
			{
				const double Beat = 9.9 + Index * Step;
				const TArray<double> Now = LightOfPanels(Beat);

				for (int32 Panel = 0; Panel < Now.Num(); ++Panel)
				{
					const double Rank = Opening::RankOf(Panels[Panel]);
					const double Turn = Opening::SkinBeat + Opening::PanelDelays::SkinCutBeats * Rank;
					Most[Panel] = FMath::Max(Most[Panel], Now[Panel]);

					// What the heart lifts before and after its turn is another matter.
					if (Rank == 0.0 ? Beat < Opening::IgnitedBeat : FMath::IsWithin(Beat, Turn, Turn + 0.6))
					{
						Largest[Panel] = FMath::Max(Largest[Panel], FMath::Abs(Now[Panel] - Before[Panel]));
					}
				}

				Before = Now;
			}

			for (int32 Panel = 0; Panel < Largest.Num(); ++Panel)
			{
				TestTrue(FString::Printf(TEXT("Panel %d: %.4f of its white at most in a step of the desk, of %.4f"), Panel, Largest[Panel], Most[Panel]), Largest[Panel] < 0.25 * Most[Panel]);
			}
		});

		It(TEXT("leaves a screen its part of the skin until the shot ends, however many catch after it"), [this]() {
			TMap<int32, FScreenLayer> Caught;

			for (int32 Index = 0; Index < 101; ++Index)
			{
				const double Beat = Opening::IgnitionBeat + 0.1 * Index;

				for (const OpeningPictures::FPicture& Picture : SkinAt(Beat))
				{
					for (const int32 Panel : Picture.Panels)
					{
						const FScreenLayer& Now = Picture.Layers[0];
						const FScreenLayer& First = Caught.FindOrAdd(Panel, Now);
						TestTrue(FString::Printf(TEXT("Beat %.1f: panel %d shows part %d and caught as %d"), Beat, Panel, Now.Seed, First.Seed), Now.Seed == First.Seed && Now.First == First.First && Now.Second == First.Second);
					}
				}
			}

			TestEqual(TEXT("Every screen"), Caught.Num(), ScreenPanels::All().Num());
		});

		It(TEXT("shows each screen a part of its own: the wall and the booth one plain, every other rank a close-up framed by its panel"), [this]() {
			TSet<int32> Seeds;

			for (const OpeningPictures::FPicture& Picture : SkinAt(18.0))
			{
				if (!TestEqual(TEXT("Layers"), Picture.Layers.Num(), 1))
				{
					continue;
				}

				const FScreenLayer& Layer = Picture.Layers[0];
				const bool bIsPlain = Opening::RankOf(ScreenPanels::All()[Picture.Panels[0]]) == 0.0;
				TestTrue(TEXT("The skin"), Layer.Generator == EScreenGenerator::Skin);
				TestEqual(TEXT("Framed by its panel"), Picture.bIsFramedByPanel, !bIsPlain);
				TestEqual(TEXT("A plain that runs away"), Layer.Density, bIsPlain ? 1.0 : 0.0);
				TestTrue(TEXT("Its panels apart"), bIsPlain || Picture.Apart > 0.0);
				Seeds.Add(Layer.Seed);
			}

			// The wall and the booth share the plain's, and every rank beside them has one of its own.
			TestTrue(FString::Printf(TEXT("%d parts"), Seeds.Num()), Seeds.Num() >= 10);
		});
	});

	Describe(TEXT("the heart on the skin"), [this]() {
		It(TEXT("lifts the LED wall's picture by two fifths with each pair of strokes, within a third of a second, and its light with it"), [this]() {
			// The skin is mostly dark and flows on meanwhile, so the wall's light follows its level less than fully.
			constexpr double Lift = 1.4;
			constexpr double Lit = 1.1;

			for (const double First : {14.0, 16.0, 18.0})
			{
				const double LevelBefore = SkinAt(First)[0].Layers[0].Level;
				const double LightBefore = WallLightAt(First);
				double MostLevel = 0.0;
				double MostLight = 0.0;

				for (int32 Taken = 0; Taken * Step < FlashLimits::LeastSeconds * Score::Tempo / 60.0; ++Taken)
				{
					MostLevel = FMath::Max(MostLevel, SkinAt(First + Taken * Step)[0].Layers[0].Level);
					MostLight = FMath::Max(MostLight, WallLightAt(First + Taken * Step));
				}

				TestTrue(FString::Printf(TEXT("Beat %.0f: its level from %.2f to %.2f"), First, LevelBefore, MostLevel), MostLevel > Lift * LevelBefore);
				TestTrue(FString::Printf(TEXT("Beat %.0f: its light from %.3f to %.3f of white"), First, LightBefore, MostLight), MostLight > Lit * LightBefore);
			}
		});

		It(TEXT("reaches a rank later than the one before it, by 60 ms"), [this]() {
			TMap<double, double> Levels;
			const TArray<OpeningPictures::FPicture> AtRest = SkinAt(16.0);

			// A fifth of a beat into the first stroke of a pair, an outer rank is behind an inner one.
			for (const OpeningPictures::FPicture& Picture : SkinAt(16.2))
			{
				const OpeningPictures::FPicture* const Rested = AtRest.FindByPredicate([&Picture](const OpeningPictures::FPicture& Other) {
					return Other.Panels == Picture.Panels;
				});

				if (TestNotNull(TEXT("The same picture at rest"), Rested))
				{
					Levels.Add(Opening::RankOf(ScreenPanels::All()[Picture.Panels[0]]), Picture.Layers[0].Level / Rested->Layers[0].Level);
				}
			}

			TestEqual(TEXT("The delay a rank"), Opening::PanelDelays::HeartOnSkinSeconds, 0.06);
			TestTrue(TEXT("The wall is up"), Levels.FindRef(0.0) > 1.3);
			TestTrue(TEXT("The first wing follows"), Levels.FindRef(1.0) > 1.0 && Levels.FindRef(1.0) < Levels.FindRef(0.0));
			TestTrue(TEXT("The last wing has not felt it"), Levels.FindRef(5.0) <= 1.0);
		});
	});
}

#endif
