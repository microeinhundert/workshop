#include "Misc/AutomationTest.h"

#include "HallSound/PictureDelay.h"

#if WITH_DEV_AUTOMATION_TESTS && WITH_EDITOR

/**
 * What the light expects a picture to take until it is seen.
 */
BEGIN_DEFINE_SPEC(FPictureDelaySpec, "Perihelion.PictureDelay", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FPictureDelaySpec)

void FPictureDelaySpec::Define()
{
	using namespace Perihelion;

	It(TEXT("expects a picture once those before it are done, and half of how long it then stands"), [this]() {
		// 20 ms after the last was done, with one more before it: that one is done in 80 ms, and this one 100 ms later.
		TestEqual(TEXT("Seconds"), FPictureDelay::Expect(10.0, 0.1, 2, 10.02), 0.18 + 0.05, 1e-9);
	});

	It(TEXT("expects an overdue picture no sooner than one takes"), [this]() {
		TestEqual(TEXT("Seconds"), FPictureDelay::Expect(10.0, 0.1, 1, 10.3), 0.1 + 0.05, 1e-9);
	});

	It(TEXT("expects no picture later than the longest that is believed"), [this]() {
		// As with a window that is not drawn for a while, whose pictures are settled and never done.
		TestEqual(TEXT("Seconds"), FPictureDelay::Expect(10.0, 0.1, 500, 10.02), FPictureDelay::LongestSeconds, 1e-9);
	});

	It(TEXT("takes the pace of the last three pictures, so that it is over a change after them"), [this]() {
		TestEqual(TEXT("Before the third, seconds"), FPictureDelay::PaceOf({1.0, 1.06, 1.12}), 0.0);
		TestEqual(TEXT("At a steady pace, seconds"), FPictureDelay::PaceOf({1.0, 1.06, 1.12, 1.18}), 0.06, 1e-9);
		TestEqual(TEXT("Three pictures after a slower one began, seconds"), FPictureDelay::PaceOf({1.0, 1.06, 1.12, 1.22, 1.32, 1.42}), 0.1, 1e-9);
	});

	It(TEXT("does not believe a picture that was held up for longer than any takes"), [this]() {
		TestEqual(TEXT("Seconds"), FPictureDelay::PaceOf({1.0, 1.1, 1.2, 21.2}), (0.1 + 0.1 + FPictureDelay::LongestSeconds) / 3.0, 1e-9);
	});

	It(TEXT("expects nothing before the pace is known"), [this]() {
		TestEqual(TEXT("Seconds"), FPictureDelay::Measure()->Seconds(), 0.0);
	});
}

#endif
