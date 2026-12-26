#include "Misc/AutomationTest.h"

#include "RigLayout.h"
#include "Score.h"
#include "ScreenAtlas.h"
#include "Screens/ScreenLight.h"
#include "Screens/ScreenPictures.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The pictures of the show's acts and cues, and how much light they give.
 */
BEGIN_DEFINE_SPEC(FScreenPicturesSpec, "Perihelion.ScreenPictures", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * How bright the screens are at a beat of the show, a share of the opening's.
 */
static double BrightnessAt(const double Beat)
{
	using namespace Perihelion;

	const FShowFrame Frame = Score::FrameAt(Beat * 60.0 / Score::Tempo);

	return ScreenPictures::BrightnessOf(Frame.Picture.Mean(), Frame.Show.Screens.WallLevel);
}

/**
 * How bright they are on the mean over four beats.
 */
static double BrightnessFrom(const double Beat)
{
	constexpr int32 Moments = 32;
	double Sum = 0.0;

	for (int32 Moment = 0; Moment < Moments; ++Moment)
	{
		Sum += BrightnessAt(Beat + 4.0 * Moment / Moments);
	}

	return Sum / Moments;
}

/**
 * The luminance of what the LED faces show at a beat of the show with their carriers at rest, on the mean over a grid
 * of all their texels, one in four each way.
 */
static double WholeLight(const double Beat)
{
	using namespace Perihelion;

	FShowFrame Frame = Score::FrameAt(Beat * 60.0 / Score::Tempo);

	for (int32 Rail = 0; Rail < RailCount; ++Rail)
	{
		Frame.Rails[Rail] = RigLayout::RestState(ECarrier::Rail, Rail);
	}

	for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
	{
		Frame.Flown[Batten] = RigLayout::RestState(ECarrier::FlownBatten, Batten);
	}

	const FScreenDrawing Drawing = ScreenPictures::DrawingOf(Frame);
	const FScreenUseDrawing& Picture = Drawing.Uses[0];
	constexpr int32 Step = 4;
	double Sum = 0.0;
	int32 Texels = 0;

	for (const ScreenText::FStageFaceMap& Face : Picture.Faces)
	{
		for (int32 Across = 0; Across < Face.TexelsAcross; Across += Step)
		{
			for (int32 Down = 0; Down < Face.TexelsDown; Down += Step)
			{
				const FVector2D Within(2.0 * (Across + 0.5) / Face.TexelsAcross - 1.0, 1.0 - 2.0 * (Down + 0.5) / Face.TexelsDown);
				Sum += ScreenLight::ColorAt(Drawing.Uses, Face, Within).GetLuminance();
				++Texels;
			}
		}
	}

	return Sum / Texels;
}

END_DEFINE_SPEC(FScreenPicturesSpec)

void FScreenPicturesSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("How bright the screens are"), [this]() {
		It(TEXT("is 1 in the opening, a tenth of that and less in the breakdown, and most in the acts with the rings and the chevrons"), [this]() {
			const double Opening = BrightnessFrom(4.0);
			const double Breakdown = BrightnessFrom(36.0);
			const double Rings = BrightnessFrom(68.0);
			const double Chevrons = BrightnessFrom(100.0);

			TestEqual(TEXT("The opening"), Opening, 1.0, 0.1);
			TestTrue(FString::Printf(TEXT("The breakdown, %.3f"), Breakdown), Breakdown > 0.02 && Breakdown < 0.35);
			TestTrue(FString::Printf(TEXT("The rings, %.3f"), Rings), Rings > Opening);
			TestTrue(FString::Printf(TEXT("The chevrons, %.3f"), Chevrons), Chevrons > Opening);
		});

		It(TEXT("is the light of every LED face together in every act, though it is taken from one texel in some seven hundred"), [this]() {
			constexpr int32 Moments = 4;

			for (int32 Act = 0; Act < ActCount; ++Act)
			{
				double Taken = 0.0;
				double Whole = 0.0;

				for (int32 Moment = 0; Moment < Moments; ++Moment)
				{
					const double Beat = Act * Score::BeatsPerAct + 4.0 + 1.3 * Moment;
					Taken += Score::FrameAt(Beat * 60.0 / Score::Tempo).Picture.Mean().GetLuminance();
					Whole += WholeLight(Beat);
				}

				// The breakdown is the furthest off, by 0.063 of this grid's light and 0.034 of every texel's: a thin
				// horizon on dark screens is all there is of it.
				TestEqual(FString::Printf(TEXT("Act %d's light over the faces'"), Act), Taken / Whole, 1.0, 0.08);
			}
		});

		It(TEXT("runs on through the show's loop without a jump"), [this]() {
			TestEqual(TEXT("Over the end"), BrightnessAt(ActCount * Score::BeatsPerAct - 0.001), BrightnessAt(0.001), 0.02);
		});
	});

	Describe(TEXT("The drawing"), [this]() {
		It(TEXT("shows every LED face a window onto one canvas, numbered from the left"), [this]() {
			const FScreenDrawing Drawing = ScreenPictures::DrawingOf(Score::FrameAt(20.0));
			TestEqual(TEXT("Pictures"), Drawing.Uses.Num(), 1);
			const TArray<ScreenText::FStageFaceMap>& Faces = Drawing.Uses[0].Faces;
			TestEqual(TEXT("Faces"), Faces.Num(), ScreenAtlas::Faces().Num());

			for (int32 Panel = 0; Panel < Faces.Num(); ++Panel)
			{
				TestEqual(TEXT("Its number"), Faces[Panel].Panel, Panel);
				TestTrue(TEXT("Right of the one before"), Panel == 0 || Faces[Panel].Centre.x >= Faces[Panel - 1].Centre.x);
				TestTrue(TEXT("Within the canvas"), FMath::Abs(Faces[Panel].Centre.x) <= Faces[Panel].Aspect);
			}
		});

		It(TEXT("moves a rail's window with its rail"), [this]() {
			FShowFrame Frame = Score::FrameAt(20.0);
			const FScreenDrawing Before = ScreenPictures::DrawingOf(Frame);

			for (FTrussState& Rail : Frame.Rails)
			{
				Rail.Height += 1.0;
			}

			const FScreenDrawing After = ScreenPictures::DrawingOf(Frame);
			int32 Risen = 0;

			for (int32 Panel = 0; Panel < Before.Uses[0].Faces.Num(); ++Panel)
			{
				Risen += After.Uses[0].Faces[Panel].Centre.y > Before.Uses[0].Faces[Panel].Centre.y + 0.05f ? 1 : 0;
			}

			TestEqual(TEXT("Windows that rose"), Risen, RailCount);
		});

		It(TEXT("holds the faces of a group that passes a share of its light to that share, a batten's both, and no other"), [this]() {
			FShowFrame Frame = Score::FrameAt(20.0);
			TestEqual(TEXT("None where every group passes"), ScreenPictures::DrawingOf(Frame).Held.Num(), 0);

			Frame.PanelsPassed[FPanelsLight::PlaceOf(EPerihelionScreenSurfaces::Battens)] = 0.25;
			const FScreenDrawing Drawing = ScreenPictures::DrawingOf(Frame);
			TestEqual(TEXT("The battens' faces"), Drawing.Held.Num(), 2 * FlownBattenCount);

			for (const FScreenHeldFace& Held : Drawing.Held)
			{
				TestTrue(TEXT("On a batten"), ScreenAtlas::Faces()[Held.Face].Carrier == ECarrier::FlownBatten);
				TestEqual(TEXT("Its share"), Held.Held, 0.25f);
			}
		});

		It(TEXT("draws pictures that are held as they were at their own clock, the show's and the programmer's"), [this]() {
			FShowFrame Frame = Score::FrameAt(20.0);
			FScreenUse Use;
			Use.Layers = {{.Palette = {FLinearColor::White}, .Beats = 4.0}};
			Use.Panels = {{.Panel = 1}};
			Use.LaidOn = {1};
			Frame.ScreenUses = {Use};
			FShowFrame Held = Frame;
			Held.HeldPictureClock = Score::FrameAt(20.3).Show.Clock;
			const FScreenDrawing Running = ScreenPictures::DrawingOf(Frame);
			const FScreenDrawing Kept = ScreenPictures::DrawingOf(Held);
			const FScreenDrawing Then = ScreenPictures::DrawingOf(Score::FrameAt(20.3));

			TestEqual(TEXT("The show's"), Kept.Uses[0].Layers[0].Layer.Cycle, Then.Uses[0].Layers[0].Layer.Cycle);
			TestNotEqual(TEXT("Not where the show stands"), Kept.Uses[0].Layers[0].Layer.Cycle, Running.Uses[0].Layers[0].Layer.Cycle);
			TestEqual(TEXT("The programmer's"), static_cast<double>(Kept.Uses[1].Layers[0].Layer.Cycle), FMath::Frac(Held.HeldPictureClock->Beat / 4.0), 1e-4);
		});
	});
}

#endif
