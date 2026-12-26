#include "Misc/AutomationTest.h"

#include "HAL/Event.h"

#include "Stage/FlashForecaster.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the forecast of the flashes tells while looks ahead run, overtake each other and end.
 */
BEGIN_DEFINE_SPEC(FFlashForecasterSpec, "Perihelion.FlashForecaster", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FFlashForecasterSpec)

void FFlashForecasterSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("says that nothing is held back before the first look, and what an answer told it says"), [this]() {
		FFlashForecaster Forecaster;

		TestTrue(TEXT("Before the first"), Forecaster.Forecast() == EPerihelionFlashForecast::NoneHeldBack);
		Forecaster.Tell(true);
		TestTrue(TEXT("Told"), Forecaster.Forecast() == EPerihelionFlashForecast::SomeHeldBack);
	});

	It(TEXT("is looking while a look runs, and tells what it found once it has ended"), [this]() {
		const FEventRef MayEnd;
		FFlashForecaster Forecaster;
		Forecaster.Run([&MayEnd](const std::atomic<bool>&) {
			MayEnd->Wait();

			return true;
		});

		TestTrue(TEXT("While it runs"), Forecaster.Forecast() == EPerihelionFlashForecast::Looking);
		MayEnd->Trigger();
		Forecaster.Wait();
		TestTrue(TEXT("Once it has ended"), Forecaster.Forecast() == EPerihelionFlashForecast::SomeHeldBack);
	});

	It(TEXT("never tells what an overtaken look found"), [this]() {
		const FEventRef HasBegun;
		const FEventRef MayFirstEnd;
		const FEventRef HasFirstEnded;
		const FEventRef MaySecondEnd;
		FFlashForecaster Forecaster;
		bool bWasToldInTime = false;
		Forecaster.Run([&HasBegun, &MayFirstEnd, &bWasToldInTime](const std::atomic<bool>& bIsOvertaken) {
			HasBegun->Trigger();
			MayFirstEnd->Wait();
			bWasToldInTime = bIsOvertaken;

			return true;
		});
		HasBegun->Wait();
		Forecaster.Run([&HasFirstEnded, &MaySecondEnd](const std::atomic<bool>&) {
			HasFirstEnded->Trigger();
			MaySecondEnd->Wait();

			return false;
		});
		MayFirstEnd->Trigger();
		// The second begins once the first has ended.
		HasFirstEnded->Wait();

		TestTrue(TEXT("The first knew"), bWasToldInTime);
		TestTrue(TEXT("Still looking"), Forecaster.Forecast() == EPerihelionFlashForecast::Looking);
		MaySecondEnd->Trigger();
		Forecaster.Wait();
		TestTrue(TEXT("The second's"), Forecaster.Forecast() == EPerihelionFlashForecast::NoneHeldBack);
	});

	It(TEXT("keeps an answer it was told over a look that still runs"), [this]() {
		const FEventRef MayEnd;
		FFlashForecaster Forecaster;
		Forecaster.Run([&MayEnd](const std::atomic<bool>&) {
			MayEnd->Wait();

			return true;
		});
		Forecaster.Tell(false);
		MayEnd->Trigger();
		Forecaster.Wait();

		TestTrue(TEXT("The answer"), Forecaster.Forecast() == EPerihelionFlashForecast::NoneHeldBack);
	});

	It(TEXT("lets no look outlive it"), [this]() {
		bool bHasEnded = false;
		{
			const FEventRef HasBegun;
			FFlashForecaster Forecaster;
			Forecaster.Run([&HasBegun, &bHasEnded](const std::atomic<bool>& bIsOvertaken) {
				HasBegun->Trigger();

				while (!bIsOvertaken)
				{
					FPlatformProcess::YieldThread();
				}

				bHasEnded = true;

				return true;
			});
			HasBegun->Wait();
		}

		TestTrue(TEXT("Ended"), bHasEnded);
	});
}

#endif
