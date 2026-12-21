#include "Misc/AutomationTest.h"

#include "Stage/CaptureReadiness.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FCaptureReadinessSpec, "Perihelion.CaptureReadiness", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FCaptureReadinessSpec)

void FCaptureReadinessSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("A frozen stage waiting for the pipelines"), [this]() {
		It(TEXT("waits until the work is done, sleeping between looks"), [this]() {
			double Clock = 0.0;
			int32 Looks = 0;
			const CaptureReadiness::FWait Wait = CaptureReadiness::WaitWhile([&Looks]() {
				return ++Looks <= 50;
			}, 10.0, [&Clock]() {
				return Clock;
			}, [&Clock](const double Seconds) {
				Clock += Seconds;
			});

			TestTrue(TEXT("Ready"), Wait.bIsReady);
			TestEqual(TEXT("Seconds waited: fifty sleeps"), Wait.Seconds, 50 * CaptureReadiness::StepSeconds, 1e-9);
			TestEqual(TEXT("Looks: until the work was done"), Looks, 51);
		});

		It(TEXT("does not wait when nothing is busy"), [this]() {
			double Clock = 0.0;
			int32 Sleeps = 0;
			const CaptureReadiness::FWait Wait = CaptureReadiness::WaitWhile([]() {
				return false;
			}, 10.0, [&Clock]() {
				return Clock;
			}, [&Sleeps](double) {
				++Sleeps;
			});

			TestTrue(TEXT("Ready"), Wait.bIsReady);
			TestEqual(TEXT("Seconds waited"), Wait.Seconds, 0.0);
			TestEqual(TEXT("Sleeps"), Sleeps, 0);
		});

		It(TEXT("gives up at its limit and says the work is not done"), [this]() {
			double Clock = 100.0;
			const CaptureReadiness::FWait Wait = CaptureReadiness::WaitWhile([]() {
				return true;
			}, 2.0, [&Clock]() {
				return Clock;
			}, [&Clock](const double Seconds) {
				Clock += Seconds;
			});

			TestFalse(TEXT("Ready"), Wait.bIsReady);
			TestTrue(TEXT("It waited its limit, and not a step more"), Wait.Seconds >= 2.0 && Wait.Seconds < 2.0 + CaptureReadiness::StepSeconds + 1e-9);
		});
	});
}

#endif
