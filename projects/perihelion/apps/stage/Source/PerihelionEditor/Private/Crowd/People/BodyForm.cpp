#include "Crowd/People/BodyForm.h"

#include "Crowd/People/FormShapes.h"

namespace Perihelion::BodyForm
{
	using namespace FormShapes;

	namespace
	{
		/**
		 * One level of the trunk: an oval seen from above.
		 */
		struct FLevel
		{
			/**
			 * Its height over the floor, centimetres, of a body 180 cm tall.
			 */
			double Height;

			/**
			 * Half its breadth, centimetres.
			 */
			double Breadth;

			/**
			 * Half its depth, centimetres.
			 */
			double Depth;

			/**
			 * How far before the feet's line its middle lies, centimetres.
			 */
			double Middle;
		};

		/**
		 * A man's trunk from the crotch to the collar.
		 */
		constexpr FLevel Man[] = {{80.0, 16.4, 10.4, 1.6}, {88.0, 17.2, 11.6, 1.4}, {96.0, 17.0, 11.6, 1.6}, {104.0, 15.7, 11.0, 2.2}, {111.0, 15.0, 10.7, 2.7}, {118.0, 15.1, 10.8, 2.8}, {126.0, 15.9, 11.4, 2.3}, {134.0, 16.7, 11.7, 1.4},
			{141.0, 16.2, 10.4, 0.1}, {147.0, 11.0, 7.8, -1.4}, {153.0, 6.6, 6.2, -1.8}};

		/**
		 * A woman's trunk from the crotch to the collar.
		 */
		constexpr FLevel Woman[] = {{80.0, 17.2, 11.0, 1.4}, {88.0, 18.2, 12.0, 1.2}, {96.0, 17.2, 11.4, 1.6}, {104.0, 14.6, 10.0, 2.4}, {111.0, 12.9, 9.2, 2.8}, {118.0, 13.0, 9.2, 2.8}, {126.0, 13.8, 9.7, 2.2}, {134.0, 14.6, 10.0, 1.2},
			{141.0, 13.8, 8.8, -0.2}, {147.0, 9.6, 6.8, -1.6}, {153.0, 5.4, 5.4, -1.8}};

		static_assert(UE_ARRAY_COUNT(Man) == UE_ARRAY_COUNT(Woman), "Both trunks are measured at the same levels.");

		/**
		 * The trunk's oval at a height, between its levels by a smooth curve through them, the belly and the flanks
		 * filled by the body's weight.
		 */
		FLevel LevelAt(const FShape& Shape, const double Height)
		{
			int32 Above = 1;

			while (Above < UE_ARRAY_COUNT(Man) - 1 && Man[Above].Height < Height)
			{
				++Above;
			}

			/**
			 * One measure of the oval at the height, by a Catmull-Rom curve through the four levels round it.
			 */
			const auto Measure = [&Shape, Above, Height](double FLevel::* const Which) {
				/**
				 * The measure at a level, between the man's and the woman's.
				 */
				const auto At = [&Shape, Which](const int32 Level) {
					const int32 Kept = FMath::Clamp(Level, 0, static_cast<int32>(UE_ARRAY_COUNT(Man)) - 1);

					return FMath::Lerp(Man[Kept].*Which, Woman[Kept].*Which, Shape.Feminine);
				};
				const double Share = FMath::Clamp((Height - Man[Above - 1].Height) / (Man[Above].Height - Man[Above - 1].Height), 0.0, 1.0);
				const double Before = At(Above - 1);
				const double After = At(Above);
				const double In = 0.5 * (After - At(Above - 2));
				const double Out = 0.5 * (At(Above + 1) - Before);
				const double Square = Share * Share;
				const double Cube = Square * Share;

				return Before * (2.0 * Cube - 3.0 * Square + 1.0) + In * (Cube - 2.0 * Square + Share) + After * (3.0 * Square - 2.0 * Cube) + Out * (Cube - Square);
			};

			const double Belly = Bump(Height - 104.0, 14.0);
			const double Fill = 1.0 + Shape.Weight * (0.35 + 0.65 * Belly);

			return {.Height = Height, .Breadth = Measure(&FLevel::Breadth) * (0.4 + 0.6 * Fill), .Depth = Measure(&FLevel::Depth) * Fill, .Middle = Measure(&FLevel::Middle) + 6.0 * Shape.Weight * Belly};
		}

		/**
		 * How thick a limb's flesh is against an average man's.
		 */
		double LimbScale(const FShape& Shape)
		{
			return (1.0 - 0.12 * Shape.Feminine) * (1.0 + 0.6 * Shape.Weight);
		}

		/**
		 * A point folded onto the body's left, the middle line rounded so nothing joined off it leaves a crease.
		 */
		FVector OntoLeft(const FVector& Point)
		{
			return FVector(FMath::Sqrt(Point.X * Point.X + 0.16), Point.Y, Point.Z);
		}

		/**
		 * The left arm of a point already folded onto it: the shoulder's cap, the upper arm with its muscles, the elbow
		 * and the forearm, which narrows to a flat wrist.
		 */
		double Arm(const FJoints& Joints, const FShape& Shape, const FVector& Point)
		{
			const double Scale = LimbScale(Shape);
			const FVector Down = (Joints.Elbow - Joints.Shoulder).GetSafeNormal();
			const FVector Out = (Joints.Wrist - Joints.Elbow).GetSafeNormal();
			const FVector& Shoulder = Joints.Shoulder;
			const FVector& Elbow = Joints.Elbow;
			const FVector& Wrist = Joints.Wrist;

			const FLink Bones[] = {{Shoulder + Down * 4.0 - FVector(0.7 * Shape.Feminine, 0.0, 0.0), 4.6 * Scale}, {FMath::Lerp(Shoulder, Elbow, 0.55), 4.4 * Scale}, {Elbow, 3.75 * Scale}, {Elbow + Out * 6.5, 4.1 * Scale}, {Elbow + Out * 14.0, 3.45 * Scale},
				{Wrist - Out * 3.0, 2.65 * Scale}, {Wrist, 2.5 * Scale}};
			double Distance = Join(Chain(Point, Bones), Ellipsoid(Point, Shoulder + FVector(-0.6 - 1.1 * Shape.Feminine, 0.2, -1.4), FVector(5.0, 5.5, 6.2) * Scale), 3.0);
			Distance = Join(Distance, Limb(Point, Shoulder + Down * 9.0 + FVector(0.0, 1.3, 0.0), Elbow - Down * 7.0 + FVector(0.0, 1.0, 0.0), 3.7 * Scale, 3.3 * Scale), 1.6);
			Distance = Join(Distance, Limb(Point, Shoulder + Down * 8.0 - FVector(0.0, 1.7, 0.0), Elbow - Down * 6.0 - FVector(0.0, 1.0, 0.0), 3.4 * Scale, 3.0 * Scale), 1.6);

			return Distance;
		}

		/**
		 * The left hand of a point already folded onto it: the palm over the four fingers' bones with the pads of the
		 * thumb and the little finger, and the fingers, which only the palm joins.
		 */
		double Hand(const FJoints& Joints, const FShape& Shape, const FVector& Point)
		{
			const double Scale = 1.0 - 0.13 * Shape.Feminine + 0.25 * Shape.Weight;
			const FVector& Wrist = Joints.Wrist;
			const double Bound = Ball(Point, FMath::Lerp(Wrist, Joints.Fingers[2][FingerPointCount - 1], 0.5), 13.0);

			if (Bound > 3.0)
			{
				return Bound;
			}

			const FVector Along = (Joints.Fingers[2][0] - Wrist).GetSafeNormal();
			const FVector Across = (Joints.Fingers[1][0] - Joints.Fingers[4][0]).GetSafeNormal();
			// The side of the hand the fingers close toward: down and in, in the reference pose's hanging hand.
			const FVector Palm = FVector::CrossProduct(Across, Along).GetSafeNormal() * (FVector::DotProduct(FVector::CrossProduct(Across, Along), Joints.Fingers[2][FingerPointCount - 1] - Joints.Fingers[2][0]) > 0.0 ? 1.0 : -1.0);

			double Flesh = Limb(Point, Wrist - Along * 0.5, Wrist + Along * 2.0, 2.3 * Scale, 2.1 * Scale);

			for (int32 Finger = 1; Finger < FingerCount; ++Finger)
			{
				const FVector Root = Wrist + Along * 1.4 + Across * (1.5 - 0.95 * (Finger - 1)) * Scale;
				Flesh = Join(Flesh, Limb(Point, Root, Joints.Fingers[Finger][0] - Along * 0.3 + Palm * 0.15, 1.25 * Scale, 1.05 * Scale), 1.3);
			}

			// The ball of the thumb and the pad under the little finger.
			Flesh = Join(Flesh, Limb(Point, Wrist + Along * 1.6 + Across * 1.4 + Palm * 0.7, Joints.Fingers[0][1], 1.55 * Scale, 1.15 * Scale), 1.6);
			Flesh = Join(Flesh, Limb(Point, Wrist + Along * 1.6 - Across * 1.5 + Palm * 0.7, Joints.Fingers[4][0] + Palm * 0.4, 1.35 * Scale, 0.95 * Scale), 1.4);

			// At the joints and the tip, thumb first: an adult man's fingers, a little full.
			constexpr double Radii[FingerCount][FingerPointCount] = {{1.25, 1.18, 1.1, 0.9}, {1.05, 0.95, 0.86, 0.72}, {1.08, 0.97, 0.87, 0.73}, {1.02, 0.92, 0.83, 0.69}, {0.92, 0.8, 0.72, 0.6}};

			for (int32 Finger = 0; Finger < FingerCount; ++Finger)
			{
				const FVector(&Points)[FingerPointCount] = Joints.Fingers[Finger];
				FLink Bones[2 * FingerPointCount - 1];

				// A bone narrows a little between its joints, which stand out as knuckles do.
				for (int32 Bone = 0; Bone < FingerPointCount; ++Bone)
				{
					Bones[2 * Bone] = {Points[Bone], Radii[Finger][Bone] * Scale};

					if (Bone > 0)
					{
						Bones[2 * Bone - 1] = {FMath::Lerp(Points[Bone - 1], Points[Bone], 0.5) + Palm * 0.06, 0.48 * (Radii[Finger][Bone - 1] + Radii[Finger][Bone]) * Scale};
					}
				}

				const double Digit = Chain(Point, Bones);
				Flesh = Join(Flesh, Digit, Finger == 0 ? 0.9 : 0.55);
			}

			return Flesh;
		}

		/**
		 * The left leg of a point already folded onto it: thigh, knee and calf down to the ankle.
		 */
		double Leg(const FJoints& Joints, const FShape& Shape, const FVector& Point)
		{
			const double Scale = (1.0 + 0.03 * Shape.Feminine) * (1.0 + 0.5 * Shape.Weight);
			const FVector& Hip = Joints.Hip;
			const FVector& Knee = Joints.Knee;
			const FVector& Ankle = Joints.Ankle;
			const FLink Bones[] = {{Hip + FVector(-0.8, 0.3, -4.0), 8.6 * Scale}, {FMath::Lerp(Hip, Knee, 0.5) + FVector(0.0, 1.0, 0.0), 7.3 * Scale}, {Knee + FVector(0.0, 0.6, 0.0), 5.5 * Scale},
				{FMath::Lerp(Knee, Ankle, 0.3) - FVector(0.0, 1.6, 0.0), 5.4 * Scale}, {FMath::Lerp(Knee, Ankle, 0.65) - FVector(0.0, 0.8, 0.0), 4.4 * Scale}, {Ankle, 3.6 * Scale}};

			return Chain(Point, Bones);
		}

		/**
		 * The trunk of a point already folded onto the left.
		 */
		double Trunk(const FJoints& Joints, const FShape& Shape, const FVector& Point)
		{
			// The levels are a body's 180 cm tall whose shoulder joints lie 143.6 cm up; another skeleton's follow
			// them.
			const double Height = Point.Z * 143.6 / Joints.Shoulder.Z;
			const FLevel Level = LevelAt(Shape, Height);
			double Distance = Ellipsoid(FVector(Point.X, Point.Y - Level.Middle, 0.0), FVector::ZeroVector, FVector(Level.Breadth, Level.Depth, 1.0e4));
			Distance = Within(Distance, Point.Z - 152.0, 4.0);
			Distance = Within(Distance, 82.0 - Point.Z, 6.0);

			// The shoulder's slope from the neck, the blade behind it and the chest before it, which carry the cloth.
			const FVector& Shoulder = Joints.Shoulder;
			const double Broad = 1.0 - Shape.Feminine;
			Distance = Join(Distance, Limb(Point, FVector(3.0, -3.6, Shoulder.Z + 9.0), Shoulder + FVector(-2.2, -0.8, 0.9), 3.3 + 0.4 * Broad, 3.2 + 0.7 * Broad), 4.0);
			Distance = Join(Distance, Ellipsoid(Point, FVector(8.8, -6.2, Shoulder.Z - 9.5), FVector(5.6, 4.0 + 0.5 * Broad, 8.0)), 3.5);
			Distance = Join(Distance, Ellipsoid(Point, FVector(7.6, 6.6, Shoulder.Z - 11.0), FVector(7.2, 4.4, 5.8)), 3.5);

			if (Shape.Feminine > 0.0)
			{
				Distance = Join(Distance, Ellipsoid(Point, FVector(7.8, 8.6, Shoulder.Z - 16.5), FVector(5.7, 5.9, 5.9) * FMath::Sqrt(Shape.Feminine)), 2.5);
			}

			return Join(Distance, Ellipsoid(Point, FVector(7.2, -5.2, Joints.Hip.Z - 4.5), FVector(7.8, 7.2, 8.6) * (1.0 + 0.4 * Shape.Weight + 0.04 * Shape.Feminine)), 4.0);
		}
	}

	FVector HeadOrigin(const FJoints& Joints)
	{
		return Joints.Head + FVector(0.0, 1.6, 6.1);
	}

	double TrunkDistance(const FJoints& Joints, const FShape& Shape, const FVector& Point)
	{
		return Trunk(Joints, Shape, OntoLeft(Point));
	}

	double ArmDistance(const FJoints& Joints, const FShape& Shape, const FVector& Point)
	{
		return Arm(Joints, Shape, OntoLeft(Point));
	}

	double LegDistance(const FJoints& Joints, const FShape& Shape, const FVector& Point)
	{
		return Leg(Joints, Shape, OntoLeft(Point));
	}

	double Distance(const FJoints& Joints, const FShape& Shape, const FVector& Point)
	{
		const FVector At = OntoLeft(Point);
		double Distance = Join(Trunk(Joints, Shape, At), Leg(Joints, Shape, At), 3.0);
		Distance = Join(Distance, Join(Arm(Joints, Shape, At), Hand(Joints, Shape, At), 1.2), 3.5);

		return Join(Distance, HeadForm::Distance(Shape.Head, Point - HeadOrigin(Joints)), 2.5);
	}
}
