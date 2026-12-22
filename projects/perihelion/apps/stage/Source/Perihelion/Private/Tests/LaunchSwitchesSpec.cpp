#include "Misc/AutomationTest.h"

#include "Stage/LaunchSwitches.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What a run's command line fixes of the show before its first frame.
 */
BEGIN_DEFINE_SPEC(FLaunchSwitchesSpec, "Perihelion.LaunchSwitches", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FLaunchSwitchesSpec)

void FLaunchSwitchesSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("reads the moment, the view and the pause a capture passes"), [this]() {
		const FLaunchSwitches Switches = FLaunchSwitches::Parse(TEXT("Perihelion.uproject -game -PerihelionView=in-crowd -PerihelionTime=45.46 -PerihelionPaused -AgentMode"));

		TestEqual(TEXT("Seconds"), Switches.Seconds.Get(-1.0), 45.46);
		TestTrue(TEXT("View"), Switches.View == EPerihelionView::InCrowd);
		TestTrue(TEXT("Paused"), Switches.bIsPaused);
		TestEqual(TEXT("Unreadable"), Switches.Unreadable.Num(), 0);
	});

	It(TEXT("reads the view by its enumerator's name too"), [this]() {
		const FLaunchSwitches Switches = FLaunchSwitches::Parse(TEXT("-PerihelionView=FrontRow"));

		TestTrue(TEXT("View"), Switches.View == EPerihelionView::FrontRow);
	});

	It(TEXT("leaves the opening transport and view to a command line without the switches"), [this]() {
		const FLaunchSwitches Switches = FLaunchSwitches::Parse(TEXT("Perihelion.uproject -game"));

		TestFalse(TEXT("Seconds"), Switches.Seconds.IsSet());
		TestFalse(TEXT("View"), Switches.View.IsSet());
		TestFalse(TEXT("Paused"), Switches.bIsPaused);
	});

	It(TEXT("reports a moment or a view it cannot read instead of guessing"), [this]() {
		const FLaunchSwitches Switches = FLaunchSwitches::Parse(TEXT("-PerihelionTime=soon -PerihelionView=balcony"));

		TestFalse(TEXT("Seconds"), Switches.Seconds.IsSet());
		TestFalse(TEXT("View"), Switches.View.IsSet());
		TestEqual(TEXT("Unreadable"), Switches.Unreadable, TArray<FString>{TEXT("-PerihelionTime=soon"), TEXT("-PerihelionView=balcony")});
	});
}

#endif
