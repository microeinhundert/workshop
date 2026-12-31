#include "Effects/ConfettiMemory.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * How far apart two moments a shot fired at still are one shot, seconds: more than a sum of frames rounds.
		 */
		constexpr double SameShotSeconds = 0.01;

		/**
		 * How far the show moves between two frames at most, seconds: a longer way is a jump.
		 */
		constexpr double LongestFrameSeconds = 0.5;
	}

	void FConfettiMemory::Follow(const FConfettiState& Cannons, const double ShowSeconds, const FDeviceSeconds DeviceSeconds)
	{
		TakenAt = ShowSeconds;

		if (!Cannons.Shot.bHasFired || Cannons.Shot.SinceFiredSeconds < 0.0)
		{
			bHasStartedOver = FiredAt.IsSet();
			return;
		}

		const double Moment = ShowSeconds - Cannons.Shot.SinceFiredSeconds;

		if (FiredAt && !bHasStartedOver && FMath::Abs(Moment - FiredAtMoment) < SameShotSeconds)
		{
			return;
		}

		EarlierAt = FiredAt;
		FiredAt = DeviceSeconds - Cannons.Shot.SinceFiredSeconds;
		FiredAtMoment = Moment;
		OpenSeconds = Cannons.Shot.DurationSeconds;
		bHasStartedOver = false;
	}

	bool FConfettiMemory::IsJump(const double ShowSeconds, const double LengthSeconds) const
	{
		const double Way = FMath::Abs(ShowSeconds - TakenAt);
		return FMath::Min(Way, LengthSeconds - Way) > LongestFrameSeconds;
	}

	void FConfettiMemory::Clear()
	{
		*this = FConfettiMemory();
	}

	FConfettiState FConfettiMemory::Shown(FConfettiState Cannons, const FDeviceSeconds DeviceSeconds) const
	{
		/**
		 * A shot that fired at a reading of the clock, none where none did.
		 */
		const auto ShotAt = [this, DeviceSeconds](const TOptional<FDeviceSeconds>& At) {
			return At ? FDeviceShot{.bHasFired = true, .SinceFiredSeconds = DeviceSeconds - *At, .DurationSeconds = OpenSeconds} : FDeviceShot();
		};
		Cannons.Shot = ShotAt(FiredAt);
		Cannons.Earlier = ShotAt(EarlierAt);
		return Cannons;
	}
}
