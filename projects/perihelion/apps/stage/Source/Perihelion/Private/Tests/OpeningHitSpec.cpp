#include "Misc/AutomationTest.h"

#include "Score/Opening.h"
#include "Score/OpeningPanels.h"
#include "Screens/OpeningPictures.h"
#include "Screens/ScreenPanels.h"
#include "Screens/ScreenPictures.h"
#include "Screens/WallNames.h"
#include "Tests/ShownOnPanel.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	using namespace Perihelion;

	/**
	 * The mean of what a panel shows some beats after the hit, over a grid of its places.
	 */
	FLinearColor MeanAfter(const double After, const int32 Panel)
	{
		constexpr int32 Side = 9;
		const FScreenDrawing Drawing = ShownOnPanel::DrawingAt(Opening::Beats + After);
		FLinearColor Sum = FLinearColor::Black;

		for (int32 Place = 0; Place < Side * Side; ++Place)
		{
			const int32 Row = Place / Side;
			Sum += ShownOnPanel::At(Drawing, Panel, FVector2D(Place % Side - 4, Row - 4) / 4.5);
		}

		return Sum / (Side * Side);
	}
}

/**
 * The opening's last shot, the hit (`projects/perihelion/docs/design-sheet/opening.md`): a shock
 * that rolls outward over the screens from the LED wall, and the fire it leaves for the show.
 */
BEGIN_DEFINE_SPEC(FOpeningHitSpec, "Perihelion.OpeningHit", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FOpeningHitSpec)

void FOpeningHitSpec::Define()
{
	It(TEXT("strikes the LED wall and the booth at once and every other screen .11 of a beat later a rank"), [this]() {
		const TConstArrayView<FScreenPanel> Panels = ScreenPanels::All();
		TArray<int32> Shown;

		for (const OpeningPictures::FPicture& Picture : OpeningPictures::PicturesAt({}, Opening::Beats))
		{
			Shown.Append(Picture.Panels);
		}

		Shown.Sort();
		TestEqual(TEXT("Panels with a picture"), Shown.Num(), ScreenPanels::Count);

		for (int32 Panel = 0; Panel < Panels.Num(); ++Panel)
		{
			const double Struck = 0.11 * Opening::RankOf(Panels[Panel]);

			if (Struck > 0.0)
			{
				TestEqual(FString::Printf(TEXT("Panel %d is dark before the front"), Panel), MeanAfter(FMath::Max(Struck - 0.021, 0.0), Panel).GetLuminance(), 0.0f, 1e-4f);
			}

			const double Light = MeanAfter(Struck + 0.06, Panel).GetLuminance();
			TestTrue(FString::Printf(TEXT("Panel %d gives %.3f behind it"), Panel, Light), Light > 0.25);
		}
	});

	It(TEXT("blinds white on the wall and leaves fire in the ember's colour within two beats"), [this]() {
		const FLinearColor Blast = MeanAfter(0.05, 0);
		const FLinearColor Fire = MeanAfter(2.0, 0);
		TestTrue(FString::Printf(TEXT("The blast: %s"), *Blast.ToString()), Blast.GetLuminance() > 0.5 && Blast.B > 0.45 * Blast.R);
		TestTrue(FString::Printf(TEXT("The fire: %s"), *Fire.ToString()), Fire.GetLuminance() < 0.4 * Blast.GetLuminance() && Fire.B < 0.3 * Fire.R && Fire.R > 0.05);
	});

	It(TEXT("shows no name"), [this]() {
		const std::atomic<bool> bIsGivenUp = false;
		FScreenState Screens;
		Screens.OpeningName = WallNames::NameOf(TEXT("Ada"), WallNames::FNameTypefaces(), bIsGivenUp);

		for (const double After : {0.0, 2.0, 4.0, 7.0})
		{
			for (const OpeningPictures::FPicture& Picture : OpeningPictures::PicturesAt(Screens, Opening::Beats + After))
			{
				TestFalse(FString::Printf(TEXT("A drawing %.0f beats after the hit"), After), Picture.Layers[0].Drawing.IsValid() || Picture.Layers.Num() > 1);
			}
		}
	});
}

#endif
