#include "Misc/AutomationTest.h"

#include "Mechanics.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The least-time move of one part within its limits and the spin of one that turns, whatever spans a run is cut into.
 */
BEGIN_DEFINE_SPEC(FMechanicsSpec, "Perihelion.Mechanics", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FMechanicsSpec)

void FMechanicsSpec::Define()
{
	using namespace Perihelion::Mechanics;

	// A pan motor: 240° a second at most, 720° a second squared.
	constexpr FLimits Pan{.Speed = 240.0, .Acceleration = 720.0};

	Describe(TEXT("A part heading for its target"), [this, Pan]() {
		It(TEXT("takes the least time a trapezoid of its limits allows, and stops on the target"), [this, Pan]() {
			// 540°: a third of a second up to 240°/s, 2.25 s - 1/3 s cruising, a third of a second down: 2.583 s.
			TestEqual(TEXT("Seconds for 540°"), TravelSeconds(540.0, Pan), 540.0 / 240.0 + 240.0 / 720.0, 1e-9);
			// 40°: no time to reach the top speed, a triangle of 2 * sqrt(40 / 720) s.
			TestEqual(TEXT("Seconds for 40°"), TravelSeconds(40.0, Pan), 2.0 * FMath::Sqrt(40.0 / 720.0), 1e-9);

			const double Arrival = TravelSeconds(540.0, Pan);
			const FMotion Early = Advance({}, 540.0, Pan, Arrival - 0.05);
			const FMotion There = Advance({}, 540.0, Pan, Arrival);
			const FMotion Later = Advance({}, 540.0, Pan, Arrival + 3.0);

			TestTrue(TEXT("Short of the target just before its time"), Early.Position < 540.0 - 0.5);
			TestEqual(TEXT("On the target at its time"), There.Position, 540.0, 1e-6);
			TestEqual(TEXT("At rest at its time"), There.Velocity, 0.0, 1e-6);
			TestEqual(TEXT("Still on it later"), Later.Position, 540.0);
			TestEqual(TEXT("Still at rest later"), Later.Velocity, 0.0);
		});

		It(TEXT("never goes faster than its top speed nor changes speed faster than its acceleration"), [this, Pan]() {
			FMotion Motion;
			double Fastest = 0.0;
			double Sharpest = 0.0;

			for (int32 Step = 0; Step < 400; ++Step)
			{
				const FMotion Next = Advance(Motion, Step < 200 ? 400.0 : -270.0, Pan, 0.01);
				Fastest = FMath::Max(Fastest, FMath::Abs(Next.Velocity));
				Sharpest = FMath::Max(Sharpest, FMath::Abs(Next.Velocity - Motion.Velocity) / 0.01);
				Motion = Next;
			}

			TestTrue(FString::Printf(TEXT("Fastest %.3f°/s is at most 240"), Fastest), Fastest <= 240.0 + 1e-6);
			TestTrue(FString::Printf(TEXT("Fastest %.3f°/s reaches 240"), Fastest), Fastest >= 240.0 - 1e-6);
			TestTrue(FString::Printf(TEXT("Sharpest %.3f°/s² is at most 720"), Sharpest), Sharpest <= 720.0 + 1e-6);
		});

		It(TEXT("ends alike over one long span and over many short ones, whatever their length"), [this, Pan]() {
			const FMotion Start{.Position = -100.0, .Velocity = 180.0};
			const FMotion Whole = Advance(Start, 230.0, Pan, 1.1);

			for (const double Step : {1.0 / 30.0, 1.0 / 144.0, 0.0173})
			{
				FMotion Motion = Start;
				double Elapsed = 0.0;

				while (Elapsed + Step < 1.1)
				{
					Motion = Advance(Motion, 230.0, Pan, Step);
					Elapsed += Step;
				}

				Motion = Advance(Motion, 230.0, Pan, 1.1 - Elapsed);
				TestEqual(FString::Printf(TEXT("Position after steps of %.4f s"), Step), Motion.Position, Whole.Position, 1e-6);
				TestEqual(FString::Printf(TEXT("Velocity after steps of %.4f s"), Step), Motion.Velocity, Whole.Velocity, 1e-6);
			}
		});

		It(TEXT("turns back without overshooting more than its braking needs when the target jumps behind it"), [this, Pan]() {
			// At full speed toward 500°, the target moves to 0°: it brakes over 240² / (2 * 720) = 40° and heads back.
			const FMotion Start{.Position = 100.0, .Velocity = 240.0};
			FMotion Motion = Start;
			double Furthest = Motion.Position;

			for (int32 Step = 0; Step < 300; ++Step)
			{
				Motion = Advance(Motion, 0.0, Pan, 0.01);
				Furthest = FMath::Max(Furthest, Motion.Position);
			}

			TestEqual(TEXT("Furthest point, a third of a second in"), Advance(Start, 0.0, Pan, 240.0 / 720.0).Position, 140.0, 1e-6);
			TestTrue(FString::Printf(TEXT("Never past it (%.6f°)"), Furthest), Furthest <= 140.0 + 1e-6);
			TestEqual(TEXT("Back on the target"), Motion.Position, 0.0, 1e-6);
			TestEqual(TEXT("At rest"), Motion.Velocity, 0.0, 1e-6);
		});

		It(TEXT("brakes to a lowered top speed before anything else"), [this]() {
			const FLimits Slow{.Speed = 24.0, .Acceleration = 720.0};
			const FMotion Motion = Advance({.Position = 0.0, .Velocity = 240.0}, 1000.0, Slow, 1.0);

			TestEqual(TEXT("At the lowered speed after a second"), Motion.Velocity, 24.0, 1e-6);
			// 0.3 s braking from 240 to 24 at 720°/s² covers 39.6°, then 0.7 s at 24 covers 16.8°.
			TestEqual(TEXT("Position"), Motion.Position, (240.0 + 24.0) / 2.0 * 0.3 + 24.0 * 0.7, 1e-6);
		});
	});

	Describe(TEXT("A spinning part"), [this]() {
		const FLimits Gobo{.Speed = 600.0, .Acceleration = 1200.0};

		It(TEXT("ramps to its speed at its acceleration and turns by the integral"), [this, Gobo]() {
			const FMotion Motion = Spin({}, 300.0, Gobo, 1.0);

			TestEqual(TEXT("At speed"), Motion.Velocity, 300.0, 1e-9);
			// A quarter second ramping covers 37.5°, then 0.75 s at 300°/s covers 225°.
			TestEqual(TEXT("Turned"), Motion.Position, 37.5 + 225.0, 1e-9);
			TestEqual(TEXT("Capped at the top speed"), Spin({}, 5000.0, Gobo, 2.0).Velocity, 600.0, 1e-9);
			TestEqual(TEXT("Alike in two halves"), Spin(Spin({}, 300.0, Gobo, 0.1), 300.0, Gobo, 0.9).Position, Motion.Position, 1e-9);
		});

		It(TEXT("stops on the turn of its index nearest where it is"), [this]() {
			TestEqual(TEXT("Nearest 30° to 710°"), NearestTurn(30.0, 360.0, 710.0), 750.0);
			TestEqual(TEXT("Nearest 30° to -170°"), NearestTurn(30.0, 360.0, -170.0), -330.0);
			TestEqual(TEXT("Nearest 30° to -140°"), NearestTurn(30.0, 360.0, -140.0), 30.0);
			TestEqual(TEXT("Nearest slot 1 of 6 to 11.2"), NearestTurn(1.0, 6.0, 11.2), 13.0);
		});
	});
}

#endif
