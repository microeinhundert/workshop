#include "Misc/AutomationTest.h"

#include "Image/ImageExposure.h"
#include "Views.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FImageExposureSpec, "Perihelion.Image.Exposure", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FImageExposureSpec)

void FImageExposureSpec::Define()
{
	using namespace Perihelion;

	/** A full white on the LED wall, nits (`ShowParameters::WallLevelIndoors` of the panel's 5,000). */
	constexpr double WallWhite = 600.0;

	/** The luminance at the tone curve's white for an exposure value, nits. */
	const auto White = [](const double Ev100) {
		return 1.2 * FMath::Pow(2.0, Ev100);
	};

	It(TEXT("keeps the wall's full white within two stops above white for every View facing the stage, so the wall reads without clipping across its face"), [this, White]() {
		for (const EPerihelionView View : {EPerihelionView::Floor, EPerihelionView::InCrowd, EPerihelionView::Crane, EPerihelionView::Stage, EPerihelionView::FrontRow})
		{
			const double Stops = FMath::Log2(WallWhite / White(ImageExposure::Ev100(View)));
			TestTrue(FString::Printf(TEXT("View %d: the wall %.2f stops over white"), static_cast<int32>(View), Stops), Stops >= 0.0 && Stops <= 2.0);
		}
	});

	It(TEXT("holds the Views that look out from the stage through the wall-lit haze a stop and a half darker than the floor"), [this]() {
		const double Floor = ImageExposure::Ev100(EPerihelionView::Floor);
		TestTrue(TEXT("Booth"), ImageExposure::Ev100(EPerihelionView::Booth) >= Floor + 1.5);
		TestTrue(TEXT("Hall"), ImageExposure::Ev100(EPerihelionView::Hall) >= Floor + 1.5);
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
