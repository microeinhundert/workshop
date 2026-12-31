#pragma once

#include "CoreMinimal.h"

#include "EffectDevices.h"
#include "ShowFrame.h"
#include "Stage/ShowMoment.h"

namespace Perihelion
{
	/**
	 * A device's firings since the show's start: when its latest shot fired on the devices' clock
	 * (`FShowFrame::DeviceSeconds`), and how long its valve stood open in the shots before it. What a device
	 * can still do may hang on them (a CO2 tank's pressure, a spark machine's charge, a flame unit's cycle).
	 */
	struct FDeviceFirings
	{
		/**
		 * When the latest shot fired, on the devices' clock; nothing while the device has not fired.
		 */
		FDeviceSeconds LatestFiredAt;

		/**
		 * The seconds the valve stood open in the shots before the latest.
		 */
		double EarlierOnSeconds = 0.0;

		/**
		 * When the shot before the latest fired, on the devices' clock.
		 */
		FDeviceSeconds BeforeFiredAt;

		/**
		 * The seconds the valve stood open for it; 0 where there was none.
		 */
		double BeforeOnSeconds = 0.0;

		/**
		 * The shot before the latest at a reading of the devices' clock: none where there was none.
		 */
		FDeviceShot BeforeAt(FDeviceSeconds DeviceSeconds) const;

		/**
		 * The seconds the valve has stood open since the show's start at a reading of
		 * the devices' clock: the earlier shots' time and the latest shot's so far.
		 */
		double OnSecondsAt(const FDeviceShot& Latest, FDeviceSeconds DeviceSeconds) const;
	};

	/**
	 * What the effect devices fired since the show's start, on their own clock. While the show runs, the record is
	 * what the show fires up to its moment, so one moment has one record however it was reached. While it stands
	 * the record is carried on, so a cue the desk fires in its hold starts there while the shots before it burn on.
	 */
	class FDeviceHistory
	{
	public:
		/**
		 * The devices as the show has them at a moment of it, seconds.
		 */
		using FDevicesAt = TFunctionRef<FEffectDevicesState(double Seconds)>;

		/**
		 * Takes the devices as the show has them at a moment it ran on to or still stands at, and a reading of the
		 * devices' clock then. Of the show before the moment it asks no more than it has not taken yet. A shot as old
		 * as it was taken burns on, though the show ran on: the desk asked for it by its age (`FEffectCue::Elapsed`).
		 */
		void Follow(const FEffectDevicesState& Devices, const FShowMoment& Moment, FDeviceSeconds DeviceSeconds, const FDevicesAt& DevicesAt);

		/**
		 * Takes the devices at a moment as `Follow` does, whatever was taken before: after a
		 * jump, or once the show itself may have changed. It asks for every shot up to there.
		 */
		void Rebuild(const FEffectDevicesState& Devices, const FShowMoment& Moment, FDeviceSeconds DeviceSeconds, const FDevicesAt& DevicesAt);

		/**
		 * The devices as they were last taken.
		 */
		const FEffectDevicesState& Latest() const;

		/**
		 * The devices with each shot last taken aged to a reading of the devices' clock, and the burst
		 * before each smoke machine's latest beside it. A shot that was not taken yet stays as it is.
		 */
		FEffectDevicesState Shown(FEffectDevicesState Devices, FDeviceSeconds DeviceSeconds) const;

		/**
		 * The firings of the device at a place in `EffectDevices::ShotsOf`'s order.
		 */
		const FDeviceFirings& FiringsOf(int32 Shot) const;

	private:
		/**
		 * The devices as they were last taken.
		 */
		FEffectDevicesState Taken;

		/**
		 * The moment they were taken at (`FShowMoment::Position`), seconds; none before the first.
		 */
		TOptional<double> TakenPosition;

		/**
		 * The devices' clock then.
		 */
		FDeviceSeconds TakenAt;

		/**
		 * Each device's firings up to then, in `EffectDevices::ShotsOf`'s order.
		 */
		TStaticArray<FDeviceFirings, EffectDevices::ShotCount> Firings;
	};
}
