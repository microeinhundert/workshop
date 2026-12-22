#include "Misc/AutomationTest.h"

#include "EffectDevices.h"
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

	It(TEXT("shoots like a 60p broadcast camera at a 180-degree shutter: open for 1/120 s"), [this]() {
		TestEqual(TEXT("Frame rate"), ViewCamera::FrameRate, 60.0);
		TestEqual(TEXT("Shutter, seconds"), ViewCamera::ShutterSeconds, 1.0 / 120.0, 1e-12);
	});

	It(TEXT("gives the lens, the motion blur and the effects' streaks the camera's own numbers"), [this]() {
		const FViewLens Lens;
		TestEqual(TEXT("The lens's aperture"), Lens.Aperture, ViewCamera::Aperture);
		TestEqual(TEXT("The lens's shutter angle"), Lens.ShutterAngle, ViewCamera::ShutterAngle);
		TestEqual(TEXT("The effects' shutter"), EffectDevices::ShutterSeconds, ViewCamera::ShutterSeconds);
	});

	It(TEXT("meters as a light meter would, where a concert's broadcast camera works, ISO 800 to 3,200 at f/2.8 and 1/120 s: EV100 4.9 to 6.9"), [this]() {
		// f/2.8 for 1/120 s at ISO 1,500: log2(940.8) - log2(15).
		TestEqual(TEXT("EV100"), ImageExposure::Ev100, 5.971, 0.001);
		TestTrue(TEXT("In that range"), ImageExposure::Ev100 >= 4.9 && ImageExposure::Ev100 <= 6.9);
	});

	It(TEXT("sets the engine's bias to the exposure value's stops below EV100 0"), [this]() {
		TestEqual(TEXT("EV100 7"), ImageExposure::Bias(7.0), -7.0f);
	});
}

#endif
