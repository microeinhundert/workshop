#include "Misc/AutomationTest.h"

#include "FixtureAim.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * A moving head's pan and tilt against the direction its beam takes, both ways, on every mounting.
 */
BEGIN_DEFINE_SPEC(FFixtureAimSpec, "Perihelion.FixtureAim", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FFixtureAimSpec)

void FFixtureAimSpec::Define()
{
	using namespace Perihelion;
	using FixtureAim::FPanTilt;

	Describe(TEXT("Direction"), [this]() {
		It(TEXT("points an upright head up at tilt 0 and toward the audience at tilt 90"), [this]() {
			TestEqual(TEXT("Tilt 0"), FixtureAim::Direction(EMounting::Upright, 0.0, FPanTilt{0.0, 0.0}), FVector(0.0, 1.0, 0.0), 1e-9f);
			TestEqual(TEXT("Tilt 90"), FixtureAim::Direction(EMounting::Upright, 0.0, FPanTilt{0.0, 90.0}), FVector(0.0, 0.0, 1.0), 1e-9f);
			TestEqual(TEXT("Pan 90, tilt 90"), FixtureAim::Direction(EMounting::Upright, 0.0, FPanTilt{90.0, 90.0}), FVector(1.0, 0.0, 0.0), 1e-9f);
		});

		It(TEXT("points a hung head down at tilt 0, and pans it toward -x"), [this]() {
			TestEqual(TEXT("Tilt 0"), FixtureAim::Direction(EMounting::Hung, 0.0, FPanTilt{0.0, 0.0}), FVector(0.0, -1.0, 0.0), 1e-9f);
			TestEqual(TEXT("Tilt 90"), FixtureAim::Direction(EMounting::Hung, 0.0, FPanTilt{0.0, 90.0}), FVector(0.0, 0.0, 1.0), 1e-9f);
			TestEqual(TEXT("Pan 90, tilt 90"), FixtureAim::Direction(EMounting::Hung, 0.0, FPanTilt{90.0, 90.0}), FVector(-1.0, 0.0, 0.0), 1e-9f);
		});

		It(TEXT("turns the base with its carrier's tilt"), [this]() {
			// A carrier tilted 30° raises its +x end, so the base's axis leans 30° toward -x.
			const FVector Axis = FixtureAim::Direction(EMounting::Upright, 30.0, FPanTilt{0.0, 0.0});

			TestEqual(TEXT("Leaning axis"), Axis, FVector(-0.5, FMath::Sqrt(3.0) / 2.0, 0.0), 1e-9f);
		});
	});

	Describe(TEXT("PanTiltFor"), [this]() {
		It(TEXT("finds the channels that point a head along a direction, on every mounting and carrier tilt"), [this]() {
			for (const EMounting Mounting : {EMounting::Upright, EMounting::Hung})
			{
				for (const double CarrierTilt : {-7.5, 0.0, 12.0})
				{
					for (const FVector& Wanted : {FVector(0.3, -1.0, 0.4), FVector(-0.8, 0.2, 0.5), FVector(0.1, 0.9, -0.6), FVector(0.0, 0.0, 1.0)})
					{
						const FPanTilt PanTilt = FixtureAim::PanTiltFor(Mounting, CarrierTilt, Wanted);
						const FVector Pointed = FixtureAim::Direction(Mounting, CarrierTilt, PanTilt);
						const FString Where = FString::Printf(TEXT("%s on a carrier at %.1f° toward %s"), Mounting == EMounting::Hung ? TEXT("Hung") : TEXT("Upright"), CarrierTilt, *Wanted.ToString());

						TestEqual(*Where, Pointed, Wanted.GetSafeNormal(), 1e-9f);
						TestTrue(*(Where + TEXT(" pan in range")), PanTilt.Pan >= -180.0 && PanTilt.Pan <= 180.0);
						TestTrue(*(Where + TEXT(" tilt in range")), PanTilt.Tilt >= 0.0 && PanTilt.Tilt <= 180.0);
					}
				}
			}
		});

		It(TEXT("gives the pan within half a turn of the home a cue names, pointing the head the same way"), [this]() {
			// Ten degrees off straight upstage to either side of an upright head: its pans are 170° and -190°, and 190°
			// and -170°.
			const FVector Right(FMath::Sin(FMath::DegreesToRadians(10.0)), 0.0, -FMath::Cos(FMath::DegreesToRadians(10.0)));
			const FVector Left(-Right.X, 0.0, Right.Z);

			/**
			 * The pan that points an upright head along a direction, taken nearest a home, degrees.
			 */
			const auto PanOf = [](const FVector& Wanted, const double Home) {
				return FixtureAim::PanTiltFor(EMounting::Upright, 0.0, Wanted, Home).Pan;
			};

			TestEqual(TEXT("To the right, home at 0"), PanOf(Right, 0.0), 170.0, 1e-9);
			TestEqual(TEXT("To the left, home at 0"), PanOf(Left, 0.0), -170.0, 1e-9);
			TestEqual(TEXT("To the left, home at 90"), PanOf(Left, 90.0), 190.0, 1e-9);
			TestEqual(TEXT("To the right, home at -90"), PanOf(Right, -90.0), -190.0, 1e-9);
			TestEqual(TEXT("Along the axis, home at 60"), PanOf(FVector::YAxisVector, 60.0), 60.0, 1e-9);
			TestEqual(TEXT("The beam at a pan of 190"), FixtureAim::Direction(EMounting::Upright, 0.0, FixtureAim::PanTiltFor(EMounting::Upright, 0.0, Left, 90.0)), Left, 1e-9f);
		});

		It(TEXT("gives pan 0 along the base's axis"), [this]() {
			const FPanTilt PanTilt = FixtureAim::PanTiltFor(EMounting::Hung, 0.0, FVector(0.0, -1.0, 0.0));

			TestEqual(TEXT("Pan"), PanTilt.Pan, 0.0);
			TestEqual(TEXT("Tilt"), PanTilt.Tilt, 0.0, 1e-9);
		});
	});

	Describe(TEXT("HeadRotation"), [this]() {
		It(TEXT("carries the base's axis onto the beam"), [this]() {
			const FPanTilt PanTilt{-35.0, 62.0};
			const FQuat Head = FixtureAim::HeadRotation(EMounting::Hung, 4.0, PanTilt);

			TestEqual(TEXT("Beam"), Head.RotateVector(FVector::YAxisVector), FixtureAim::Direction(EMounting::Hung, 4.0, PanTilt), 1e-9f);
			TestEqual(TEXT("Yoke keeps the axis"), FixtureAim::YokeRotation(EMounting::Hung, 4.0, PanTilt.Pan).RotateVector(FVector::YAxisVector), FixtureAim::Direction(EMounting::Hung, 4.0, FPanTilt{0.0, 0.0}), 1e-9f);
		});
	});
}

#endif
