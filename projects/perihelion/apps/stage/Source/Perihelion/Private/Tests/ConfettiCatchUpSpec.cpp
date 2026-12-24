#include "Misc/AutomationTest.h"

#include "ConfettiCatchUp.h"
#include "ConfettiFall.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * How the confetti catches up with a late moment: what one frame works out of the fall, and when a capture may be
 * taken.
 */
BEGIN_DEFINE_SPEC(FConfettiCatchUpSpec, "Perihelion.ConfettiCatchUp", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The pieces of the show's shot.
 */
static constexpr int32 ShowPieces = 500000;

/**
 * How many frames a shot that lies so many steps behind takes to catch up, 0 where it does not within a thousand.
 */
static int32 FramesFor(const int32 Pieces, int32 Behind)
{
	int32 Frames = 0;

	while (Behind > 0 && Frames < 1000)
	{
		Perihelion::ConfettiCatchUp::FFrameWork Work(true);
		Behind -= Work.Take(Pieces, Behind);
		++Frames;
	}

	return Behind == 0 ? Frames : 0;
}

END_DEFINE_SPEC(FConfettiCatchUpSpec)

void FConfettiCatchUpSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("bounds what one frame works out, however many pieces and steps two shots ask for"), [this]() {
		for (const int32 Pieces : {1, 1000, ShowPieces, ConfettiLayout::ConfettiMost})
		{
			for (const int32 Behind : {0, 1, 75, 160, 6000})
			{
				ConfettiCatchUp::FFrameWork Work(true);
				const int32 Last = Work.Take(Pieces, Behind);
				const int32 Earlier = Work.Take(Pieces, Behind);
				const FString What = FString::Printf(TEXT("%d pieces %d steps behind"), Pieces, Behind);
				TestTrue(What, (static_cast<int64>(Last) + Earlier) * Pieces <= ConfettiCatchUp::MostWork);
				TestTrue(What + TEXT(", no step past the moment"), Last >= 0 && Last <= Behind && Earlier >= 0 && Earlier <= Behind);
			}
		}
	});

	It(TEXT("catches up over the next frames: the show's shot at 52.5 s in five, at 61 s in ten"), [this]() {
		TestEqual(TEXT("75 steps"), FramesFor(ShowPieces, 75), 5);
		TestEqual(TEXT("160 steps"), FramesFor(ShowPieces, 160), 10);
		TestTrue(TEXT("The largest shot, ten minutes on"), FramesFor(ConfettiLayout::ConfettiMost, 6000) > 0);
	});

	It(TEXT("takes both shots of a playing show their step in the same frame"), [this]() {
		ConfettiCatchUp::FFrameWork Work(true);
		TestEqual(TEXT("The last"), Work.Take(ConfettiLayout::ConfettiMost, 1), 1);
		TestEqual(TEXT("The one before"), Work.Take(ConfettiLayout::ConfettiMost, 1), 1);
	});

	It(TEXT("takes every step at once where no bound is set"), [this]() {
		ConfettiCatchUp::FFrameWork Work(false);
		TestEqual(TEXT("The last"), Work.Take(ShowPieces, 160), 160);
		TestEqual(TEXT("The one before"), Work.Take(ShowPieces, 6000), 6000);
	});

	It(TEXT("holds a capture back while the confetti catches up and until the picture has settled"), [this]() {
		ConfettiCatchUp::FCaptureWait Wait;
		TestFalse(TEXT("None waits where nothing is to catch up"), Wait.Waits(true));
		TestTrue(TEXT("One waits while the confetti is behind"), Wait.Waits(false));

		for (int32 Frame = 1; Frame < ConfettiCatchUp::FCaptureWait::SettlingFrames; ++Frame)
		{
			TestTrue(TEXT("And while the picture settles"), Wait.Waits(true));
		}

		TestFalse(TEXT("And then no more"), Wait.Waits(true));
		TestTrue(TEXT("The next jump holds one again"), Wait.Waits(false));
	});
}

#endif
