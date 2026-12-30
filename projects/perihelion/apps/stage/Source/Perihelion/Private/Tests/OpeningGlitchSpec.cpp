#include "Misc/AutomationTest.h"

#include "OpeningSound.h"
#include "Score.h"
#include "Score/Opening.h"
#include "Score/OpeningGlitch.h"
#include "Screens/OpeningPictures.h"
#include "Screens/ScreenLight.h"
#include "Screens/ScreenPanels.h"
#include "Screens/ScreenUses.h"
#include "ShownOnPanel.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	using namespace Perihelion;

	/**
	 * A moment within a step of the glitch, beats.
	 */
	double MiddleOf(const int32 Step)
	{
		const TConstArrayView<Opening::FGlitchStep> Steps = Opening::GlitchSteps();

		return FMath::Lerp(Steps[Step].Beat, Steps[Step + 1].Beat, 0.5);
	}

	/**
	 * How many of the glitch's steps have an end, which is all but the last.
	 */
	int32 StepCount()
	{
		return Opening::GlitchSteps().Num() - 1;
	}
}

/**
 * How the opening's second shot breaks into its third (`projects/perihelion/docs/design-sheet/opening.md`):
 * the steps the pictures and the sound share, the strips that change by them, and the light that stays.
 * That the limit on flicker leaves out none of it is `DeskOpeningSpec`'s.
 */
BEGIN_DEFINE_SPEC(FOpeningGlitchSpec, "Perihelion.OpeningGlitch", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FOpeningGlitchSpec)

void FOpeningGlitchSpec::Define()
{
	It(TEXT("goes from the skin to the whole sun in steps from beat 18.5, never back, and is whole on beat 20 and still from beat 20.375"), [this]() {
		const TConstArrayView<Opening::FGlitchStep> Steps = Opening::GlitchSteps();
		TestEqual(TEXT("It starts"), Steps[0].Beat, 18.5);
		TestEqual(TEXT("It starts as the skin"), Steps[0].Sun, 0.0);
		TestEqual(TEXT("It ends"), Steps.Last().Beat, 20.375);
		TestTrue(TEXT("It ends as the sun, whole and still"), Steps.Last().Sun == 1.0 && Steps.Last().Torn == 0.0);

		for (int32 Step = 1; Step < Steps.Num(); ++Step)
		{
			TestTrue(FString::Printf(TEXT("Step %d comes after the one before it, with no less of the sun"), Step), Steps[Step].Beat > Steps[Step - 1].Beat && Steps[Step].Sun >= Steps[Step - 1].Sun);
			TestEqual(FString::Printf(TEXT("Step %d: the sun is whole from beat 20 on"), Step), Steps[Step].Sun == 1.0, Steps[Step].Beat >= Opening::CrossingBeat);
		}

		TestFalse(TEXT("None before it"), Opening::GlitchAt(18.49).IsSet());
		TestEqual(TEXT("The first on its beat"), Opening::GlitchAt(18.5).Get(-1), 0);
		TestFalse(TEXT("None after it"), Opening::GlitchAt(20.375).IsSet());
	});

	It(TEXT("is heard by the same steps as it is seen by"), [this]() {
		const TArray<OpeningSound::FGlitchStep> Heard = OpeningSound::Marks().Glitch;

		if (!TestEqual(TEXT("Steps"), Heard.Num(), StepCount()))
		{
			return;
		}

		for (int32 Step = 0; Step < Heard.Num(); ++Step)
		{
			const double Middle = Heard[Step].From + 0.5 * Heard[Step].Seconds;
			const TArray<OpeningPictures::FPicture> Seen = OpeningPictures::PicturesAt({}, Middle * Score::Tempo / 60.0);
			const bool bIsTorn = Seen.ContainsByPredicate([](const OpeningPictures::FPicture& Picture) {
				return Picture.Tear.Torn > 0.0f;
			});
			const bool bIsSunWhole = !Seen.ContainsByPredicate([](const OpeningPictures::FPicture& Picture) {
				return Picture.Layers[0].Generator == EScreenGenerator::Skin;
			});
			TestEqual(FString::Printf(TEXT("Step %d: torn"), Step), Heard[Step].bIsTorn, bIsTorn);
			TestEqual(FString::Printf(TEXT("Step %d: the sun is whole"), Step), Heard[Step].bIsSunWhole, bIsSunWhole);
		}
	});

	It(TEXT("changes each strip of every screen from the fire to the sun once"), [this]() {
		// A light that neither picture has, so what is left of what lies beneath is told by it.
		const FLinearColor Beneath(0.0f, 0.0f, 1000.0f);
		constexpr int32 Places = 97;

		for (int32 Panel = 0; Panel < ScreenPanels::Count; ++Panel)
		{
			const ScreenAtlas::FFace& Face = ScreenAtlas::Faces()[ScreenPanels::All()[Panel].Front];
			TArray<bool> HasChanged;
			HasChanged.SetNumZeroed(Places);

			for (int32 Step = 0; Step < StepCount(); ++Step)
			{
				const FScreenDrawing Drawing = ShownOnPanel::DrawingAt(MiddleOf(Step));

				for (const FScreenUseDrawing& Use : Drawing.Uses)
				{
					for (const ScreenText::FStageFaceMap& Map : Use.Faces)
					{
						if (Use.Crossing != ScreenText::StageCrossingStrips || Face.Corner != FIntPoint(Map.CornerAcross, Map.CornerDown))
						{
							continue;
						}

						for (int32 Place = 0; Place < Places; ++Place)
						{
							const double Along = 2.0 * (Place + 0.5) / Places - 1.0;
							// The strips of a bar lie side by side, and those of every other screen one over another.
							const bool bIsBar = Map.TexelsAcross > 8 * Map.TexelsDown;
							const bool bIsSun = ScreenLight::ComposedOver(Beneath, Use, Map, bIsBar ? FVector2D(Along, 0.0) : FVector2D(0.0, Along)).B < Beneath.B;
							TestTrue(FString::Printf(TEXT("Panel %d, place %d: it stays the sun's in step %d"), Panel, Place, Step), bIsSun || !HasChanged[Place]);
							HasChanged[Place] = bIsSun;
						}
					}
				}
			}

			TestFalse(FString::Printf(TEXT("Panel %d: every strip has changed"), Panel), HasChanged.Contains(false));
		}
	});

	It(TEXT("has the fire hang still wherever a step is torn, and move on where none is"), [this]() {
		const TConstArrayView<Opening::FGlitchStep> Steps = Opening::GlitchSteps();

		for (int32 Step = 0; Step < StepCount() && Steps[Step].Sun < 1.0; ++Step)
		{
			const double Middle = MiddleOf(Step);
			TestEqual(FString::Printf(TEXT("Step %d: the fire's beat"), Step), OpeningPictures::PicturesAt({}, Middle)[0].Beat.Get(Middle), Steps[Step].Torn > 0.0 ? Steps[Step].Beat : Middle, 1e-9);
		}
	});

	It(TEXT("keeps the light of the wall and of the wings level from step to step, and at beat 20"), [this]() {
		for (const EPerihelionScreenSurfaces Group : {EPerihelionScreenSurfaces::Wall, EPerihelionScreenSurfaces::Wings})
		{
			/**
			 * The mean light of the group at a beat, a share of its white.
			 */
			const auto LightAt = [Group](const double Beat) {
				const FShowState State = Opening::StateAt(Beat * 60.0 / Score::Tempo);

				return static_cast<double>(ScreenUses::LightOver(State, {}, State.Clock.Beat).MeanOf(Group).GetLuminance());
			};

			const double Skin = LightAt(18.45);
			double Before = Skin;

			for (int32 Step = 0; Step < Opening::GlitchSteps().Num(); ++Step)
			{
				const double Now = LightAt(Opening::GlitchSteps()[Step].Beat + 0.01);
				TestTrue(FString::Printf(TEXT("Group %d, step %d: from %.4f to %.4f of its white"), static_cast<int32>(Group), Step, Before, Now), FMath::Abs(Now - Before) < 0.02);
				Before = Now;
			}
		}
	});

	It(TEXT("leaves the hall's light out of it, which goes over to the sun's evenly"), [this]() {
		FPanelsLight Light;
		Light.Groups[FPanelsLight::PlaceOf(EPerihelionScreenSurfaces::Wall)] = FLinearColor(0.3f, 0.1f, 0.02f, 0.5f);
		Light.Groups[FPanelsLight::PlaceOf(EPerihelionScreenSurfaces::Wings)] = FLinearColor(0.2f, 0.1f, 0.02f, 0.3f);

		/**
		 * What the screens throw into the hall at a beat, their own light the same.
		 */
		const auto Glow = [&Light](const double Beat) {
			return Opening::GlowAt(Opening::StateAt(Beat * 60.0 / Score::Tempo), Light);
		};

		const double Whole = FMath::Abs(Glow(20.5).WallOnRows - Glow(18.4).WallOnRows);
		TestTrue(TEXT("It goes over"), Whole > 1.0);

		for (int32 Place = 0; Place < 42; ++Place)
		{
			const double Beat = 18.4 + 0.05 * Place;
			const Opening::FScreenGlow Now = Glow(Beat);
			const Opening::FScreenGlow Next = Glow(Beat + 0.05);
			TestTrue(FString::Printf(TEXT("Beat %.2f: the rows"), Beat), FMath::Abs(Next.WallOnRows - Now.WallOnRows) < 0.08 * Whole);
			TestTrue(FString::Printf(TEXT("Beat %.2f: the left wings"), Beat), FMath::Abs(Next.OnLeft - Now.OnLeft) < 0.05);
		}
	});
}

#endif
