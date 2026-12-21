#include "Misc/AutomationTest.h"

#include "EffectDevices.h"
#include "Image/ImageExposure.h"
#include "Views.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The exposure each View's camera holds, against where a camera at an arena show works.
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

	It(TEXT("meters each View as a light meter would, from the camera's aperture, shutter and sensitivity: log2(N²/t) - log2(ISO/100)"), [this]() {
		for (int32 Index = 0; Index < ViewCount; ++Index)
		{
			const EPerihelionView View = static_cast<EPerihelionView>(Index);
			const double Expected = FMath::Log2(ViewCamera::Aperture * ViewCamera::Aperture * 120.0) - FMath::Log2(ImageExposure::Iso(View) / 100.0);
			TestEqual(FString::Printf(TEXT("View %d"), Index), ImageExposure::Ev100(View), Expected, 1e-9);
		}
	});

	It(TEXT("holds every View that faces the stage where a concert's broadcast camera works, ISO 800 to 3,200 at f/2.8 and 1/120 s: EV100 4.9 to 6.9"), [this]() {
		for (const EPerihelionView View : {EPerihelionView::Floor, EPerihelionView::InCrowd, EPerihelionView::Crane, EPerihelionView::Stage, EPerihelionView::FrontRow})
		{
			const double Ev100 = ImageExposure::Ev100(View);
			TestTrue(FString::Printf(TEXT("View %d at EV100 %.2f"), static_cast<int32>(View), Ev100), Ev100 >= 4.9 && Ev100 <= 6.9);
		}
	});

	It(TEXT("keeps every View within an arena camera's range, EV100 4.5 to 9"), [this]() {
		for (int32 Index = 0; Index < ViewCount; ++Index)
		{
			const double Ev100 = ImageExposure::Ev100(static_cast<EPerihelionView>(Index));
			TestTrue(FString::Printf(TEXT("View %d at EV100 %.2f"), Index, Ev100), Ev100 >= 4.5 && Ev100 <= 9.0);
		}
	});

	It(TEXT("sets the engine's bias to the exposure value's stops below EV100 0"), [this]() {
		TestEqual(TEXT("EV100 7"), ImageExposure::Bias(7.0), -7.0f);
	});
}

#endif
