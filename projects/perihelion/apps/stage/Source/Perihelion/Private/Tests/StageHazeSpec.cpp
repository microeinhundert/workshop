#include "Misc/AutomationTest.h"

#include "FixturePersonality.h"
#include "RigLights.h"
#include "Score.h"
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

	/**
	 * The haze's phase function as the layout has it: its lobe forward and its faint one back.
	 */
	double HazePhase(const double Cosine)
	{
		using namespace Perihelion::StageAirLayout;

		return FMath::Lerp(Phase(HazeForward, Cosine), Phase(HazeBackward, Cosine), static_cast<double>(HazeBackwardShare));
	}

	/**
	 * An axis of a layer of the air, on the stage plan.
	 */
	FVector AxisOf(const int32 Layer, const int32 Axis)
	{
		const float (&Written)[3] = Perihelion::StageAirLayout::AirAxes[Layer][Axis];
		return FVector(Written[0], Written[1], Written[2]);
	}

	/**
	 * How fast a layer of the air drifts, on the stage plan, metres a second.
	 */
	FVector DriftOf(const int32 Layer)
	{
		using namespace Perihelion::StageAirLayout;

		const int32(&Blocks)[3] = AirDrifts[Layer];
		return (Blocks[0] * AxisOf(Layer, 0) + Blocks[1] * AxisOf(Layer, 1) + Blocks[2] * AxisOf(Layer, 2)) * AirSizes[Layer] / AirLoopSeconds;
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

	It(TEXT("throws light as droplets of oil or glycol do: mostly forward, little to the side, a little more straight back"), [this]() {
		// Mie's scattering by such droplets about 0.6 µm across, per steradian, by the angle from the light's way.
		constexpr TPair<double, double> Droplets[] = {{20.0, 0.601}, {30.0, 0.271}, {45.0, 0.0999}, {60.0, 0.045}, {90.0, 0.0144}, {120.0, 0.0094}, {150.0, 0.0194}, {180.0, 0.0297}};

		for (const auto& [Angle, Thrown] : Droplets)
		{
			const double Ours = HazePhase(FMath::Cos(FMath::DegreesToRadians(Angle)));
			TestTrue(FString::Printf(TEXT("%.4f at %.0f degrees, a droplet's %.4f within a quarter"), Ours, Angle, Thrown), FMath::Abs(Ours / Thrown - 1.0) <= 0.25);
		}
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

	It(TEXT("shows a flagship head's narrow shaft side-on at 4 to 15 nits 15 m away in the rig's haze, two to four stops under the Floor View's white"), [this]() {
		constexpr double Distance = 15.0;
		const double HalfAngle = FMath::DegreesToRadians(Personalities::Profile.NarrowestZoom / 2.0);
		const double Illuminance = RigLights::FullCandelas(Personalities::Profile.NarrowestZoom) / FMath::Square(Distance);
		const double Width = 2.0 * Distance * FMath::Tan(HalfAngle);
		const double Nits = Illuminance * (StageHaze::HallExtinction + StageHaze::RigExtinction) * HazePhase(0.0) * Width;

		TestTrue(FString::Printf(TEXT("Side-on shaft, %.1f nits"), Nits), Nits >= 4.0 && Nits <= 15.0);
	});

	It(TEXT("comes back to where it was as the show starts over, so no wisp jumps"), [this]() {
		// Every layer drifts whole blocks and its swirls make whole turns in the time the layout names.
		TestEqual(TEXT("The air's loop, seconds"), static_cast<double>(StageAirLayout::AirLoopSeconds), Score::LoopSeconds);
	});

	It(TEXT("drifts as slowly as the air of a full hall moves, off the stage toward the audience and up, each size of fold at a pace of its own"), [this]() {
		TArray<FVector> Drifts;

		for (int32 Layer = 0; Layer < StageAirLayout::AirLayers; ++Layer)
		{
			const FVector Drift = DriftOf(Layer);
			TestTrue(FString::Printf(TEXT("Layer %d drifts %.2f m/s, 0.1 to 0.35"), Layer, Drift.Size()), Drift.Size() >= 0.1 && Drift.Size() <= 0.35);
			TestTrue(FString::Printf(TEXT("Layer %d drifts toward the audience and up"), Layer), Drift.Z > 0.1 && Drift.Y > 0.0);

			for (const FVector& Other : Drifts)
			{
				TestTrue(FString::Printf(TEXT("Layer %d slides %.2f m/s through a wider one"), Layer, FVector::Dist(Drift, Other)), FVector::Dist(Drift, Other) >= 0.05);
			}

			Drifts.Add(Drift);
		}
	});

	It(TEXT("folds at every size from a cloud over the stage to a thread before a lens, its layers turned apart and as large as they are"), [this]() {
		for (int32 Layer = 0; Layer < StageAirLayout::AirLayers; ++Layer)
		{
			const FVector Across = AxisOf(Layer, 0);
			const FVector Up = AxisOf(Layer, 1);
			const FVector Along = AxisOf(Layer, 2);

			TestTrue(FString::Printf(TEXT("Layer %d's axes are square and of unit length"), Layer), FVector::Dist(Across ^ Up, Along) < 2e-3 && FMath::IsNearlyEqual(Across.Size(), 1.0, 1e-3) && FMath::IsNearlyEqual(Up.Size(), 1.0, 1e-3));

			if (Layer > 0)
			{
				// A layer's folds reach from about a third of its block down to a fortieth.
				const double Ratio = StageAirLayout::AirSizes[Layer - 1] / StageAirLayout::AirSizes[Layer];
				TestTrue(FString::Printf(TEXT("Layer %d takes over from the wider one, %.1f times as large"), Layer, Ratio), Ratio >= 3.0 && Ratio <= 8.0);
				TestTrue(FString::Printf(TEXT("Layer %d lies otherwise than the wider one"), Layer), (Along | AxisOf(Layer - 1, 2)) < 0.9);
			}
		}
	});

}

#endif
