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
	 * How much of a hazer's fresh haze stands at a point, as the layout has it: 1 where its fan has spread it.
	 */
	double FreshAt(const FVector& Point, const int32 Hazer)
	{
		using namespace Perihelion::StageAirLayout;

		const FVector From = Point - FVector(HazerOutlets[Hazer][0], HazerOutlets[Hazer][1], HazerOutlets[Hazer][2]);
		const double Along = From | FVector(0.0, HazerRise, 1.0).GetSafeNormal();
		const double Drifted = FMath::Max(Along, 0.0);
		const double Width = HazerWidth + HazerSpread * Drifted;
		return HazerWidth / Width * FMath::Exp(-(From.SizeSquared() - Along * Along) / (Width * Width) - Drifted / HazerReach) * FMath::SmoothStep(-6.0, 2.0, Along);
	}

	/**
	 * The haze's extinction at a point without its folds, per metre: the fill, the rig's layer and what every hazer
	 * adds.
	 */
	double HazeAt(const FVector& Point)
	{
		using namespace Perihelion;

		double Fresh = 0.0;

		for (int32 Hazer = 0; Hazer < StageAirLayout::Hazers; ++Hazer)
		{
			Fresh += FreshAt(Point, Hazer);
		}

		return StageHaze::HallExtinction + StageHaze::RigExtinction * FMath::SmoothStep(2.0, 16.0, Point.Y) + StageHaze::FreshExtinction * Fresh;
	}

	/**
	 * How much haze stands on the way from one point to another, as -ln of the light it lets through.
	 */
	double HazeAlong(const FVector& From, const FVector& To)
	{
		constexpr int32 Steps = 100;
		double Sum = 0.0;

		for (int32 Step = 0; Step < Steps; ++Step)
		{
			Sum += HazeAt(FMath::Lerp(From, To, (Step + 0.5) / Steps));
		}

		return Sum * FVector::Dist(From, To) / Steps;
	}

	/**
	 * The haze's mean extinction over the hall, per metre, read in places 3 m apart.
	 */
	double HazeAcrossHall()
	{
		using namespace Perihelion;

		constexpr double Step = 3.0;
		const FVector First = StageHaze::BoxCentre - StageHaze::BoxSize / 2.0 + FVector(Step / 2.0);
		const FIntVector Reads(FMath::RoundToInt32(StageHaze::BoxSize.X / Step), FMath::RoundToInt32(StageHaze::BoxSize.Y / Step), FMath::RoundToInt32(StageHaze::BoxSize.Z / Step));
		double Sum = 0.0;

		for (int32 X = 0; X < Reads.X; ++X)
		{
			for (int32 Y = 0; Y < Reads.Y; ++Y)
			{
				for (int32 Z = 0; Z < Reads.Z; ++Z)
				{
					Sum += HazeAt(First + Step * FVector(X, Y, Z));
				}
			}
		}

		return Sum / (Reads.X * Reads.Y * Reads.Z);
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

	It(TEXT("fills the rig with a show's haze, not a fog: a visibility of 300 to 500 m under the roof"), [this]() {
		const double Visibility = Koschmieder / (StageHaze::HallExtinction + StageHaze::RigExtinction);
		TestTrue(FString::Printf(TEXT("Visibility in the rig, %.0f m"), Visibility), Visibility >= 300.0 && Visibility <= 500.0);
	});

	It(TEXT("holds no more than its four hazers keep up against the ventilation of a full hall"), [this]() {
		// 13,126 people and the 30 m³ of outdoor air an hour a design moves for each; a hazer gives 60 to 600 ml of its
		// fluid an hour.
		constexpr double AirPerHour = 13126.0 * 30.0;
		const double GramsPerHour = HazeAcrossHall() / StageHaze::SquareMetresPerGram * AirPerHour / StageAirLayout::Hazers;
		TestTrue(FString::Printf(TEXT("%.0f g an hour from each hazer, 100 to 300"), GramsPerHour), GramsPerHour >= 100.0 && GramsPerHour <= 300.0);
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

	It(TEXT("shows a flagship head's narrow shaft side-on at 2 to 8 nits 15 m away in the rig's haze, three to five stops under the Floor View's white"), [this]() {
		constexpr double Distance = 15.0;
		const double HalfAngle = FMath::DegreesToRadians(Personalities::Profile.NarrowestZoom / 2.0);
		const double Illuminance = RigLights::FullCandelas(Personalities::Profile.NarrowestZoom) / FMath::Square(Distance);
		const double Width = 2.0 * Distance * FMath::Tan(HalfAngle);
		const double Nits = Illuminance * (StageHaze::HallExtinction + StageHaze::RigExtinction) * HazePhase(0.0) * Width;

		TestTrue(FString::Printf(TEXT("Side-on shaft, %.1f nits"), Nits), Nits >= 2.0 && Nits <= 8.0);
	});

	It(TEXT("hides no lens behind its own beam: the glass of a lit head outshines the root of its shaft, 35 degrees off the beam"), [this]() {
		FFixtureState State;
		State.Dimmer = 1.0;
		State.Shutter = 1.0;
		State.Zoom = 8.0;
		const FixtureOptics::FHeadImage Image = FixtureOptics::ImageFor(State, Personalities::Profile);
		const RigLights::FHeadLight Light = RigLights::LightFor(State, Image, 20.0);
		const RigLights::FLensGlow Glow = RigLights::GlowFor(State, Image, Light);

		// The middle of the apron: its light lands on the lens's own width and leaves it as a column.
		const FVector Lens(0.0, 2.3, 5.0);
		const double Off = FMath::DegreesToRadians(35.0);
		const double Radius = Personalities::Profile.LensRadius();
		const double Lux = Light.Candelas * FMath::Square(FMath::Tan(FMath::DegreesToRadians(Light.OuterConeDegrees)) / Radius);
		const double Shaft = Lux * HazeAt(Lens) * HazePhase(FMath::Cos(Off)) * 2.0 * Radius / FMath::Sin(Off);

		// Polished glass throws what it scatters mostly forward (Harvey and Shack); the front glass alone sends three
		// fifths of the light, and what lies behind it more.
		const double Glass = 0.6 * Glow.Scattered.GetLuminance() * 3.67 * FMath::Pow(1.0 + 100.0 * FMath::Square(FMath::Sin(Off) - Glow.FieldSine), -0.75);

		TestTrue(FString::Printf(TEXT("The glass at %.0f nits, the shaft before it at %.0f"), Glass, Shaft), Glass > Shaft);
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

	It(TEXT("comes through the stage's own deck and stands thickest over its lip, where the apron's beams rise"), [this]() {
		for (int32 Hazer = 0; Hazer < StageAirLayout::Hazers; ++Hazer)
		{
			const float (&Outlet)[3] = StageAirLayout::HazerOutlets[Hazer];
			const bool bIsOnDeck = FMath::Abs(Outlet[0]) < VenueLayout::PlatformWidth / 2.0 && FMath::Abs(Outlet[2] - VenueLayout::PlatformCentreZ) < VenueLayout::PlatformDepth / 2.0;
			TestTrue(FString::Printf(TEXT("Hazer %d at x %.1f, z %.1f stands on the deck"), Hazer, Outlet[0], Outlet[2]), bIsOnDeck);
		}

		const double Lip = HazeAlong(FVector(-24.0, 4.0, 4.6), FVector(24.0, 4.0, 4.6)) / 48.0;
		const double Audience = HazeAlong(FVector(-24.0, 4.0, 34.0), FVector(24.0, 4.0, 34.0)) / 48.0;
		TestTrue(FString::Printf(TEXT("%.4f a metre over the lip, %.4f over the audience, 2.5 times and more"), Lip, Audience), Lip >= 2.5 * Audience);
	});

	It(TEXT("leaves the LED wall's middle half its light on the way to the Floor's camera"), [this]() {
		const double Passes = FMath::Exp(-HazeAlong(FVector(0.0, 10.0, -16.9), FVector(0.0, 2.58, 34.0)));
		TestTrue(FString::Printf(TEXT("%.2f of it"), Passes), Passes >= 0.5);
	});
}

#endif
