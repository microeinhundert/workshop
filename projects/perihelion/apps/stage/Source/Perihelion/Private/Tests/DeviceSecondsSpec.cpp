#include "Misc/AutomationTest.h"

#include <type_traits>

#include "DeviceSeconds.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * A reading of the devices' clock, which a moment of the show cannot be taken for: the build stops where one is.
 */
BEGIN_DEFINE_SPEC(FDeviceSecondsSpec, "Perihelion.DeviceSeconds", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FDeviceSecondsSpec)

static_assert(!std::is_convertible_v<double, Perihelion::FDeviceSeconds>, "A moment of the show is no reading of the devices' clock.");
static_assert(!std::is_convertible_v<Perihelion::FDeviceSeconds, double>, "A reading of the devices' clock is no moment of the show.");
static_assert(!std::is_assignable_v<Perihelion::FDeviceSeconds&, double>, "A reading is not set to a moment of the show.");

void FDeviceSecondsSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("moves by spans and tells the span between two readings"), [this]() {
		FDeviceSeconds Clock(12.5);
		Clock += 0.5;

		TestEqual(TEXT("The span since the start"), Clock - FDeviceSeconds(12.5), 0.5);
		TestTrue(TEXT("A span later"), Clock + 2.0 == FDeviceSeconds(15.0));
		TestTrue(TEXT("A span earlier"), Clock - 3.0 == FDeviceSeconds(10.0));
	});
}

#endif
