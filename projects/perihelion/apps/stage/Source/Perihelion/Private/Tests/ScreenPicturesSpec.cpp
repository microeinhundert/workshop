#include "Misc/AutomationTest.h"

#include "Score.h"
#include "ScreenAtlas.h"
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

	return ScreenPictures::BrightnessOf(Frame.Picture, Frame.Show.Screens.WallLevel);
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
	});
}

#endif
