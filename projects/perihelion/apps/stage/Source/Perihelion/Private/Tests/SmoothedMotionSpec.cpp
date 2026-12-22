#include "Misc/AutomationTest.h"

#include "FixturePersonality.h"
#include "SmoothedMotion.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The eased move of one of a head's parts, read between the desk's steps as a frame draws it.
 */
BEGIN_DEFINE_SPEC(FSmoothedMotionSpec, "Perihelion.SmoothedMotion", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * How many parts of a step the motion is read at: 220 times a second, finer than any frame rate draws it.
 */
static constexpr int32 PartsPerStep = 5;

/**
 * Runs a motion through a target a step, reading it at every part of every step; `Read` takes the motion there.
 */
static void Follow(Perihelion::Mechanics::FSmoothedMotion& Motion, const Perihelion::Mechanics::FLimits& Limits, const int32 Steps, const TFunctionRef<double(int32 Step)>& Target, const TFunctionRef<void(const Perihelion::Mechanics::FMotion& Now)>& Read)
{
	using Perihelion::Mechanics::FSmoothedMotion;

	for (int32 Step = 0; Step < Steps; ++Step)
	{
		for (int32 Part = 0; Part < PartsPerStep; ++Part)
		{
			Read(Motion.After(Target(Step), Limits, FSmoothedMotion::StepSeconds * Part / PartsPerStep));
		}

		Motion.Step(Target(Step), Limits);
	}
}

END_DEFINE_SPEC(FSmoothedMotionSpec)

void FSmoothedMotionSpec::Define()
{
	using namespace Perihelion::Mechanics;

	// A flagship profile's pan: 185 degrees a second at most, 124 degrees a second squared.
	constexpr FLimits Pan{.Speed = 185.0, .Acceleration = 124.0};

	It(TEXT("eases every change of its acceleration in over the window, within its top speed and acceleration"), [this, Pan]() {
		FSmoothedMotion Motion(-100.0);
		constexpr double Part = FSmoothedMotion::StepSeconds / PartsPerStep;
		TArray<double> Speeds;
		// Out, back while it still moves, and a short hop: the acceleration goes from full to full the other way.
		constexpr double Targets[] = {200.0, -150.0, -150.0, -150.0, -145.0, -145.0};
		Follow(Motion, Pan, 360, [&Targets](const int32 Step) {
			return Targets[Step / 60];
		}, [&Speeds](const FMotion& Now) {
			Speeds.Add(Now.Velocity);
		});

		double Fastest = 0.0;
		double Hardest = 0.0;
		double Sharpest = 0.0;

		for (int32 Index = 2; Index < Speeds.Num(); ++Index)
		{
			const double Before = (Speeds[Index - 1] - Speeds[Index - 2]) / Part;
			const double Now = (Speeds[Index] - Speeds[Index - 1]) / Part;
			Fastest = FMath::Max(Fastest, FMath::Abs(Speeds[Index]));
			Hardest = FMath::Max(Hardest, FMath::Abs(Now));
			Sharpest = FMath::Max(Sharpest, FMath::Abs(Now - Before) / Part);
		}

		TestTrue(FString::Printf(TEXT("Fastest %.3f degrees a second"), Fastest), Fastest <= 185.0 + 1e-6 && Fastest > 100.0);
		TestTrue(FString::Printf(TEXT("Hardest %.3f degrees a second squared"), Hardest), Hardest <= 124.0 + 1e-6 && Hardest > 120.0);
		// From full acceleration to full braking over the window of 91 ms: 2 x 124 / 0.0909 = 2,728 degrees a second
		// cubed.
		TestTrue(FString::Printf(TEXT("Sharpest %.1f degrees a second cubed"), Sharpest), Sharpest <= 2728.0 + 1.0);
	});

	It(TEXT("draws a slow sweep at an even speed, though its target steps with the desk's frames"), [this, Pan]() {
		FSmoothedMotion Motion;
		constexpr double Sweep = 10.0;
		double Slowest = TNumericLimits<double>::Max();
		double Fastest = 0.0;
		int32 Reads = 0;
		Follow(Motion, Pan, 132, [](const int32 Step) {
			return Sweep * Step * FSmoothedMotion::StepSeconds;
		}, [&Slowest, &Fastest, &Reads](const FMotion& Now) {
			// Past the first second, when it has caught up with the sweep.
			if (++Reads > 44 * PartsPerStep)
			{
				Slowest = FMath::Min(Slowest, Now.Velocity);
				Fastest = FMath::Max(Fastest, Now.Velocity);
			}
		});

		TestTrue(FString::Printf(TEXT("A sweep of 10 degrees a second is drawn at %.3f to %.3f"), Slowest, Fastest), Slowest > 9.9 && Fastest < 10.1);
	});

	It(TEXT("never passes a standing target, from rest or at full speed, and comes to rest exactly on it"), [this, Pan]() {
		FSmoothedMotion Motion;
		double Furthest = 0.0;

		/**
		 * Keeps the furthest the motion has reached.
		 */
		const auto Watch = [&Furthest](const FMotion& Now) {
			Furthest = FMath::Max(Furthest, Now.Position);
		};
		Follow(Motion, Pan, 220, [](int32) {
			return 180.0;
		}, Watch);
		TestTrue(FString::Printf(TEXT("From rest it reaches %.9f of 180 degrees"), Furthest), Furthest <= 180.0 + 1e-9);
		TestEqual(TEXT("It stands on 180"), Motion.After(180.0, Pan, 0.0).Position, 180.0);
		TestTrue(TEXT("It rests there"), Motion.IsRestingOn(180.0));

		// Two seconds into a long move it is at full speed; the target then stands 150 degrees on, enough to brake.
		FSmoothedMotion Fast;
		Follow(Fast, Pan, 88, [](int32) {
			return 5000.0;
		}, Watch);
		const double Stop = Fast.After(5000.0, Pan, 0.0).Position + 160.0;
		Furthest = 0.0;
		Follow(Fast, Pan, 220, [Stop](int32) {
			return Stop;
		}, Watch);
		TestTrue(FString::Printf(TEXT("At full speed it reaches %.9f of %.9f degrees"), Furthest, Stop), Furthest <= Stop + 1e-9);
		TestEqual(TEXT("It stands on its stop"), Fast.After(Stop, Pan, 0.0).Position, Stop);
	});

	It(TEXT("moves the rig's head in the times its class was measured at on the bench"), [this]() {
		/**
		 * A move of the rig's head beside the time a reviewer measured it at.
		 */
		struct FTimed
		{
			/**
			 * The move, as a failure names it.
			 */
			const TCHAR* Move;

			/**
			 * The seconds the rig's head takes.
			 */
			double Seconds;

			/**
			 * The seconds measured on the bench.
			 */
			double Measured;

			/**
			 * How far apart the two may lie, seconds.
			 */
			double Tolerance;
		};
		const Perihelion::FFixtureSpeeds& Speeds = Perihelion::Personalities::Profile.Speeds;
		// Martin MAC Ultra Performance (Lighting&Sound America, June 2021), Robe Esprite (January 2020), Clay Paky
		// Scenius Profile (September 2016), Martin MAC Quantum Profile (March 2015), a reviewer's stopwatch: within a
		// twentieth where one time stands, the imaging parts' tenths of a second within what a tenth's rounding hides.
		const FTimed Moves[] = {
			{TEXT("Pan 540 degrees"), FSmoothedMotion::TravelSeconds(540.0, Speeds.Pan), 4.5, 0.05},
			{TEXT("Pan 180 degrees"), FSmoothedMotion::TravelSeconds(180.0, Speeds.Pan), 2.5, 0.05},
			{TEXT("Tilt 268 degrees"), FSmoothedMotion::TravelSeconds(268.0, Speeds.Tilt), 3.6, 0.05},
			{TEXT("Tilt 180 degrees"), FSmoothedMotion::TravelSeconds(180.0, Speeds.Tilt), 2.8, 0.05},
			{TEXT("Zoom from end to end"), FSmoothedMotion::TravelSeconds(1.0, Speeds.Zoom), 0.85, 0.025},
			{TEXT("Focus from end to end"), FSmoothedMotion::TravelSeconds(1.0, Speeds.Focus), 0.75, 0.025},
			{TEXT("The iris closing"), TravelSeconds(1.0, Speeds.Iris), 0.25, 0.025},
			{TEXT("The colour flags"), TravelSeconds(1.0, Speeds.Flags), 0.3, 0.05},
			{TEXT("The colour wheel's furthest slot"), TravelSeconds(3.0, Speeds.ColorWheel), 0.3, 0.05},
			{TEXT("A gobo's next slot"), TravelSeconds(1.0, Speeds.GoboWheel), 0.3, 0.05},
			{TEXT("A gobo's furthest slot, four on"), TravelSeconds(4.0, Speeds.GoboWheel), 0.7, 0.1},
			{TEXT("The prism's arm"), TravelSeconds(1.0, Speeds.PrismInsertion), 0.6, 0.05},
			{TEXT("The animation wheel's arm"), TravelSeconds(1.0, Speeds.AnimationInsertion), 0.25, 0.025},
			{TEXT("A framing blade"), TravelSeconds(1.0, Speeds.BladeInsertion), 0.4, 0.05},
			{TEXT("The framing module, 90 degrees"), TravelSeconds(90.0, Speeds.FramingRotation), 1.5, 0.05},
		};

		for (const FTimed& Timed : Moves)
		{
			TestEqual(FString::Printf(TEXT("%s, seconds"), Timed.Move), Timed.Seconds, Timed.Measured, Timed.Tolerance);
		}
	});
}

#endif
