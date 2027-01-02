#include "Effects/LeftInAir.h"

#include "EffectDevices.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * A shot whose valve closes now, if it is still open.
		 */
		FDeviceShot Closed(FDeviceShot Shot)
		{
			Shot.DurationSeconds = FMath::Min(Shot.DurationSeconds, Shot.SinceFiredSeconds);

			return Shot;
		}

		/**
		 * A shot some seconds later, where there was one.
		 */
		FDeviceShot Later(FDeviceShot Shot, const double Seconds)
		{
			Shot.SinceFiredSeconds += Shot.bHasFired ? Seconds : 0.0;

			return Shot;
		}

		/**
		 * Lays the last two shots that were left behind those a device fired since, some seconds later.
		 */
		void LayBehind(const FDeviceShot& LeftShot, const FDeviceShot& LeftEarlier, const double Seconds, FDeviceShot& Shot, FDeviceShot& Earlier)
		{
			if (!Shot.bHasFired)
			{
				Shot = Later(LeftShot, Seconds);
				Earlier = Later(LeftEarlier, Seconds);
			}
			else if (!Earlier.bHasFired)
			{
				Earlier = Later(LeftShot, Seconds);
			}
		}
	}

	void FLeftInAir::Take(const FEffectDevicesState& Devices, const FDeviceSeconds DeviceSeconds)
	{
		Left = Devices;
		LeftAt = DeviceSeconds;

		for (FCo2JetState& Jet : Left->Co2Jets)
		{
			Jet.Shot = Closed(Jet.Shot);
		}

		for (FSmokeMachineState& Machine : Left->SmokeMachines)
		{
			Machine.Shot = Closed(Machine.Shot);
		}
	}

	void FLeftInAir::OnClockSet(const double By)
	{
		LeftAt += By;
	}

	void FLeftInAir::Clear()
	{
		Left.Reset();
	}

	FEffectDevicesState FLeftInAir::Shown(FEffectDevicesState Devices, const FDeviceSeconds DeviceSeconds) const
	{
		if (!Left)
		{
			return Devices;
		}

		const double Since = DeviceSeconds - LeftAt;

		for (int32 Jet = 0; Jet < JetCount; ++Jet)
		{
			FDeviceShot& Shot = Devices.Co2Jets[Jet].Shot;
			Shot = Shot.bHasFired ? Shot : Later(Left->Co2Jets[Jet].Shot, Since);
		}

		for (int32 Machine = 0; Machine < SmokeMachineCount; ++Machine)
		{
			const FSmokeMachineState& Before = Left->SmokeMachines[Machine];
			LayBehind(Before.Shot, Before.Earlier, Since, Devices.SmokeMachines[Machine].Shot, Devices.SmokeMachines[Machine].Earlier);
		}

		FConfettiState& Cannons = Devices.Confetti;
		Cannons.Pieces = Cannons.Shot.bHasFired ? Cannons.Pieces : Left->Confetti.Pieces;
		LayBehind(Left->Confetti.Shot, Left->Confetti.Earlier, Since, Cannons.Shot, Cannons.Earlier);

		return Devices;
	}
}
