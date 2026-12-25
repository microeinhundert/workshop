#include "Crowd/People/HairForm.h"

#include "Math/RandomStream.h"

#include "Crowd/People/FormShapes.h"

namespace Perihelion::HairForm
{
	namespace
	{
		/**
		 * The whorl the hair turns out from, at the back of the crown, in the head's frame, centimetres.
		 */
		const FVector Whorl(0.8, -5.0, 10.2);

		/**
		 * The step a lock grows by, centimetres, but for a short one's.
		 */
		constexpr double LongestStep = 1.6;

		/**
		 * The direction a solid's surface faces at a point.
		 */
		FVector Facing(const TFunctionRef<double(const FVector&)>& Solid, const FVector& Point)
		{
			constexpr double Step = 0.05;

			return FVector(
				Solid(Point + FVector(Step, 0.0, 0.0)) - Solid(Point - FVector(Step, 0.0, 0.0)), Solid(Point + FVector(0.0, Step, 0.0)) - Solid(Point - FVector(0.0, Step, 0.0)), Solid(Point + FVector(0.0, 0.0, Step)) - Solid(Point - FVector(0.0, 0.0, Step)))
				.GetSafeNormal();
		}

		/**
		 * What of a vector lies in the plane a normal stands on, of length 1.
		 */
		FVector Along(const FVector& Vector, const FVector& Normal)
		{
			return (Vector - Normal * FVector::DotProduct(Vector, Normal)).GetSafeNormal();
		}

		/**
		 * The way a cut combs the hair at a place of the scalp. `Astray` moves a lock's root across the parting, which
		 * a comb never draws clean.
		 */
		FVector Combed(const FCut& Cut, const FVector& Root, const FVector& Normal, const double Astray)
		{
			switch (Cut.Flow)
			{
				case EFlow::Parted:
				{
					const double Side = Root.X + Astray > Cut.Parting ? 1.0 : -1.0;
					const double Top = FMath::SmoothStep(3.0, 9.0, Root.Z);
					// The hair over the forehead is brushed back past the ears.
					const double Front = FMath::SmoothStep(0.0, 6.0, Root.Y);

					return Along(FVector(Side * Top, -0.35 * Top - 0.9 * Front, -1.0 + 0.6 * Top), Normal);
				}

				case EFlow::Tied:
					return Along(Cut.Tie - Root, Normal);

				case EFlow::Crown:
					break;
			}

			const FVector Out = Root - Whorl;
			const double Front = FMath::SmoothStep(1.0, 8.0, Root.Y) * FMath::SmoothStep(3.0, 7.0, Root.Z);

			return Along(FMath::Lerp(FVector(Out.X, Out.Y + 3.0 * FMath::SmoothStep(-2.0, 6.0, Root.Y), Out.Z - 4.0).GetSafeNormal(), FVector(0.8, 0.35, 0.6), Front * Cut.Sweep), Normal);
		}

		/**
		 * The locks of a tail from its tie, or of a bun wound there.
		 */
		void GrowTail(const FCut& Cut, const FObstacle& Obstacle, const FRandomStream& Stream, TArray<FLock>& Locks)
		{
			const FVector Back = FVector(0.0, Cut.Tie.Y, 0.25 * Cut.Tie.Z).GetSafeNormal();
			const bool bIsBun = Cut.Tail <= 0.0;

			for (int32 Index = 0; Index < (bIsBun ? 420 : 520); ++Index)
			{
				FLock& Lock = Locks.AddDefaulted_GetRef();
				Lock.Width = Cut.Width * Stream.FRandRange(0.8, 1.3);
				Lock.Draw = Stream.GetFraction();
				const double Angle = Stream.FRandRange(0.0, UE_DOUBLE_TWO_PI);
				const double Reach = FMath::Sqrt(Stream.GetFraction());
				Lock.Depth = 1.0 - Reach;

				if (bIsBun)
				{
					// Wound round the tie: each lock a turn of a coil on a ball.
					const double Tilt = Stream.FRandRange(-1.1, 1.1);
					const double Radius = 3.0 * (0.75 + 0.25 * Reach) * FMath::Cos(0.75 * Tilt);
					const FVector Middle = Cut.Tie + Back * (1.6 + 2.4 * FMath::Sin(Tilt));
					const FVector Up = Along(FVector::UpVector, Back);
					const FVector Aside = FVector::CrossProduct(Back, Up);

					for (int32 Step = 0; Step <= 9; ++Step)
					{
						const double Turn = Angle + 0.28 * Step;
						const FVector Out = Up * FMath::Cos(Turn) + Aside * FMath::Sin(Turn);
						Lock.Points.Add(Middle + Out * Radius * (1.0 + 0.05 * FMath::Sin(3.0 * Turn + 9.0 * Lock.Draw)) + Back * 0.35 * (Step / 9.0 - 0.5));
						Lock.Facings.Add((Out * FMath::Cos(Tilt) + Back * FMath::Sin(Tilt)).GetSafeNormal());
					}

					continue;
				}

				const double Length = Cut.Tail * Stream.FRandRange(0.72, 1.05);
				const int32 Steps = FMath::CeilToInt32(Length / LongestStep);
				const FVector Round(FMath::Cos(Angle) * Reach, 0.0, FMath::Sin(Angle) * Reach);
				FVector At = Cut.Tie + Round * 1.1 + Back * 0.5;
				FVector Way = (Back + 0.45 * FVector::UpVector + 0.35 * Round).GetSafeNormal();

				for (int32 Step = 0; Step <= Steps; ++Step)
				{
					Lock.Points.Add(At);
					Lock.Facings.Add((Along(Back, Way) + 0.8 * Along(Round, Way)).GetSafeNormal());
					Way = (Way - FVector::UpVector * 0.3 + FVector(Cut.Wave * FMath::Sin(UE_DOUBLE_TWO_PI * (Step * Length / Steps / Cut.WaveLength + Lock.Draw)), 0.0, 0.0) * 0.35).GetSafeNormal();
					At += Way * Length / Steps;
					const double Inside = 0.4 + 1.2 * Reach - Obstacle(At);
					At += Inside > 0.0 ? Facing(Obstacle, At) * Inside : FVector::ZeroVector;
				}
			}
		}
	}

	TArray<FLock> Grow(const FCut& Cut, const HeadForm::FShape& Head, const FObstacle& Obstacle, const int32 Seed)
	{
		const FRandomStream Stream(Seed);
		TArray<FLock> Locks;

		/**
		 * How far a point lies outside what the locks fall on, and the air before the eyes, or with a parting before
		 * the whole face, which their wearer keeps clear.
		 */
		const FObstacle Around = [&](const FVector& Point) {
			return FMath::Min(Obstacle(Point), 0.6 * FormShapes::Ellipsoid(Point, FVector(0.0, 12.0, -6.0), Cut.Flow == EFlow::Parted ? FVector(6.6, 11.0, 12.5) : FVector(6.8, 10.0, 9.6)));
		};

		/**
		 * How far a point lies outside the head.
		 */
		const auto Skull = [&Head](const FVector& Point) {
			return HeadForm::Distance(Head, Point);
		};

		while (Locks.Num() < Cut.Locks)
		{
			// A root drawn evenly over the scalp: a direction from the skull's middle, followed out to the skin.
			const double Up = Stream.FRandRange(-0.75, 1.0);
			const double Angle = Stream.FRandRange(0.0, UE_DOUBLE_TWO_PI);
			const double Level = FMath::Sqrt(1.0 - Up * Up);
			const FVector Middle(0.0, -0.8, 2.0);
			const FVector Toward(Level * FMath::Cos(Angle), Level * FMath::Sin(Angle), Up);
			FVector Root = Middle + Toward * 12.0;

			for (int32 Step = 0; Step < 12; ++Step)
			{
				Root -= Toward * Skull(Root);
			}

			const double Scalp = HeadForm::ScalpDepth(Root, Cut.Receding);

			// The hairline is loose: fewer roots over its last centimetre.
			if (HeadForm::EarDistance(Head, Root) < 0.35 || Scalp < Stream.FRandRange(0.0, 0.9))
			{
				continue;
			}

			const FVector Normal = Facing(Skull, Root);
			const double Crown = FMath::SmoothStep(1.0, 7.5, Root.Z);
			FLock& Lock = Locks.AddDefaulted_GetRef();
			Lock.Draw = Stream.GetFraction();
			Lock.Depth = Stream.GetFraction();
			Lock.Width = Cut.Width * Stream.FRandRange(0.75, 1.25);
			double Length = FMath::Lerp(Cut.SideLength, Cut.Length, Crown) * (1.0 + Cut.Raggedness * Stream.FRandRange(-1.0, 1.0));
			const FVector Comb = Combed(Cut, Root, Normal, Stream.FRandRange(-0.8, 0.8));
			const double Lift = FMath::DegreesToRadians(FMath::Lerp(Cut.Lift, 62.0, Cut.Sweep * FMath::SmoothStep(3.0, 9.0, Root.Y)) * Stream.FRandRange(0.6, 1.3));
			const FVector Aside = FVector::CrossProduct(Normal, Comb);
			const bool bIsTied = Cut.Flow == EFlow::Tied;
			Length = bIsTied ? 1.15 * FVector::Distance(Root, Cut.Tie) : Length;
			const int32 Steps = FMath::Clamp(FMath::CeilToInt32(Length / LongestStep), 4, 34);
			const double Step = Length / Steps;
			// Locks near the scalp carry those above them.
			const double Off = 0.12 + Cut.Volume * (1.0 - Lock.Depth) * (0.45 + 0.55 * Crown);
			FVector At = Root - Normal * 0.1;
			FVector Way = (Comb * FMath::Cos(Lift) + Normal * FMath::Sin(Lift) + Aside * Stream.FRandRange(-0.2, 0.2)).GetSafeNormal();

			for (int32 Place = 0; Place <= Steps; ++Place)
			{
				const FVector Out = Facing(Around, At);
				Lock.Points.Add(At);
				Lock.Facings.Add(Along(Out + 0.35 * Normal, Way));
				const double Grown = Place * Step;
				const double Swing = Cut.Wave * FMath::Cos(UE_DOUBLE_TWO_PI * (Grown / Cut.WaveLength + 0.35 * Lock.Draw + 0.02 * Root.Z)) * UE_DOUBLE_TWO_PI / Cut.WaveLength;

				if (bIsTied)
				{
					Way = (Way + 0.9 * (Cut.Tie - At).GetSafeNormal()).GetSafeNormal();
				}
				else
				{
					Way = (Way - FVector::UpVector * Cut.Fall * Step).GetSafeNormal();
				}

				At += (Way + FVector::CrossProduct(Out, Way) * Swing) * Step;
				// Off the head by its place in the hair's body, reached over the first centimetres; a tied lock comes
				// back down to the knot.
				const double Reached = FMath::Min(1.0, (Grown + Step) / FMath::Max(1.5, 1.6 * Cut.Volume));
				const double Knotted = bIsTied ? 1.0 - 0.7 * FMath::Square(static_cast<double>(Place + 1) / Steps) : 1.0;
				const double Inside = Off * Reached * Knotted - Around(At);
				At += Inside > 0.0 ? Facing(Around, At) * Inside : FVector::ZeroVector;
			}
		}

		if (Cut.Flow == EFlow::Tied)
		{
			GrowTail(Cut, Obstacle, Stream, Locks);
		}

		return Locks;
	}
}
