#include "Misc/AutomationTest.h"

#include "FixturePersonality.h"
#include "RigLights.h"
#include "StageHaze.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * Koschmieder's constant: the meteorological visibility is this over the extinction (a 2% contrast threshold).
	 */
	constexpr double Koschmieder = 3.912;

	/**
	 * The Henyey-Greenstein phase function at a scattering angle's cosine, per steradian.
	 */
	double Phase(const double G, const double Cosine)
	{
		return (1.0 - G * G) / (4.0 * UE_DOUBLE_PI * FMath::Pow(1.0 + G * G - 2.0 * G * Cosine, 1.5));
	}
}

/**
 * The hall's haze as a visitor would see it: how far one sees through it, and how bright a beam stands in it.
 */
BEGIN_DEFINE_SPEC(FStageHazeSpec, "Perihelion.StageHaze", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FStageHazeSpec)

void FStageHazeSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("fills the rig with a show's haze, not a fog: a visibility of 150 to 300 m under the roof"), [this]() {
		const double Visibility = Koschmieder / (StageHaze::HallExtinction + StageHaze::RigExtinction);
		TestTrue(FString::Printf(TEXT("Visibility in the rig, %.0f m"), Visibility), Visibility >= 150.0 && Visibility <= 300.0);
	});

	It(TEXT("keeps the floor's haze thinner than the rig's, so the wall stays readable from the back of the floor"), [this]() {
		TestTrue(TEXT("Floor under the rig"), StageHaze::HallExtinction < StageHaze::HallExtinction + StageHaze::RigExtinction);
		TestTrue(TEXT("A visibility of at least 400 m at the floor"), Koschmieder / StageHaze::HallExtinction >= 400.0);
		TestTrue(TEXT("Two thirds of the wall's light at the back of the floor, 45 m away"), FMath::Exp(-StageHaze::HallExtinction * 45.0) >= 2.0 / 3.0);
	});

	It(TEXT("takes from a beam only what the haze throws out of it: the reduced extinction of a forward-peaked haze along the beam's mean path"), [this]() {
		const double Along = StageHaze::HallExtinction + 0.5 * StageHaze::RigExtinction;
		TestEqual(TEXT("Beam extinction, per metre"), StageHaze::BeamExtinction, Along * (1.0 - StageHaze::ForwardScattering), 1e-12);
	});

	It(TEXT("shows a flagship head's narrow shaft side-on at 4 to 15 nits 15 m away in the rig's haze, about a tenth of a concert camera's white"), [this]() {
		constexpr double Distance = 15.0;
		const double HalfAngle = FMath::DegreesToRadians(Personalities::Profile.NarrowestZoom / 2.0);
		const double Illuminance = RigLights::FullCandelas(Personalities::Profile.NarrowestZoom) / FMath::Square(Distance);
		const double Width = 2.0 * Distance * FMath::Tan(HalfAngle);
		const double Nits = Illuminance * (StageHaze::HallExtinction + StageHaze::RigExtinction) * Phase(StageHaze::ForwardScattering, 0.0) * Width;

		TestTrue(FString::Printf(TEXT("Side-on shaft, %.1f nits"), Nits), Nits >= 4.0 && Nits <= 15.0);
	});
}

#endif
