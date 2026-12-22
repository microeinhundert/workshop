#include "Misc/AutomationTest.h"

#include "RigSolids.h"
#include "Score.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	BEGIN_DEFINE_SPEC(FRigSolidsSpec, "Perihelion.RigSolids", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

	/**
	 * How close a hit must be, metres: a centimetre.
	 */
	static constexpr double Centimetre = 0.01;

	/**
	 * How far a ray runs before it meets one of the solids, metres; none where it meets none.
	 */
	static TOptional<double> FirstHit(const Perihelion::FRigSolids& Solids, const FVector& Origin, const FVector& Direction)
	{
		TOptional<double> Nearest;

		for (const Perihelion::FRigSolid& Solid : Solids.All())
		{
			if (const TOptional<double> Distance = Solid.DistanceAlong(Origin, Direction); Distance && (!Nearest || *Distance < *Nearest))
			{
				Nearest = Distance;
			}
		}

		return Nearest;
	}

	END_DEFINE_SPEC(FRigSolidsSpec)

	void FRigSolidsSpec::Define()
	{
		using namespace Perihelion;

		const FVector Upstage(0.0, 0.0, -1.0);

		It(TEXT("meets the top cabinet of a PA array at its grille"), [this, Upstage]() {
			// The arrays hang from y 17 at z 3; a cabinet is 1.02 m deep.
			const FRigSolids Solids;
			TestEqual(TEXT("From 10 m in front, metres"), FirstHit(Solids, FVector(13.35, 17.0, 13.0), Upstage).Get(0.0), 10.0 - 0.51, Centimetre);
			TestFalse(TEXT("A metre beside the array"), FirstHit(Solids, FVector(11.9, 14.0, 5.0), Upstage).IsSet());
		});

		It(TEXT("meets a turned box where its slope is, and not what lies behind the ray or round its start"), [this]() {
			const FRigSolid Leaning = {.Centre = FVector(0.0, 0.0, 10.0), .Turn = FQuat(FVector::XAxisVector, FMath::DegreesToRadians(45.0)), .HalfSize = FVector(1.0, 1.0, 1.0)};
			// A cube on its edge reaches the root of two toward the ray, and its slope runs back a centimetre for every centimetre up.
			TestEqual(TEXT("Its edge, metres"), Leaning.DistanceAlong(FVector::ZeroVector, FVector::ZAxisVector).Get(0.0), 10.0 - UE_DOUBLE_SQRT_2, Centimetre);
			TestEqual(TEXT("Half a metre up its slope"), Leaning.DistanceAlong(FVector(0.0, 0.5, 0.0), FVector::ZAxisVector).Get(0.0), 10.5 - UE_DOUBLE_SQRT_2, Centimetre);
			TestFalse(TEXT("Behind the ray"), Leaning.DistanceAlong(FVector(0.0, 0.0, 20.0), FVector::ZAxisVector).IsSet());
			TestFalse(TEXT("Round its start"), Leaning.DistanceAlong(FVector(0.0, 0.0, 10.0), FVector::ZAxisVector).IsSet());
		});

		It(TEXT("hangs a flown batten's screen where the frame has the batten"), [this, Upstage]() {
			// The front bank's second batten hangs at x 5 and z 8, its screens 56 cm before and behind it and 15 cm over its axis.
			FShowFrame Frame;
			Frame.Flown[1].Height = 6.0;
			FRigSolids Solids;
			Solids.Pose(Frame);
			TestEqual(TEXT("The screen at 6 m, metres"), FirstHit(Solids, FVector(5.0, 6.15, 20.0), Upstage).Get(0.0), 20.0 - 8.62, 0.1);

			Frame.Flown[1].Height = 14.0;
			Solids.Pose(Frame);
			const TOptional<double> Under = FirstHit(Solids, FVector(5.0, 6.15, 20.0), Upstage);
			TestTrue(TEXT("The way is free once it has flown out"), !Under || *Under > 13.0);
			TestEqual(TEXT("The screen at 14 m, metres"), FirstHit(Solids, FVector(5.0, 14.15, 20.0), Upstage).Get(0.0), 20.0 - 8.62, 0.1);
		});

		It(TEXT("stands the baffles in the way only as far down as they hang"), [this, Upstage]() {
			// The downstage baffle, 2.56 m high, is centred 22.24 m up at z 1.6; the hang bar under it lies below the ray.
			const FVector Origin(4.0, 22.0, 6.0);
			FShowFrame Frame = Score::FrameAt(40.0, false);
			FRigSolids Solids;
			Solids.Pose(Frame);
			const TOptional<double> Out = FirstHit(Solids, Origin, Upstage);

			Frame.Show.BafflesDown = 0.5;
			Solids.Pose(Frame);
			const TOptional<double> UnderHalf = FirstHit(Solids, Origin, Upstage);
			// Its edge stands at its centre then, 22.24 m up.
			TestEqual(TEXT("Halfway down, just over its edge, metres"), FirstHit(Solids, Origin + FVector(0.0, 0.3, 0.0), Upstage).Get(0.0), 4.4 - 0.06, Centimetre);

			Frame.Show.BafflesDown = 1.0;
			Solids.Pose(Frame);
			TestEqual(TEXT("All the way down, metres"), FirstHit(Solids, Origin, Upstage).Get(0.0), 4.4 - 0.06, Centimetre);
			TestTrue(TEXT("Rolled up"), !Out || *Out > 5.0);
			TestTrue(TEXT("Halfway down, under its edge"), !UnderHalf || *UnderHalf > 5.0);
		});
	}
}

#endif
