#include "Misc/AutomationTest.h"

#include "Score/Opening.h"
#include "Stage/PicturesAhead.h"
#include "Stage/RoomLights.h"
#include "Stage/ShowSteps.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The light of the held pictures over the steps to come, which one look ahead leaves to the next.
 */
BEGIN_DEFINE_SPEC(FPicturesAheadSpec, "Perihelion.PicturesAhead", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The step the pictures are drawn from.
 */
static constexpr int32 First = 600;

/**
 * A programmer that holds a turning tunnel on every LED panel.
 */
static Perihelion::FProgrammer Holding()
{
	FPerihelionScreenUse Use;
	FPerihelionScreenLayer& Layer = Use.Layers.AddDefaulted_GetRef();
	Layer.Name = TEXT("Tunnel");
	Layer.Generator = EPerihelionScreenGenerator::Tunnel;
	Layer.Beats = 2.0;
	Perihelion::FProgrammer Programmer;
	Programmer.Program(FPerihelionScreens{{Use}}, 0.0);

	return Programmer;
}

END_DEFINE_SPEC(FPicturesAheadSpec)

void FPicturesAheadSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("draws anew what an overtaken look left undrawn"), [this]() {
		const FProgrammer Programmer = Holding();
		const FPlayback Playback(Score::BuiltIn());
		const FShowState State = Programmer.StateOver(Playback.StateAt({.Seconds = ShowSteps::MomentOf(First)}), 1.0);
		FPicturesAhead Pictures(Programmer, Playback, {.Seconds = ShowSteps::MomentOf(First)}, 1.0);
		constexpr int32 Last = First + 20;

		TestFalse(TEXT("None for the look that was overtaken"), Pictures.At(First + 1, Last, true).IsSet());

		const FProgrammer::FPictureAt PictureAt = Programmer.PicturesFrom(State);
		int32 Alike = 0;

		for (int32 Step = First + 1; Step <= Last; ++Step)
		{
			const TOptional<FPanelsLight> Light = Pictures.At(Step, Last, false);
			Alike += Light && *Light == PictureAt(Programmer.StateOver(Playback.StateAt({.Seconds = ShowSteps::MomentOf(Step)}), 1.0).Clock.Beat) ? 1 : 0;
		}

		TestEqual(TEXT("Steps the next look has right"), Alike, Last - First);
	});

	It(TEXT("serves a look from its own step on, as far as one look reaches"), [this]() {
		const FPicturesAhead Pictures(Holding(), FPlayback(Score::BuiltIn()), {.Seconds = ShowSteps::MomentOf(First)}, 1.0);
		const int32 Reach = FRoomLights::StepsAhead(1.0);

		TestFalse(TEXT("The step before"), Pictures.Serves(First - 1, false));
		TestTrue(TEXT("Its own"), Pictures.Serves(First, false));
		TestTrue(TEXT("The last"), Pictures.Serves(First + Reach, false));
		TestFalse(TEXT("The step after"), Pictures.Serves(First + Reach + 1, false));
	});

	It(TEXT("serves the show's first steps only with the hit it was made with, and those after it either way"), [this]() {
		const int32 LastRinging = ShowSteps::Nearest(Opening::RingSeconds) - 1;

		for (const bool bIsRinging : {false, true})
		{
			const FPicturesAhead Pictures(Holding(), FPlayback(Score::BuiltIn()), bIsRinging ? FShowMoment{.OpeningSeconds = Opening::LengthSeconds} : FShowMoment{}, 1.0);
			TestTrue(TEXT("With the same"), Pictures.Serves(LastRinging, bIsRinging));
			TestFalse(TEXT("With the other"), Pictures.Serves(LastRinging, !bIsRinging));
			TestTrue(TEXT("Rung out"), Pictures.Serves(LastRinging + 2, false));
		}
	});
}

#endif
