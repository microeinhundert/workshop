#include "Misc/AutomationTest.h"

#include "Reporting/LogSieve.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * Which lines of the log are reported.
 */
BEGIN_DEFINE_SPEC(FLogSieveSpec, "Perihelion.LogSieve", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FLogSieveSpec)

void FLogSieveSpec::Define()
{
	using Perihelion::FLogSieve;

	It(TEXT("takes a few lines of a category that logs on every frame, and then one a minute"), [this]() {
		constexpr int32 FramesPerSecond = 60;
		constexpr int32 Minutes = 5;
		FLogSieve Sieve;
		int32 Taken = 0;

		for (int32 Frame = 0; Frame <= Minutes * 60 * FramesPerSecond; ++Frame)
		{
			Taken += Sieve.Takes(TEXT("LogPerihelionStage"), static_cast<double>(Frame) / FramesPerSecond) ? 1 : 0;
		}

		TestTrue(FString::Printf(TEXT("%d lines of five minutes"), Taken), Taken >= 14 && Taken <= 15);
	});

	It(TEXT("takes the lines of one category however many another one logs"), [this]() {
		FLogSieve Sieve;

		for (int32 Line = 0; Line < 100; ++Line)
		{
			Sieve.Takes(TEXT("LogNiagara"), 0.0);
		}

		TestFalse(TEXT("The one that is used up"), Sieve.Takes(TEXT("LogNiagara"), 0.0));
		TestTrue(TEXT("The other"), Sieve.Takes(TEXT("LogPerihelionStage"), 0.0));
	});

	It(TEXT("saves up no more than a few lines over a long quiet time"), [this]() {
		FLogSieve Sieve;
		Sieve.Takes(TEXT("LogPerihelionStage"), 0.0);
		int32 Taken = 0;

		for (int32 Line = 0; Line < 100; ++Line)
		{
			Taken += Sieve.Takes(TEXT("LogPerihelionStage"), 86400.0) ? 1 : 0;
		}

		TestEqual(TEXT("Lines at once after a day"), Taken, 10);
	});

	It(TEXT("takes none of what the engine logs on every start"), [this]() {
		TestFalse(TEXT("A line of the engine's noise"), FLogSieve().Takes(TEXT("LogConsoleManager"), 0.0));
		TestFalse(TEXT("The stage's own is none"), FLogSieve::IsNoise(TEXT("LogPerihelionStage")));
	});
}

#endif
