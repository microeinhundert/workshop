#include "Effects/DeviceHistory.h"

namespace Perihelion
{
	namespace
	{
		using EffectDevices::ShotCount;

		/**
		 * How far before a shot's start the record looks for the shot before it, seconds.
		 */
		constexpr double ShotGapSeconds = 1e-6;

		/**
		 * How far apart two readings of the devices' clock still are
		 * one, seconds: more than a sum of frames rounds.
		 */
		constexpr double SameReadingSeconds = 0.001;

		/**
		 * The devices at moments of the show, each sampled once: the
		 * devices that fire together ask for the same moments.
		 */
		class FSampledShow
		{
		public:
			/**
			 * The show whose moments are asked for.
			 */
			explicit FSampledShow(const FDeviceHistory::FDevicesAt& InDevicesAt) : DevicesAt(InDevicesAt)
			{
			}

			/**
			 * The shot of the device at a place in `EffectDevices::ShotsOf`'s order at a moment of the show, seconds.
			 */
			FDeviceShot ShotAt(const int32 Shot, const double Seconds)
			{
				const FEffectDevicesState* Devices = Sampled.Find(Seconds);

				if (Devices == nullptr)
				{
					Devices = &Sampled.Add(Seconds, DevicesAt(Seconds));
				}

				return *EffectDevices::ShotsOf(*Devices)[Shot];
			}

		private:
			/**
			 * The show.
			 */
			FDeviceHistory::FDevicesAt DevicesAt;

			/**
			 * What it said, by the moment.
			 */
			TMap<double, FEffectDevicesState> Sampled;
		};

		/**
		 * The firings of the device at a place up to its latest shot at a moment of the show, seconds,
		 * read back from that shot: the one before a shot is the device's just before it started. They
		 * end at the show's start, or at the latest shot of what is known of the device already.
		 */
		FDeviceFirings FiringsUpTo(const FDeviceShot& Latest, const int32 Shot, const double Seconds, const FDeviceSeconds Clock, FSampledShow& Show, const FDeviceFirings* const Known)
		{
			FDeviceFirings Record{.LatestFiredAt = Clock - Latest.SinceFiredSeconds};
			double Start = Seconds - Latest.SinceFiredSeconds;
			bool bIsKnown = false;

			for (int32 Earlier = 0; !bIsKnown && Start - ShotGapSeconds >= 0.0; ++Earlier)
			{
				const FDeviceShot Before = Show.ShotAt(Shot, Start - ShotGapSeconds);

				// The desk can hold a shot's age (`FEffectCue::Elapsed`): as old
				// at any moment, it is one shot, with none before it.
				if (!Before.bHasFired || Before.SinceFiredSeconds == Latest.SinceFiredSeconds)
				{
					break;
				}

				const double BeforeStart = Start - ShotGapSeconds - Before.SinceFiredSeconds;
				const double OnSeconds = FMath::Min(Before.DurationSeconds, Start - BeforeStart);
				const FDeviceSeconds BeforeFiredAt = Clock - (Seconds - BeforeStart);

				if (Earlier == 0)
				{
					Record.BeforeFiredAt = BeforeFiredAt;
					Record.BeforeOnSeconds = OnSeconds;
				}

				bIsKnown = Known != nullptr && FMath::Abs(BeforeFiredAt - Known->LatestFiredAt) < SameReadingSeconds;
				Record.EarlierOnSeconds += OnSeconds + (bIsKnown ? Known->EarlierOnSeconds : 0.0);
				Start = BeforeStart;
			}

			return Record;
		}
	}

	FDeviceShot FDeviceFirings::BeforeAt(const FDeviceSeconds DeviceSeconds) const
	{
		return BeforeOnSeconds > 0.0 ? FDeviceShot{.bHasFired = true, .SinceFiredSeconds = DeviceSeconds - BeforeFiredAt, .DurationSeconds = BeforeOnSeconds} : FDeviceShot();
	}

	double FDeviceFirings::OnSecondsAt(const FDeviceShot& Latest, const FDeviceSeconds DeviceSeconds) const
	{
		return EarlierOnSeconds + (Latest.bHasFired ? FMath::Clamp(DeviceSeconds - LatestFiredAt, 0.0, Latest.DurationSeconds) : 0.0);
	}

	void FDeviceHistory::Follow(const FEffectDevicesState& Devices, const FShowMoment& Moment, const FDeviceSeconds DeviceSeconds, const FDevicesAt& DevicesAt)
	{
		if (!TakenPosition)
		{
			Rebuild(Devices, Moment, DeviceSeconds, DevicesAt);

			return;
		}

		const double Moved = Moment.Position() - *TakenPosition;
		// Where the devices' clock ran on without the show, or the show
		// started over, the shots taken are not those the show fired.
		const bool bRanAlong = FMath::Abs(DeviceSeconds - TakenAt - Moved) < SameReadingSeconds;

		const TStaticArray<const FDeviceShot*, ShotCount> Shots = EffectDevices::ShotsOf(Devices);
		const TStaticArray<const FDeviceShot*, ShotCount> Before = EffectDevices::ShotsOf(AsConst(Taken));
		FSampledShow Show(DevicesAt);

		for (int32 Shot = 0; Shot < ShotCount; ++Shot)
		{
			const FDeviceShot& Latest = *Shots[Shot];
			FDeviceFirings& Record = Firings[Shot];

			// As old as it was taken, though the show may have run on, a shot is
			// one that the desk asked for by its age, and burns on from there.
			if (EffectDevices::IsSameShot(Latest, *Before[Shot]))
			{
				continue;
			}

			const FDeviceSeconds FiredAt = DeviceSeconds - Latest.SinceFiredSeconds;

			if (Moved == 0.0)
			{
				if (Latest.bHasFired)
				{
					// A new shot ends the one before it: its valve stood open until then, or for its time.
					Record.BeforeFiredAt = Record.LatestFiredAt;
					Record.BeforeOnSeconds = Before[Shot]->bHasFired ? FMath::Clamp(FiredAt - Record.LatestFiredAt, 0.0, Before[Shot]->DurationSeconds) : 0.0;
					Record.EarlierOnSeconds += Record.BeforeOnSeconds;
					Record.LatestFiredAt = FiredAt;
				}
			}
			else if (!Latest.bHasFired)
			{
				Record = FDeviceFirings();
			}
			else if (const bool bIsKnown = bRanAlong && Before[Shot]->bHasFired; !bIsKnown || FMath::Abs(FiredAt - Record.LatestFiredAt) >= SameReadingSeconds)
			{
				Record = FiringsUpTo(Latest, Shot, Moment.SinceStart(), DeviceSeconds, Show, bIsKnown ? &Record : nullptr);
			}
		}

		Taken = Devices;
		TakenPosition = Moment.Position();
		TakenAt = DeviceSeconds;
	}

	void FDeviceHistory::Rebuild(const FEffectDevicesState& Devices, const FShowMoment& Moment, const FDeviceSeconds DeviceSeconds, const FDevicesAt& DevicesAt)
	{
		const TStaticArray<const FDeviceShot*, ShotCount> Shots = EffectDevices::ShotsOf(Devices);
		FSampledShow Show(DevicesAt);

		for (int32 Shot = 0; Shot < ShotCount; ++Shot)
		{
			Firings[Shot] = Shots[Shot]->bHasFired ? FiringsUpTo(*Shots[Shot], Shot, Moment.SinceStart(), DeviceSeconds, Show, nullptr) : FDeviceFirings();
		}

		Taken = Devices;
		TakenPosition = Moment.Position();
		TakenAt = DeviceSeconds;
	}

	const FEffectDevicesState& FDeviceHistory::Latest() const
	{
		return Taken;
	}

	FEffectDevicesState FDeviceHistory::Shown(FEffectDevicesState Devices, const FDeviceSeconds DeviceSeconds) const
	{
		const TStaticArray<FDeviceShot*, ShotCount> Shots = EffectDevices::ShotsOf(Devices);
		const TStaticArray<const FDeviceShot*, ShotCount> Known = EffectDevices::ShotsOf(Taken);

		for (int32 Shot = 0; Shot < ShotCount; ++Shot)
		{
			if (Shots[Shot]->bHasFired && EffectDevices::IsSameShot(*Shots[Shot], *Known[Shot]))
			{
				Shots[Shot]->SinceFiredSeconds = DeviceSeconds - Firings[Shot].LatestFiredAt;
			}
		}

		for (int32 Machine = 0; Machine < SmokeMachineCount; ++Machine)
		{
			Devices.SmokeMachines[Machine].Earlier = Firings[EffectDevices::FirstSmokeShot + Machine].BeforeAt(DeviceSeconds);
		}

		return Devices;
	}

	const FDeviceFirings& FDeviceHistory::FiringsOf(const int32 Shot) const
	{
		return Firings[Shot];
	}
}
