#include "Misc/AutomationTest.h"

#include "CanvasMips.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * When a canvas target's mips are built after its draws, told by frame numbers alone, with nothing rendered.
 */
BEGIN_DEFINE_SPEC(FCanvasMipsSpec, "Perihelion.CanvasMips", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FCanvasMipsSpec)

void FCanvasMipsSpec::Define()
{
	using namespace Perihelion::CanvasMips;

	It(TEXT("builds a canvas target's mips in a frame after its draw, never in the frame of the draw, where they read black"), [this]() {
		FSchedule Schedule;
		TestFalse(TEXT("Due before any draw"), Schedule.IsDue(10));

		Schedule.Drew(10);
		TestFalse(TEXT("Due in the frame of the draw"), Schedule.IsDue(10));
		TestTrue(TEXT("Due in the next frame"), Schedule.IsDue(11));
		TestTrue(TEXT("Due in a later frame, the first the tick sees"), Schedule.IsDue(14));
	});

	It(TEXT("builds them once, and puts them off again with each later draw"), [this]() {
		FSchedule Schedule;
		Schedule.Drew(10);
		Schedule.Built();
		TestFalse(TEXT("Due once built"), Schedule.IsDue(12));

		Schedule.Drew(12);
		Schedule.Drew(13);
		TestFalse(TEXT("Due in the frame of the last draw"), Schedule.IsDue(13));
		TestTrue(TEXT("Due after the last draw"), Schedule.IsDue(14));
	});
}

#endif
