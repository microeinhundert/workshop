#include "Crowd/People/PersonMeasures.h"

#include "Crowd/People/FormShapes.h"
#include "Crowd/People/PersonSkeleton.h"

namespace Perihelion
{
	using namespace FormShapes;

	namespace
	{
		/**
		 * How far off the arm the widest sleeve starts, centimetres: the cloth hangs wider by its own slack.
		 */
		constexpr double SleeveEase = 0.6;
	}

	FPersonMeasures::FPersonMeasures(const FPersonDesign& InDesign, const BodyForm::FJoints& InJoints)
		: Design(InDesign), Joints(InJoints), Origin(BodyForm::HeadOrigin(InJoints)), Down((InJoints.Elbow - InJoints.Shoulder).GetSafeNormal()), Out((InJoints.Wrist - InJoints.Elbow).GetSafeNormal())
	{
	}

	FVector FPersonMeasures::Left(const FVector& Point)
	{
		return FVector(FMath::Abs(Point.X), Point.Y, Point.Z);
	}

	double FPersonMeasures::PastWrist(const FVector& Point) const
	{
		return FVector::DotProduct(Left(Point) - Joints.Wrist, Out) + 2.0;
	}

	double FPersonMeasures::SkinDistance(const FVector& Point) const
	{
		return BodyForm::Distance(Joints, Design.Shape, Point);
	}

	double FPersonMeasures::ClothedDistance(const FVector& Point) const
	{
		double Trunk = BodyForm::TrunkDistance(Joints, Design.Shape, Point);

		if (Design.Shape.Feminine > 0.5)
		{
			// Cloth falls straight from the bust to the belly and leaves the hollow between them empty.
			const FVector Bust(7.0, 8.8, Joints.Shoulder.Z - 18.0);
			const FVector Belly(6.0, 7.4 + 14.0 * Design.Shape.Weight, Joints.Shoulder.Z - 40.0);
			Trunk = Join(Trunk, Limb(Left(Point), Bust, Belly, 6.2, 6.0), 3.0);
		}

		return Join(Trunk, BodyForm::ArmDistance(Joints, Design.Shape, Point) + FMath::Max(0.0, Ease() - SleeveEase), 4.0) - Ease();
	}

	double FPersonMeasures::Ease() const
	{
		switch (Design.Top)
		{
			case ETop::Hoodie:
				return 1.4;
			case ETop::Tank:
				return 0.4;
			default:
				return 0.6;
		}
	}

	double FPersonMeasures::OnArm(const FVector& Point) const
	{
		return 0.5 * (BodyForm::TrunkDistance(Joints, Design.Shape, Point) - BodyForm::ArmDistance(Joints, Design.Shape, Point));
	}

	double FPersonMeasures::Hem() const
	{
		switch (Design.Top)
		{
			case ETop::Tank:
				return 98.0;
			case ETop::Hoodie:
				return 94.0;
			default:
				return 92.0;
		}
	}

	double FPersonMeasures::TopCut(const FVector& Point) const
	{
		const FVector At = Left(Point);
		const double Easy = Design.Shape.Feminine > 0.5 ? 1.16 : 1.0;
		const double Opening = Design.Top == ETop::Hoodie ? 0.95 : Easy;
		double Collar = -Ellipsoid(At, FVector(0.0, 0.5, Origin.Z - 15.4), FVector(6.6, 7.0, 6.6) * Opening);
		const double AlongArm = FVector::DotProduct(At - Joints.Shoulder, Down);
		double Sleeve = -1000.0;

		switch (Design.Top)
		{
			case ETop::Tee:
				Sleeve = FMath::Min(AlongArm - (Design.Shape.Feminine > 0.5 ? 13.0 : 18.5), OnArm(At));
				break;
			case ETop::LongSleeve:
			case ETop::Hoodie:
				// As it hangs the sleeve slides two centimetres down, and has to end where the hand does not bend it.
				Sleeve = FMath::Min(PastWrist(At) + 1.6, OnArm(At));
				break;
			case ETop::Tank:
				// Straps over the shoulders: round the arm's root and a deeper collar.
				Sleeve = FMath::Max(-Ellipsoid(At, Joints.Shoulder + FVector(2.6, 0.0, -2.0), FVector(8.6, 14.0, 12.5)), FMath::Min(AlongArm - 3.0, OnArm(At)));
				Collar = FMath::Max(Collar, -Ellipsoid(At, FVector(0.0, 1.0, Origin.Z - 15.0), FVector(8.2, 12.5, 13.5)));
				break;
		}

		return FMath::Max3(Collar, Sleeve, Hem() - At.Z);
	}

	double FPersonMeasures::UnderTop(const FVector& Point) const
	{
		return Point.Z < Origin.Z + HeadForm::NeckCut ? FMath::Max(0.0, -TopCut(Point)) : 0.0;
	}

	double FPersonMeasures::InCuff(const FVector& Point) const
	{
		const bool bIsSleeved = Design.Top == ETop::LongSleeve || Design.Top == ETop::Hoodie;

		return bIsSleeved && OnArm(Left(Point)) > 0.0 ? 1.0 - FMath::SmoothStep(2.0, 3.8, PastWrist(Point)) : 0.0;
	}

	double FPersonMeasures::ArmHold(const FVector& Point) const
	{
		return FMath::SmoothStep(-1.7, 2.3, OnArm(Left(Point)));
	}

	bool FPersonMeasures::IsByArmhole(const FVector& Point) const
	{
		return Design.Top == ETop::Tank && Point.Z > Joints.Shoulder.Z - 17.0 && FMath::Abs(Point.X) > Joints.Shoulder.X - 7.5;
	}

	bool FPersonMeasures::IsHidden(const FVector& Point) const
	{
		// A cuff turns with the hand over it, a short sleeve with the arm that goes up and a strap with the trunk the
		// arm leaves, so the skin ends just inside.
		double Inside = 6.0;

		if (IsByArmhole(Point))
		{
			Inside = 1.0;
		}
		else if (PastWrist(Point) > -8.0)
		{
			Inside = 1.5;
		}
		else if (Point.Z > Joints.Shoulder.Z - 12.0)
		{
			Inside = 4.0;
		}

		const bool bIsUnderTop = UnderTop(Point) > Inside;
		const double LegHem = Design.bWearsShorts ? Joints.Knee.Z + 6.0 : Joints.Ankle.Z - 2.0;

		return bIsUnderTop || (Point.Z < Hem() + 6.0 && Point.Z > LegHem + 3.0 && FMath::Abs(Point.X) < 30.0) || Point.Z < Joints.Ankle.Z + 1.0;
	}

	float FPersonMeasures::Openness(const FVector& Point, const FVector& Normal) const
	{
		// Skin drawn back under the clothes is lit as the skin it was drawn from.
		const double Within = SkinDistance(Point);
		double Closed = 0.0;

		for (const double Reach : {0.35, 0.9, 2.2, 5.0})
		{
			Closed += FMath::Clamp((Reach + Within - SkinDistance(Point + Normal * Reach)) / Reach, 0.0, 1.0) * 0.36;
		}

		return static_cast<float>(FMath::Clamp(1.0 - Closed, 0.08, 1.0));
	}

	FPersonMark FPersonMeasures::SkinMark(const FVector& Point, const FVector& Normal) const
	{
		const FVector At = Point - Origin;
		const bool bIsHead = At.Z > HeadForm::NeckCut - 2.0 && FMath::Abs(At.X) < 12.0;
		// The skin under a brow's hairs is shaded as a beard's is; from farther off it is all that is left of it.
		const double Beard = bIsHead ? FMath::Max(HeadForm::BeardShare(At) * Design.Stubble, 0.9 * HeadForm::BrowShare(At)) : 0.0;
		const double Scalp = bIsHead && HeadForm::EarDistance(Design.Shape.Head, At) > 0.3 ? (Design.Hair.Locks > 0 ? 1.0 : 0.4) * FMath::SmoothStep(-0.35, 0.9, HeadForm::ScalpDepth(At, Design.Hair.Receding)) : 0.0;
		const double OfHands = PastWrist(Point) > 8.0 ? 0.6 : 0.0;
		const double Flush = bIsHead ? HeadForm::FlushShare(At) : OfHands;

		return {.Shares = FVector4f(static_cast<float>(Flush), static_cast<float>(Beard), static_cast<float>(bIsHead ? HeadForm::LipShare(At) + HeadForm::MouthShare(At) : 0.0), static_cast<float>(Scalp)), .Open = Openness(Point, Normal)};
	}

	FBoneShares FPersonMeasures::HeadShares(const FVector& Point) const
	{
		const FVector At = Point - Origin;
		const double Skull = FMath::SmoothStep(-12.5, -5.0, At.Z + 0.9 * FMath::Clamp(At.Y, 0.0, 8.0));
		const double Jaw = Skull * HeadForm::JawShare(At);
		const double Lid = HeadForm::LidShare(At);
		FBoneShares Shares = {{TEXT("head"), static_cast<float>((Skull - Jaw) * (1.0 - Lid))}};

		if (Jaw > 0.0)
		{
			Shares.Emplace(PersonSkeleton::Jaw, static_cast<float>(Jaw));
		}

		if (Lid > 0.0)
		{
			Shares.Emplace(PersonSkeleton::Lids[At.X > 0.0 ? 0 : 1], static_cast<float>(Skull * Lid));
		}

		return Shares;
	}

	double FPersonMeasures::HatDistance(const FVector& Point) const
	{
		const double Over = HeadForm::Distance(Design.Shape.Head, FVector(Point.X, Point.Y, FMath::Max(Point.Z, 2.0)));

		switch (Design.Headwear)
		{
			case EHeadwear::Cap:
				return Within(Over - 1.05, 3.7 + 0.12 * Point.Y - Point.Z, 0.3);
			case EHeadwear::CapBackwards:
				return Within(Over - 1.05, 3.3 + 0.2 * Point.Y - Point.Z, 0.3);
			case EHeadwear::Beanie:
				return Within(Over - 1.0, 2.0 + 0.32 * Point.Y - Point.Z, 0.4);
			case EHeadwear::None:
			case EHeadwear::Headphones:
				break;
		}

		return 100.0;
	}

	double FPersonMeasures::TrousersDistance(const FVector& Point) const
	{
		const FVector At = Left(Point);
		const double Leg = BodyForm::LegDistance(Joints, Design.Shape, At) - 1.0;
		const FVector Knee = Joints.Knee;
		const FVector End = Joints.Ankle - FVector(0.0, 0.0, 4.0);
		double Cloth = Join(Leg, Limb(At, FMath::Lerp(Joints.Hip, Knee, 0.6), Knee, 8.0, 7.0), 2.0);
		double Edge = Joints.Knee.Z + 5.0;

		if (!Design.bWearsShorts)
		{
			Cloth = Join(Cloth, Limb(At, Knee, End, 6.9, 6.6), 1.5);
			Edge = 5.0;
		}

		Cloth = Join(Cloth, BodyForm::TrunkDistance(Joints, Design.Shape, At) - 0.8, 6.0);
		// Creases: rings where the cloth stacks at the ankle, bends behind the knee and pulls from the seat.
		const double Stack = Bump(At.Z - 11.0, 9.0) * 0.35 * FMath::Sin(1.25 * At.Z + 0.35 * At.Y + 0.9 * FMath::Sin(0.5 * At.X));
		const double Bent = Bump(At.Z - Knee.Z, 9.0) * Bump(At.Y + 6.0, 7.0) * 0.4 * FMath::Sin(1.05 * At.Z + 0.5 * At.X);
		const double Seat = Bump(At.Z - Joints.Hip.Z + 8.0, 12.0) * 0.22 * FMath::Sin(0.6 * At.Z - 0.8 * At.X);

		return Within(Within(Cloth + Stack + Bent + Seat, Edge - At.Z, 0.4), At.Z - 104.0, 0.5);
	}
}
