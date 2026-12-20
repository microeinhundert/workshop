#include "Misc/AutomationTest.h"

#include "OriginalRandom.h"

#if WITH_DEV_AUTOMATION_TESTS

// The values come from the original's own `rand` (line 15) run in Node: `node golden.mjs` in the scratch folder of package A, its `randoms` (projects/perihelion/docs/port-plan.md, section 0).
BEGIN_DEFINE_SPEC(FOriginalRandomSpec, "Perihelion.OriginalRandom", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FOriginalRandomSpec)

void FOriginalRandomSpec::Define()
{
	Describe(TEXT("Next"), [this]() {
		It(TEXT("returns the original's first value, 141027537 / 2147483647"), [this]() {
			Perihelion::FOriginalRandom Random;

			TestEqual(TEXT("First value"), Random.Next(), 141027537.0 / 2147483647.0);
		});

		It(TEXT("returns the original's thousandth value"), [this]() {
			Perihelion::FOriginalRandom Random;

			for (int32 Call = 1; Call < 1000; ++Call)
			{
				Random.Next();
			}

			TestEqual(TEXT("Thousandth value"), Random.Next(), 1997929050.0 / 2147483647.0);
		});

		It(TEXT("counts its calls"), [this]() {
			Perihelion::FOriginalRandom Random;

			Random.Next();
			Random.Next();

			TestEqual(TEXT("Calls"), Random.Calls(), int64(2));
		});
	});

	Describe(TEXT("Skip"), [this]() {
		It(TEXT("lands where as many calls of Next land"), [this]() {
			Perihelion::FOriginalRandom Stepped;
			Perihelion::FOriginalRandom Jumped;

			for (int32 Call = 0; Call < 50408; ++Call)
			{
				Stepped.Next();
			}
			Jumped.Skip(50408);

			TestEqual(TEXT("Calls"), Jumped.Calls(), Stepped.Calls());
			TestEqual(TEXT("Next value"), Jumped.Next(), Stepped.Next());
		});

		It(TEXT("starts a consumer at its index of the schedule"), [this]() {
			Perihelion::FOriginalRandom Stepped;
			Perihelion::FOriginalRandom Started(Perihelion::RandomSchedule::Dust);

			for (int64 Call = 0; Call < Perihelion::RandomSchedule::Dust; ++Call)
			{
				Stepped.Next();
			}

			TestEqual(TEXT("Calls"), Started.Calls(), int64(330253));
			TestEqual(TEXT("First dust value"), Started.Next(), Stepped.Next());
		});
	});
}

#endif
