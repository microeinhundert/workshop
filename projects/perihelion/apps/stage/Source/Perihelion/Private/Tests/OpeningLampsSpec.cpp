#include "Misc/AutomationTest.h"

#include "RigLayout.h"
#include "RigLights.h"
#include "Score.h"
#include "Score/Opening.h"
#include "Score/OpeningCrossing.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the opening gives the hall beside its picture: the rig's lamps, and the light
 * the screens throw on the front rows and into the haze beside them.
 */
BEGIN_DEFINE_SPEC(FOpeningLampsSpec, "Perihelion.OpeningLamps", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
/**
 * Checks that no lamp, laser or pixel line gives light at a beat of the opening.
 */
void TestDark(double Beat);
END_DEFINE_SPEC(FOpeningLampsSpec)

namespace
{
	using namespace Perihelion;

	/**
	 * How long a beat lasts, seconds.
	 */
	constexpr double BeatSeconds = 60.0 / Score::Tempo;

	/**
	 * A frame at a beat since the opening began, in the show too.
	 */
	FShowFrame FrameOn(const double Beat)
	{
		FShowFrame Frame = Score::FrameFrom(Opening::StateAt(Beat * BeatSeconds));
		Opening::RingOn(Frame);

		return Frame;
	}

	/**
	 * The light of the heads of a frame that a side of the hall has, -1 for the left and 1 for the right.
	 */
	double LightOn(const FShowFrame& Frame, const double Side)
	{
		double Light = 0.0;

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			Light += Side * RigLayout::Fixtures()[Id].PlanPosition.X > 0.0 ? RigLights::Output(Frame.Fixtures[Id]) : 0.0;
		}

		return Light;
	}

	/**
	 * The light of all heads of a frame.
	 */
	double LightOf(const FShowFrame& Frame)
	{
		double Light = 0.0;

		for (const FFixtureState& Head : Frame.Fixtures)
		{
			Light += RigLights::Output(Head);
		}

		return Light;
	}

	/**
	 * The light of all lasers of a frame.
	 */
	double LasersOf(const FShowFrame& Frame)
	{
		double Light = 0.0;

		for (const FLaserState& Laser : Frame.Lasers)
		{
			Light += Laser.Level;
		}

		return Light;
	}
}

void FOpeningLampsSpec::TestDark(const double Beat)
{
	const FShowFrame Frame = FrameOn(Beat);
	double Lines = 0.0;

	for (const FPixelTubeState& Tube : Frame.PixelTubes)
	{
		Lines = FMath::Max(Lines, Tube.Level);
	}

	TestEqual(FString::Printf(TEXT("The rig at beat %.1f"), Beat), LightOf(Frame) + LasersOf(Frame) + Lines, 0.0, 1e-6);
}

void FOpeningLampsSpec::Define()
{
	It(TEXT("leaves the hall to the screens on the edge, the skin and the ring, as the name strikes and in the black"), [this]() {
		for (const double Beat : {0.5, 6.0, 11.5, 12.5, 16.0, 19.9, 30.3, 34.0, 40.3, 43.4, Opening::BlackBeat, 55.9})
		{
			TestDark(Beat);
		}
	});

	It(TEXT("gives the whole sun's light, and takes it from the left lamps first as the Earth comes over them"), [this]() {
		TestTrue(TEXT("The sun lights both sides, or the right alone"), LightOn(FrameOn(21.0), 1.0) > 0.0);
		double Before = 1e9;

		for (int32 Step = 0; Step < 9; ++Step)
		{
			const double Beat = 21.0 + Step;
			const FShowFrame Frame = FrameOn(Beat);
			TestTrue(FString::Printf(TEXT("The left has no more light than the right at beat %.0f"), Beat), LightOn(Frame, -1.0) <= LightOn(Frame, 1.0) + 1e-6);
			TestTrue(FString::Printf(TEXT("No more light than a beat before at beat %.0f"), Beat), LightOf(Frame) <= Before + 1e-6);
			Before = LightOf(Frame);
		}

		TestEqual(TEXT("None on the left while a crescent still stands"), LightOn(FrameOn(27.0), -1.0), 0.0, 1e-6);
	});

	It(TEXT("climbs with the fire under the name, higher with each pair of the heart's strokes"), [this]() {
		double Before = 0.0;

		for (const double Stroke : {44.0, 46.0, 48.0, 50.0, 52.0, 54.0})
		{
			const double Struck = LightOf(FrameOn(Stroke + 0.4));
			TestTrue(FString::Printf(TEXT("Brighter with the stroke at beat %.0f: %.3f after %.3f"), Stroke, Struck, Before), Struck > Before);
			Before = Struck;
		}

		const FShowFrame Risen = FrameOn(54.4);

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			if (RigLayout::Fixtures()[Id].Group == EFixtureGroup::BackRow)
			{
				TestEqual(TEXT("No shaft of the back row crosses the name"), RigLights::Output(Risen.Fixtures[Id]), 0.0, 1e-6);
			}
		}

		TestTrue(TEXT("It swells with a pair"), LightOf(FrameOn(48.4)) > 1.2 * LightOf(FrameOn(47.95)));
	});

	It(TEXT("strikes with the hit's front, stands back behind the fire until the act's picture comes, and is the show's as the hit has rung out"), [this]() {
		constexpr double Hit = Opening::Beats;
		const double Shown = LightOf(Score::FrameFrom(Score::StateAt(4.5 * BeatSeconds)));
		TestTrue(TEXT("The front lights the lamps"), LightOf(FrameOn(Hit + 0.8)) > 0.0);
		TestTrue(TEXT("They stand back"), LightOf(FrameOn(Hit + 4.5)) < 0.3 * Shown);
		TestEqual(TEXT("No laser before the fire burns down"), LasersOf(FrameOn(Hit + 4.9)), 0.0, 1e-6);

		const double End = Opening::RingBeats + 0.01;
		TestEqual(TEXT("The show's own light"), LightOf(FrameOn(Hit + End)), LightOf(Score::FrameFrom(Score::StateAt(End * BeatSeconds))), 1e-6);
		TestEqual(TEXT("The show's own lasers"), LasersOf(FrameOn(Hit + End)), LasersOf(Score::FrameFrom(Score::StateAt(End * BeatSeconds))), 1e-6);
	});

	It(TEXT("throws the screens' light on the hall in the opening alone, and not into the haze beside the ring and the name"), [this]() {
		FPanelsLight Light;
		Light.Groups[FPanelsLight::PlaceOf(EPerihelionScreenSurfaces::Wall)] = FLinearColor(0.3f, 0.1f, 0.02f, 0.5f);
		Light.Groups[FPanelsLight::PlaceOf(EPerihelionScreenSurfaces::Wings)] = FLinearColor(0.2f, 0.1f, 0.02f, 0.3f);

		/**
		 * The glow at a beat since the opening began.
		 */
		const auto Glow = [&Light](const double Beat) {
			return Opening::GlowAt(Opening::StateAt(Beat * BeatSeconds), Light);
		};

		TestTrue(TEXT("On the skin, a glow"), Glow(16.0).Wall.R > 0.0f && Glow(16.0).Wings.R > 0.0f && Glow(16.0).InHaze == 1.0);

		for (const double Beat : {31.0, 40.3, 47.0, 54.9})
		{
			TestTrue(FString::Printf(TEXT("None beside the wall at beat %.1f"), Beat), Glow(Beat).InHaze == 0.0);
		}

		TestTrue(TEXT("Beside the blades"), Glow(47.0).Wings.R > 0.0f);
		TestTrue(TEXT("The Earth takes the left wings'"), Glow(25.0).OnLeft < 0.05 && Glow(47.0).OnLeft == 1.0);
		TestTrue(TEXT("The sun lights the middle of the rows"), Glow(21.0).WallOnRows > 3.0 && Glow(21.0).WingsOnRows < 0.5);
		TestTrue(TEXT("The fire lights their sides as it climbs"), Glow(43.0).WingsOnRows == 1.0 && Glow(48.0).WingsOnRows > 1.0 && Glow(54.0).WingsOnRows > 3.0);
		TestTrue(TEXT("The rows are dark before the black"), Glow(Opening::BlackBeat - 0.02).WallOnRows == 0.0 && Glow(Opening::BlackBeat - 0.02).WingsOnRows == 0.0);
		TestTrue(TEXT("The hit takes neither over"), Glow(Opening::Beats + 0.5).WallOnRows == 1.0 && Glow(Opening::Beats + 0.5).WingsOnRows == 1.0);
		TestTrue(TEXT("In the show, no glow"), Opening::GlowAt(Score::StateAt(1.0), Light) == Opening::FScreenGlow());
		TestEqual(TEXT("And none once the hit has rung out"), static_cast<double>(Glow(Opening::Beats + Opening::RingBeats).Wall.R), 0.0, 1e-6);
	});
}

#endif
