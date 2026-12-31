#include "Misc/AutomationTest.h"

#include "FixturePersonality.h"
#include "PropsLayout.h"
#include "RigLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The room the effect devices leave the moving heads around them.
 */
BEGIN_DEFINE_SPEC(FEffectClearanceSpec, "Perihelion.EffectClearance", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * How high over the deck a device's fog, fire or granules reach, metres: the CO2 jets' 8 m, the highest.
 */
static constexpr double ReachUp = 8.0;

/**
 * A hand's width, metres: the room left past what a head sweeps.
 */
static constexpr double HandsWidth = 0.1;

/**
 * Checks that no head a device's reach comes level with sweeps within a hand's width of the line straight up from it.
 */
void TestRoom(const TCHAR* const Device, const FVector& Foot)
{
	const double Least = Perihelion::Personalities::Profile.PanSweepRadius() + HandsWidth;

	for (const Perihelion::FRigFixture& Fixture : Perihelion::RigLayout::Fixtures())
	{
		const FVector Away = Fixture.PlanPosition - Foot;
		const bool bIsLevel = Away.Y > 0.0 && Away.Y < ReachUp;
		const double Room = FVector2D(Away.X, Away.Z).Size();

		if (Fixture.Carrier.Kind == Perihelion::ECarrierKind::Fixed && bIsLevel && Room < Least)
		{
			AddError(FString::Printf(TEXT("%s at x %.2f stands %.0f cm from the head at x %.2f, which needs %.0f"), Device, Foot.X, Room * 100.0, Fixture.PlanPosition.X, Least * 100.0));
		}
	}
}

END_DEFINE_SPEC(FEffectClearanceSpec)

void FEffectClearanceSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("lets every head turn all the way round without reaching into a jet, a flame or a fountain"), [this]() {
		for (const FVector& Nozzle : PropsLayout::Co2Nozzles())
		{
			TestRoom(TEXT("The CO2 jet"), Nozzle);
		}

		for (const FVector& Unit : PropsLayout::PyroJets())
		{
			TestRoom(TEXT("The flame unit and its fountain"), Unit);
		}
	});
}

#endif
