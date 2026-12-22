#include "Misc/AutomationTest.h"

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

	It(TEXT("holds every View that faces the stage where a concert camera works, ISO 1,600 to 3,200 at f/2.8 and 1/200 s: EV100 5.6 to 6.6"), [this]() {
		for (const EPerihelionView View : {EPerihelionView::Floor, EPerihelionView::InCrowd, EPerihelionView::Crane, EPerihelionView::Stage, EPerihelionView::FrontRow})
		{
			const double Ev100 = ImageExposure::Ev100(View);
			TestTrue(FString::Printf(TEXT("View %d at EV100 %.1f"), static_cast<int32>(View), Ev100), Ev100 >= 5.6 && Ev100 <= 6.6);
		}
	});

	It(TEXT("keeps every View within an arena camera's range, EV100 5 to 9"), [this]() {
		for (int32 Index = 0; Index < ViewCount; ++Index)
		{
			const double Ev100 = ImageExposure::Ev100(static_cast<EPerihelionView>(Index));
			TestTrue(FString::Printf(TEXT("View %d at EV100 %.1f"), Index, Ev100), Ev100 >= 5.0 && Ev100 <= 9.0);
		}
	});

	It(TEXT("sets the engine's bias to the exposure value's stops below EV100 0"), [this]() {
		TestEqual(TEXT("EV100 7"), ImageExposure::Bias(7.0), -7.0f);
	});
}

#endif
