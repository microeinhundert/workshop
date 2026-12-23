#include "Crowd/People/HeadForm.h"

#include "Crowd/People/FormShapes.h"

namespace Perihelion::HeadForm
{
	using namespace FormShapes;

	namespace
	{
		/**
		 * Where the eye's inner corner lies across the face, centimetres.
		 */
		constexpr double InnerCorner = 1.74;

		/**
		 * Where its outer corner does.
		 */
		constexpr double OuterCorner = 4.52;

		/**
		 * A margin's height at a share of the way from the inner corner to the outer.
		 */
		double MarginHeight(const double Share, const bool bIsUpper)
		{
			const double Corners = FMath::Lerp(-0.34, -0.08, Share);

			return Corners + (bIsUpper ? 0.54 * FMath::Pow(FMath::Sin(UE_DOUBLE_PI * FMath::Pow(Share, 0.86)), 0.8) : -0.36 * FMath::Pow(FMath::Sin(UE_DOUBLE_PI * FMath::Pow(Share, 1.15)), 0.85));
		}

		/**
		 * How far inside the opening between the lids a point seen from before the face lies, centimetres; negative
		 * outside it.
		 */
		double InOpening(const FVector& Point)
		{
			const double Share = (Point.X - InnerCorner) / (OuterCorner - InnerCorner);

			if (Share <= 0.0 || Share >= 1.0)
			{
				const double Corner = Share <= 0.0 ? InnerCorner : OuterCorner;

				return -FMath::Sqrt(FMath::Square(Point.X - Corner) + FMath::Square(Point.Z - MarginHeight(Share <= 0.0 ? 0.0 : 1.0, true)));
			}

			return FMath::Min(MarginHeight(Share, true) - Point.Z, Point.Z - MarginHeight(Share, false));
		}

		/**
		 * The skull: the cranium, the forehead before it and the bulge of the back of the head, flattened at the
		 * temples.
		 */
		double Skull(const FShape& Shape, const FVector& Point)
		{
			double Distance = Ellipsoid(Point, FVector(0.0, -0.9, 2.5), FVector(7.45 * Shape.Breadth, 9.3 * Shape.Length, 9.0));
			Distance = Join(Distance, Ellipsoid(Point, FVector(0.0, 2.6, 3.4), FVector(6.2 * Shape.Breadth, 6.6 * Shape.Length, 6.4)), 2.0);
			Distance = Join(Distance, Ellipsoid(Point, FVector(0.0, -4.6, 0.6), FVector(6.6 * Shape.Breadth, 5.6 * Shape.Length, 5.6)), 2.0);

			return Hollow(Distance, Ellipsoid(Point, FVector(10.6 * Shape.Breadth, 5.6, 2.4), FVector(3.0, 4.2, 4.4)), 3.4);
		}

		/**
		 * The mass of the face onto the skull: its middle, the jaw from its corner to the chin, the cheeks and their
		 * bones, the ridge of the brows.
		 */
		double FaceMass(const FShape& Shape, const FVector& Point, double Distance)
		{
			Distance = Join(Distance, Ellipsoid(Point, FVector(0.0, 2.9, -3.0), FVector(5.9 * Shape.Breadth, 5.7, 6.2)), 2.0);
			Distance = Join(Distance, Ellipsoid(Point, FVector(0.0, 3.0, -6.6), FVector(4.7 * Shape.Jaw, 5.0, 4.3)), 1.6);

			const FVector Corner(4.25 * Shape.Jaw, 0.5, -7.2);
			Distance = Join(Distance, Limb(Point, FVector(6.0 * Shape.Breadth, 0.6, -1.2), Corner, 1.0, 1.15), 1.6);
			Distance = Join(Distance, Limb(Point, Corner, FVector(0.9, 6.7, -10.0), 1.15, 0.95 + 0.3 * Shape.Chin), 2.8);
			Distance = Join(Distance, Ellipsoid(Point, FVector(0.0, 7.1, -9.9), FVector(2.2 * Shape.Chin, 1.2 + 0.4 * Shape.Chin, 1.2 + 0.3 * Shape.Chin)), 3.0);
			Distance = Join(Distance, Ellipsoid(Point, FVector(3.1 * Shape.Breadth, 4.6, -5.3), FVector(2.6, 2.9, 3.4) * Shape.Fullness), 3.0);
			Distance = Join(Distance, Ellipsoid(Point, FVector(4.3 * Shape.Breadth, 5.6, -2.4), FVector(1.8, 2.1, 1.4) * Shape.Cheekbones), 2.8);
			Distance = Join(Distance, Limb(Point, FVector(5.0 * Shape.Breadth, 4.6, -1.9), FVector(6.25 * Shape.Breadth, 1.0, -1.2), 0.75, 0.65), 2.2);

			return Join(Distance, Limb(Point, FVector(1.0, 8.35, 1.75), FVector(4.3, 6.5, 1.8), 0.75 * Shape.Brow, 0.4 * Shape.Brow), 2.6);
		}

		/**
		 * The eyes into the face: the socket, the lids over the ball with the upper one's fold, the opening between
		 * them down to the ball, and the pink corner by the nose.
		 */
		double Eyes(const FShape& Shape, const FVector& Point, double Distance)
		{
			Distance = Hollow(Distance, Ellipsoid(Point, FVector(3.05, 9.45, 0.0), FVector(1.85, 1.75, 1.15)), 1.5);
			Distance = Join(Distance, Ellipsoid(Point, EyeCentre, FVector(1.46, 1.42, 1.3)), 0.4);
			Distance = Join(Distance, Limb(Point, FVector(1.95, 8.05, 1.15), FVector(4.4, 7.0, 0.9), 0.24, 0.26 + 0.06 * Shape.Folds), 0.9);
			// The crease over the lid, and the soft line under the lower one.
			Distance += 0.07 * Bump(Point.Z - 0.62 + 0.28 * FMath::Square((Point.X - 3.1) / 1.4), 0.1) * FMath::SmoothStep(7.2, 7.9, Point.Y) * Bump(Point.X - 3.15, 1.5);
			Distance += 0.05 * Shape.Folds * Bump(Point.Z + 1.35 - 0.1 * (Point.X - 3.0), 0.16) * FMath::SmoothStep(6.6, 7.4, Point.Y) * Bump(Point.X - 2.9, 1.1);

			const double Opening = FMath::Max(-InOpening(Point), EyeCentre.Y - 0.2 - Point.Y);
			Distance = Hollow(Distance, Opening, 0.09);

			return FMath::Min(Distance, Ellipsoid(Point, FVector(1.86, 7.72, -0.3), FVector(0.24, 0.3, 0.17)));
		}

		/**
		 * The nose onto the face: its bridge, tip, flanks and wings, the nostrils hollowed from below once it has grown
		 * onto the lip, so none of the lip's flesh fills them.
		 */
		double Nose(const FShape& Shape, const FVector& Point, const double Face)
		{
			// The flanks, the wings and the nostrils follow a longer tip by a part of its way.
			const double Longer = 1.5 * (Shape.Nose - 1.0);
			const double Tip = 10.9 + Longer;
			double Distance = Limb(Point, FVector(0.0, 8.5, 0.6), FVector(0.0, Tip - 0.75, -3.6), 0.55, 0.62 * Shape.NoseBreadth);
			Distance = Join(Distance, Ball(Point, FVector(0.0, Tip - 0.75, -4.0), 0.86 * Shape.NoseBreadth), 0.6);
			Distance = Join(Distance, Limb(Point, FVector(0.5, 8.1, -0.4), FVector(1.1 * Shape.NoseBreadth, 8.7 + 0.6 * Longer, -4.1), 0.7, 0.75), 0.9);
			Distance = Join(Distance, Ellipsoid(Point, FVector(0.0, 9.0 + 0.55 * Longer, -3.2), FVector(1.0 * Shape.NoseBreadth, 1.3 + 0.5 * FMath::Max(0.0, Longer), 1.7)), 0.7);
			Distance = Join(Distance, Ellipsoid(Point, FVector(1.22 * Shape.NoseBreadth, 8.7 + 0.55 * Longer, -4.3), FVector(0.6, 1.05, 0.68)), 0.75);

			const double Nostril = Ellipsoid(Point, FVector(0.7 * Shape.NoseBreadth, 9.15 + 0.6 * Longer, -5.05), FVector(0.31, 0.55, 0.38));

			return Hollow(Join(Face, Distance, 0.75), Nostril, 0.3);
		}

		/**
		 * The mouth into the face: the muzzle, both lips and the line between them, the hollow under the lower lip, the
		 * groove under the nose and the fold beside the mouth.
		 */
		double Mouth(const FShape& Shape, const FVector& Point, double Distance)
		{
			Distance = Join(Distance, Ellipsoid(Point, FVector(0.0, 5.9, -6.7), FVector(3.1, 2.9, 2.5)), 1.2);

			double Upper = Limb(Point, FVector(0.42, 8.62, -6.5), FVector(2.35, 7.25, -6.92), 0.42 * Shape.Lips, 0.1);
			Upper = Join(Upper, Ball(Point, FVector(0.0, 8.68, -6.66), 0.36 * Shape.Lips), 0.5);
			const double Fullness = FMath::Sqrt(Shape.Lips);
			const double Lower = Join(Ellipsoid(Point, FVector(0.0, 7.95, -7.35), FVector(2.1, 0.9 * Fullness, 0.5 * Fullness)), Ellipsoid(Point, FVector(0.55, 8.15, -7.42), FVector(0.95, 0.75, 0.5) * Fullness), 0.6);
			Distance = Join(Distance, FMath::Min(Upper, Lower), 0.4);

			const double Front = FMath::SmoothStep(6.0, 7.5, Point.Y);
			const double Line = -6.9 - 0.06 * FMath::Cos(1.9 * Point.X);
			Distance += 0.17 * Bump(Point.Z - Line, 0.17) * Bump(FMath::Max(Point.X - 2.2, 0.0), 0.3) * Front;
			Distance += 0.22 * Bump(Point.Z + 8.6, 0.55) * Bump(Point.X, 1.6) * FMath::SmoothStep(5.0, 7.0, Point.Y);
			Distance += 0.09 * Bump(Point.Z + 5.7, 0.6) * Bump(Point.X, 0.28) * Front;

			return Distance + 0.07 * Shape.Folds * Bump(Limb(Point, FVector(1.95, 8.2, -4.3), FVector(3.15, 6.9, -7.1), 0.0, 0.0), 0.45);
		}

		/**
		 * The neck: its column leaning forward up to the skull, the muscle from behind the ear to the breastbone, the
		 * two that carry the head from behind with the furrow of the nape between them, and the larynx.
		 */
		double Neck(const FShape& Shape, const FVector& Point)
		{
			double Distance = Ellipsoid(FVector(Point.X, Point.Y + 2.2 + 0.16 * (-6.0 - Point.Z), 0.0), FVector::ZeroVector, FVector(5.5 * Shape.Neck, 5.9 * Shape.Neck, 1000.0));
			Distance = Within(Distance, Point.Z + 0.5, 3.0);
			Distance = Within(Distance, -Point.Z - 22.0, 1.0);
			Distance = Join(Distance, Limb(Point, FVector(5.7 * Shape.Neck, -1.6, -4.2), FVector(1.5, 1.2 - 2.2 * (1.0 - Shape.Neck), -19.5), 1.1 * Shape.Neck, 0.7 * Shape.Neck), 2.8);
			Distance = Join(Distance, Limb(Point, FVector(2.0 * Shape.Neck, -6.4, -3.0), FVector(3.4 * Shape.Neck, -7.4, -17.0), 1.7 * Shape.Neck, 2.5 * Shape.Neck), 3.0);

			return Join(Distance, Ellipsoid(Point, FVector(0.0, 1.3, -12.6), FVector(1.7, 1.7, 2.2) * Shape.Larynx), 2.4);
		}

		/**
		 * A point folded onto the person's left, the middle line rounded so nothing joined off it leaves a crease on
		 * it, and the face below the eyes drawn out to the shape's length, the neck in its place.
		 */
		FVector OntoLeft(const FShape& Shape, const FVector& Point)
		{
			const double OnNeck = 1.0 - FMath::SmoothStep(-16.0, -10.0, Point.Z);

			return FVector(FMath::Sqrt(Point.X * Point.X + 0.09), Point.Y, Point.Z < 0.0 ? Point.Z / FMath::Lerp(Shape.FaceLength, 1.0, OnNeck) : Point.Z);
		}

		/**
		 * The left ear, a point already folded onto it: the shell in its own frame, standing off the head and leaning
		 * back, with its rim, the ridge inside it, the bowl, the cartilage before the canal and the lobe.
		 */
		double Ear(const FShape& Shape, const FVector& Point)
		{
			const FVector Out = FQuat(FVector::ZAxisVector, FMath::DegreesToRadians(-24.0 * Shape.Ears)).RotateVector(Point - FVector(7.35 * Shape.Breadth, -0.9, -1.4));
			const FVector At = FQuat(FVector::XAxisVector, FMath::DegreesToRadians(-14.0)).RotateVector(Out);
			const double Bound = Ellipsoid(At, FVector(0.3, 0.0, 0.0), FVector(1.6, 2.6, 3.9));

			if (Bound > 1.5)
			{
				return Bound;
			}

			double Distance = Ellipsoid(FVector(At.X, At.Y / (1.0 + 0.053 * At.Z), At.Z), FVector(0.15, -0.35, 0.0), FVector(0.42, 1.75, 3.1));
			double Rim = Limb(At, FVector(0.42, 1.2, 1.0), FVector(0.1, 0.35, 0.15), 0.26, 0.2);
			FVector Last = FVector::ZeroVector;

			for (int32 Step = 0; Step <= 12; ++Step)
			{
				const double Angle = FMath::DegreesToRadians(20.0 + 18.5 * Step);
				const FVector Next(0.42, 1.62 * FMath::Cos(Angle) * (1.0 + 0.16 * FMath::Sin(Angle)) - 0.35, 2.85 * FMath::Sin(Angle));
				Rim = Step > 0 ? FMath::Min(Rim, Limb(At, Last, Next, 0.27, 0.27)) : Rim;
				Last = Next;
			}

			Distance = Join(Distance, Rim, 0.28);
			Distance = Join(Distance, Limb(At, FVector(0.42, -0.75, 1.7), FVector(0.5, -1.0, -0.4), 0.3, 0.32), 0.3);
			Distance = Join(Distance, Limb(At, FVector(0.5, -1.0, -0.4), FVector(0.45, 0.0, -1.6), 0.32, 0.36), 0.3);
			Distance = Hollow(Distance, Ellipsoid(At, FVector(0.75, 0.15, -0.35), FVector(0.75, 0.85, 1.05)), 0.25);
			Distance = Join(Distance, Ellipsoid(At, FVector(0.3, 1.25, -0.6), FVector(0.38, 0.42, 0.6)), 0.3);

			return Join(Distance, Ellipsoid(At, FVector(0.2, 0.2, -2.75), FVector(0.36, 0.85, 0.85)), 0.4);
		}
	}

	double Distance(const FShape& Shape, const FVector& Point)
	{
		const FVector At = OntoLeft(Shape, Point);
		double Distance = FaceMass(Shape, At, Skull(Shape, At));
		Distance = Eyes(Shape, At, Distance);
		Distance = Nose(Shape, At, Distance);
		Distance = Mouth(Shape, At, Distance);
		Distance = Join(Distance, Neck(Shape, At), 1.7);

		return Join(Distance, Ear(Shape, At), 0.35);
	}

	FVector UpperMargin(const double Share)
	{
		const double X = FMath::Lerp(InnerCorner, OuterCorner, Share);
		const double Z = MarginHeight(Share, true);

		return FVector(X, EyeCentre.Y + FMath::Sqrt(FMath::Max(0.0, FMath::Square(1.4) - FMath::Square(X - EyeCentre.X) - FMath::Square(Z - EyeCentre.Z))), Z);
	}

	FVector LowerMargin(const double Share)
	{
		const double X = FMath::Lerp(InnerCorner, OuterCorner, Share);
		const double Z = MarginHeight(Share, false);

		return FVector(X, EyeCentre.Y + FMath::Sqrt(FMath::Max(0.0, FMath::Square(1.38) - FMath::Square(X - EyeCentre.X) - FMath::Square(Z - EyeCentre.Z))), Z);
	}

	double LidShare(const FVector& Point)
	{
		const FVector At(FMath::Abs(Point.X), Point.Y, Point.Z);
		const double Share = FMath::Clamp((At.X - InnerCorner) / (OuterCorner - InnerCorner), 0.0, 1.0);
		const double Middle = 0.5 * (MarginHeight(Share, true) + MarginHeight(Share, false));
		const double Up = 1.0 - FMath::SmoothStep(MarginHeight(Share, true) + 0.12, 1.15, At.Z);
		const double OnBall = 1.0 - FMath::SmoothStep(1.6, 2.0, FVector::Distance(At, EyeCentre));

		return At.Z > Middle && At.Y > EyeCentre.Y ? Up * OnBall * FMath::Sqrt(FMath::Clamp(4.0 * Share * (1.0 - Share), 0.0, 1.0)) : 0.0;
	}

	double JawShare(const FVector& Point)
	{
		// Below a line from the mouth's back to the ear, and before the neck; softly toward the mouth's corners, where
		// the lips stay together.
		const double Under =
			FMath::SmoothStep(0.0, 1.0, (-6.95 - 0.42 * FMath::Max(0.0, 7.0 - Point.Y) - Point.Z + 0.1) / FMath::Lerp(FMath::Lerp(0.18, 1.6, FMath::SmoothStep(1.1, 2.6, FMath::Abs(Point.X))), 3.2, FMath::Clamp((8.0 - Point.Y) / 6.0, 0.0, 1.0)));
		const double Before = FMath::SmoothStep(-1.5, 3.0, Point.Y + 0.35 * (Point.Z + 11.0));

		return Under * Before * FMath::SmoothStep(-15.0, -11.5, Point.Z);
	}

	double EarDistance(const FShape& Shape, const FVector& Point)
	{
		return Ear(Shape, OntoLeft(Shape, Point));
	}

	double LipShare(const FVector& Point)
	{
		const double Across = FMath::Min(FMath::Abs(Point.X) / 2.45, 1.2);
		// The upper lip's bow dips in the middle; both margins run together in the corners.
		const double Top = FMath::Lerp(-6.08 - 0.1 * Bump(Point.X, 0.35), -6.85, Across * Across);
		const double Bottom = FMath::Lerp(-7.95, -7.0, FMath::Pow(Across, 2.4));
		const double In = FMath::Min3(Top - Point.Z, Point.Z - Bottom, 1.6 * (1.0 - Across));

		return FMath::SmoothStep(-0.06, 0.1, In) * FMath::SmoothStep(6.4, 7.2, Point.Y);
	}

	double MouthShare(const FVector& Point)
	{
		return (1.0 - FMath::SmoothStep(0.05, 0.15, FMath::Abs(Point.Z + 6.94))) * (1.0 - FMath::SmoothStep(1.9, 2.3, FMath::Abs(Point.X))) * FMath::SmoothStep(6.4, 7.2, Point.Y);
	}

	double BeardShare(const FVector& Point)
	{
		const double Across = FMath::Abs(Point.X);
		// The cheeks' edge runs from before the ear down to beside the mouth.
		const double Edge = 0.6 - 0.86 * FMath::Max(0.0, Point.Y - 2.0);
		const double Cheek = FMath::SmoothStep(-0.4, 1.2, Edge - Point.Z) * FMath::SmoothStep(0.4, 1.4, Point.Y + 0.1 * (Point.Z + 8.0));
		const double Lip = FMath::SmoothStep(-6.4, -6.2, Point.Z) * (1.0 - FMath::SmoothStep(-5.5, -5.1, Point.Z)) * (1.0 - FMath::SmoothStep(2.2, 2.9, Across)) * FMath::SmoothStep(6.6, 7.4, Point.Y);
		const double Throat = FMath::SmoothStep(-14.0, -11.6, Point.Z);

		return FMath::Max(Cheek * Throat, Lip) * (1.0 - LipShare(Point)) * (1.0 - 0.5 * Bump(Across - 1.5, 0.45) * Bump(Point.Z + 8.3, 0.5));
	}

	double BrowShare(const FVector& Point)
	{
		const double Share = (FMath::Abs(Point.X) - Brow(0.0).X) / (Brow(1.0).X - Brow(0.0).X);
		const double Thickness = 0.32 * (1.0 - 0.6 * FMath::SmoothStep(0.5, 1.0, Share));

		return Bump(Point.Z - Brow(FMath::Clamp(Share, 0.0, 1.0)).Z, Thickness) * FMath::SmoothStep(-0.06, 0.08, Share) * (1.0 - FMath::SmoothStep(0.92, 1.05, Share)) * FMath::SmoothStep(4.0, 6.0, Point.Y);
	}

	double FlushShare(const FVector& Point)
	{
		const FVector At(FMath::Abs(Point.X), Point.Y, Point.Z);
		const double Cheek = Bump(FVector::Distance(At, FVector(4.3, 6.6, -3.2)), 2.3);
		const double Tip = Bump(FVector::Distance(At, FVector(0.3, 10.6, -4.2)), 1.3);
		const double Shell = Bump(FVector::Distance(At, FVector(8.2, -1.4, -1.0)), 2.6);
		const double Chin = 0.5 * Bump(FVector::Distance(At, FVector(0.0, 8.4, -10.0)), 1.5);

		return FMath::Clamp(FMath::Max3(Cheek, Tip, FMath::Max(Shell, Chin)), 0.0, 1.0);
	}

	FVector Brow(const double Share)
	{
		return FVector(FMath::Lerp(1.35, 4.85, Share), 12.0, 1.5 + 0.36 * FMath::Sin(UE_DOUBLE_PI * FMath::Pow(Share, 1.5)) - 0.3 * Share);
	}

	double ScalpDepth(const FVector& Point, const double Receding)
	{
		// Places along the head with the hairline's height there: from the nape round behind the ear, over it, down the
		// sideburn before it, up the temple and to the forehead.
		constexpr double Line[][2] = {{-9.5, -6.2}, {-6.0, -5.6}, {-3.2, -2.6}, {-1.6, 1.6}, {0.8, 1.7}, {1.6, -1.8}, {2.9, -1.6}, {4.0, 2.2}, {6.0, 4.6}, {8.2, 6.0}, {9.6, 6.4}};
		double Height = Line[0][1];

		for (int32 Place = 1; Place < UE_ARRAY_COUNT(Line) && Point.Y > Line[Place - 1][0]; ++Place)
		{
			const double Share = FMath::Clamp((Point.Y - Line[Place - 1][0]) / (Line[Place][0] - Line[Place - 1][0]), 0.0, 1.0);
			Height = FMath::Lerp(Line[Place - 1][1], Line[Place][1], Share);
		}

		return Point.Z - Height - Receding * FMath::SmoothStep(3.0, 7.0, Point.Y);
	}
}
