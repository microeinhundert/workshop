#include "FixtureAim.h"

namespace Perihelion::FixtureAim
{
	FQuat BaseRotation(const EMounting Mounting, const double CarrierTilt)
	{
		const double Turn = CarrierTilt + (Mounting == EMounting::Hung ? 180.0 : 0.0);

		return FQuat(FVector::ZAxisVector, FMath::DegreesToRadians(Turn));
	}

	FVector Direction(const EMounting Mounting, const double CarrierTilt, const FPanTilt& PanTilt)
	{
		return HeadRotation(Mounting, CarrierTilt, PanTilt).RotateVector(FVector::YAxisVector);
	}

	FPanTilt PanTiltFor(const EMounting Mounting, const double CarrierTilt, const FVector& Direction)
	{
		const FVector InBase = BaseRotation(Mounting, CarrierTilt).UnrotateVector(Direction.GetSafeNormal());
		const double Across = FMath::Sqrt(InBase.X * InBase.X + InBase.Z * InBase.Z);

		FPanTilt PanTilt;
		PanTilt.Pan = Across > UE_DOUBLE_SMALL_NUMBER ? FMath::RadiansToDegrees(FMath::Atan2(InBase.X, InBase.Z)) : 0.0;
		PanTilt.Tilt = FMath::RadiansToDegrees(FMath::Atan2(Across, InBase.Y));

		return PanTilt;
	}

	FQuat YokeRotation(const EMounting Mounting, const double CarrierTilt, const double Pan)
	{
		return BaseRotation(Mounting, CarrierTilt) * FQuat(FVector::YAxisVector, FMath::DegreesToRadians(Pan));
	}

	FQuat HeadRotation(const EMounting Mounting, const double CarrierTilt, const FPanTilt& PanTilt)
	{
		return YokeRotation(Mounting, CarrierTilt, PanTilt.Pan) * FQuat(FVector::XAxisVector, FMath::DegreesToRadians(PanTilt.Tilt));
	}
}
