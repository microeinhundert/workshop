#include "FixtureAim.h"

#include "Mechanics.h"
#include "StageSpace.h"

namespace Perihelion::FixtureAim
{
	FQuat BaseRotation(const EMounting Mounting, const double CarrierTilt)
	{
		const double Turn = CarrierTilt + (Mounting == EMounting::Hung ? 180.0 : 0.0);

		return StageSpace::PlanTurn(FVector::ZAxisVector, Turn);
	}

	FVector Direction(const EMounting Mounting, const double CarrierTilt, const FPanTilt& PanTilt)
	{
		return HeadRotation(Mounting, CarrierTilt, PanTilt).RotateVector(FVector::YAxisVector);
	}

	FPanTilt PanTiltFor(const EMounting Mounting, const double CarrierTilt, const FVector& Direction, const double PanHome)
	{
		checkf(FMath::Abs(PanHome) <= FurthestPanHome, TEXT("A pan's home of %.1f degrees leaves aims outside the head's travel."), PanHome);

		const FVector InBase = BaseRotation(Mounting, CarrierTilt).UnrotateVector(Direction.GetSafeNormal());
		const double Across = FMath::Sqrt(InBase.X * InBase.X + InBase.Z * InBase.Z);

		FPanTilt PanTilt;
		PanTilt.Pan = Across > UE_DOUBLE_SMALL_NUMBER ? Mechanics::NearestTurn(FMath::RadiansToDegrees(FMath::Atan2(InBase.X, InBase.Z)), 360.0, PanHome) : PanHome;
		PanTilt.Tilt = FMath::RadiansToDegrees(FMath::Atan2(Across, InBase.Y));

		return PanTilt;
	}

	FQuat YokeRotation(const EMounting Mounting, const double CarrierTilt, const double Pan)
	{
		return BaseRotation(Mounting, CarrierTilt) * StageSpace::PlanTurn(FVector::YAxisVector, Pan);
	}

	FQuat HeadRotation(const EMounting Mounting, const double CarrierTilt, const FPanTilt& PanTilt)
	{
		return YokeRotation(Mounting, CarrierTilt, PanTilt.Pan) * StageSpace::PlanTurn(FVector::XAxisVector, PanTilt.Tilt);
	}
}
