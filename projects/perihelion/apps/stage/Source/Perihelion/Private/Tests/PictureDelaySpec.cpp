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

	It(TEXT("expects what the first picture took, and is hardly moved by a single slow one"), [this]() {
		TestEqual(TEXT("After the first, seconds"), FPictureDelay::Expect(0.0, 0.28, 0), 0.28, 1e-9);
		TestTrue(TEXT("After one that took 100 ms longer"), FPictureDelay::Expect(0.28, 0.38, 100) < 0.29);
	});

	It(TEXT("is over the slow picture a stage starts with after a second of the usual ones"), [this]() {
		double Expected = FPictureDelay::Expect(0.0, 2.0, 0);

		for (int32 Picture = 1; Picture <= 12; ++Picture)
		{
			Expected = FPictureDelay::Expect(Expected, 0.28, Picture);
		}

		TestEqual(TEXT("Seconds"), Expected, 0.28, 0.02);
	});

	It(TEXT("comes to what pictures take from then on within a hundred of them"), [this]() {
		double Expected = 0.28;

		for (int32 Picture = 0; Picture < 100; ++Picture)
		{
			Expected = FPictureDelay::Expect(Expected, 0.05, 100 + Picture);
		}

		TestEqual(TEXT("Seconds"), Expected, 0.05, 0.005);
	});

	It(TEXT("does not believe a picture that was held up for longer than any takes"), [this]() {
		TestEqual(TEXT("Seconds"), FPictureDelay::Expect(0.0, 20.0, 0), FPictureDelay::LongestSeconds, 1e-9);
	});

	It(TEXT("expects nothing before a picture is done"), [this]() {
		TestEqual(TEXT("Seconds"), FPictureDelay::Measure()->Seconds(), 0.0);
	});
}

#endif
