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
	 * The panels that show a picture of the opening's at a beat, each as often as it does.
	 */
	TArray<int32> PanelsLitAt(const double Beat)
	{
		TArray<int32> Lit;

		for (const OpeningPictures::FPicture& Picture : OpeningPictures::PicturesAt({}, Beat))
		{
			Lit.Append(Picture.Panels);
		}

		return Lit;
	}
}

/**
 * The opening's second shot, the star's skin on every screen
 * (`projects/perihelion/docs/design-sheet/opening.md`): which screen cuts to it when, and how
 * the heart shows on it. That the limit on flicker leaves out none of it is `DeskOpeningSpec`'s.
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

	Describe(TEXT("the cut to the skin"), [this]() {
		It(TEXT("takes the LED wall and the booth on beat 12, and every other screen half a beat after the rank before it"), [this]() {
			const TConstArrayView<FScreenPanel> Panels = ScreenPanels::All();

			for (const double Beat : {12.0, 12.4, 12.6, 13.1, 13.9, 14.6, 16.0, 19.9})
			{
				const TArray<int32> Lit = PanelsLitAt(Beat);

				for (int32 Panel = 0; Panel < Panels.Num(); ++Panel)
				{
					const bool bIsDue = Beat >= Opening::SkinBeat + Opening::PanelDelays::SkinCutBeats * Opening::RankOf(Panels[Panel]);
					const int32 Times = Lit.FilterByPredicate([Panel](const int32 Shown) {
						return Shown == Panel;
					}).Num();
					TestEqual(FString::Printf(TEXT("Beat %.1f: panel %d"), Beat, Panel), Times, bIsDue ? 1 : 0);
				}
			}

			TestEqual(TEXT("All but the outermost wings at beat 14.4"), PanelsLitAt(14.4).Num(), Panels.Num() - 2);
			TestEqual(TEXT("Every screen by beat 14.5"), PanelsLitAt(14.5).Num(), Panels.Num());
		});

		It(TEXT("leaves a screen the part it cut to until the shot ends, however many cut in after it"), [this]() {
			TMap<int32, FScreenLayer> CutTo;

			for (int32 Tenth = 0; Opening::SkinBeat + 0.1 * Tenth < Opening::CrossingBeat; ++Tenth)
			{
				const double Beat = Opening::SkinBeat + 0.1 * Tenth;

				for (const OpeningPictures::FPicture& Picture : OpeningPictures::PicturesAt({}, Beat))
				{
					for (const int32 Panel : Picture.Panels)
					{
						const FScreenLayer& Now = Picture.Layers[0];
						const FScreenLayer& First = CutTo.FindOrAdd(Panel, Now);
						TestTrue(FString::Printf(TEXT("Beat %.1f: panel %d shows part %d and cut to %d"), Beat, Panel, Now.Seed, First.Seed), Now.Seed == First.Seed && Now.First == First.First && Now.Second == First.Second);
					}
				}
			}

			TestEqual(TEXT("Every screen"), CutTo.Num(), ScreenPanels::All().Num());
		});

		It(TEXT("shows each screen a part of its own: the wall and the booth one plain, every other rank a close-up framed by its panel"), [this]() {
			TSet<int32> Seeds;

			for (const OpeningPictures::FPicture& Picture : OpeningPictures::PicturesAt({}, 19.0))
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
				const double LevelBefore = OpeningPictures::PicturesAt({}, First)[0].Layers[0].Level;
				const double LightBefore = WallLightAt(First);
				double MostLevel = 0.0;
				double MostLight = 0.0;

				for (int32 Taken = 0; Taken * Step < FlashLimits::LeastSeconds * Score::Tempo / 60.0; ++Taken)
				{
					MostLevel = FMath::Max(MostLevel, OpeningPictures::PicturesAt({}, First + Taken * Step)[0].Layers[0].Level);
					MostLight = FMath::Max(MostLight, WallLightAt(First + Taken * Step));
				}

				TestTrue(FString::Printf(TEXT("Beat %.0f: its level from %.2f to %.2f"), First, LevelBefore, MostLevel), MostLevel > Lift * LevelBefore);
				TestTrue(FString::Printf(TEXT("Beat %.0f: its light from %.3f to %.3f of white"), First, LightBefore, MostLight), MostLight > Lit * LightBefore);
			}
		});

		It(TEXT("reaches a rank later than the one before it, by 60 ms"), [this]() {
			TMap<double, double> Levels;
			const TArray<OpeningPictures::FPicture> AtRest = OpeningPictures::PicturesAt({}, 16.0);

			// A fifth of a beat into the first stroke of a pair, an outer rank is behind an inner one.
			for (const OpeningPictures::FPicture& Picture : OpeningPictures::PicturesAt({}, 16.2))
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
