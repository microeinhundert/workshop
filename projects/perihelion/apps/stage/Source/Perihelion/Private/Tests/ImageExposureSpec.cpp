#include "Misc/AutomationTest.h"

#include "Image/ImageExposure.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The exposure every View's camera holds, against where a camera at an arena show works.
 */
BEGIN_DEFINE_SPEC(FImageExposureSpec, "Perihelion.Image.Exposure", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FImageExposureSpec)

void FImageExposureSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("stands where a concert camera works, ISO 1,600 to 3,200 at f/2.8 and 1/200 s: EV100 5.6 to 6.6"), [this]() {
		TestTrue(FString::Printf(TEXT("EV100 %.1f"), ImageExposure::Ev100), ImageExposure::Ev100 >= 5.6 && ImageExposure::Ev100 <= 6.6);
	});

	It(TEXT("sets the engine's bias to the exposure value's stops below EV100 0"), [this]() {
		TestEqual(TEXT("EV100 7"), ImageExposure::Bias(7.0), -7.0f);
	});
}

#endif
