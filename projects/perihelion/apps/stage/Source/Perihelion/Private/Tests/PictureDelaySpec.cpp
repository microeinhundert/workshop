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

	It(TEXT("expects a slow stage's pictures as late as they are"), [this]() {
		// Seven pictures a second with four on their way, as the engine keeps them on Linux.
		TestEqual(TEXT("Seconds"), FPictureDelay::Expect(10.0, 0.143, 4, 10.0), 4.5 * 0.143, 1e-9);
	});

	It(TEXT("believes no more pictures on their way than the engine keeps"), [this]() {
		// As with a window that is not drawn for a while, whose pictures are settled and never done.
		TestEqual(TEXT("Seconds"), FPictureDelay::Expect(10.0, 0.1, 500, 10.0), 0.45, 1e-9);
	});

	It(TEXT("expects nothing before the pace is known"), [this]() {
		TestEqual(TEXT("Seconds"), FPictureDelay::Measure()->Seconds(), 0.0);
	});
}

#endif
