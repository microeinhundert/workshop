#include "Stage/Desk.h"

#include "Async/ParallelFor.h"

#include "Stage/LookAhead.h"
#include "Stage/MeasuredPicture.h"
#include "Stage/ShowSteps.h"

namespace Perihelion
{
	using ShowSteps::MomentOf;
	using ShowSteps::Wrapped;

	namespace
	{
		/**
		 * How far into the next act a jump lands, seconds.
		 */
		constexpr double NextActEntrySeconds = 1.25;

		/**
		 * Every channel, in the order `Release` lists them.
		 */
		constexpr EPerihelionChannel Channels[] = {EPerihelionChannel::Show, EPerihelionChannel::Fixtures, EPerihelionChannel::Trusses, EPerihelionChannel::Lasers, EPerihelionChannel::Strobes, EPerihelionChannel::PixelLines, EPerihelionChannel::Screens};

		/**
		 * How far before a shot's start the record looks for the shot before it, seconds.
		 */
		constexpr double ShotGapSeconds = 1e-6;

		/**
		 * The most shots before the latest the record looks back over: more than any device fires in the score's loop.
		 */
		constexpr int32 MostEarlierShots = 64;

		/**
		 * The source a channel's values come from, by whether the programmer holds any of them.
		 */
		EPerihelionControlSource SourceOf(const bool bIsAnyHeld)
		{
			return bIsAnyHeld ? EPerihelionControlSource::Programmer : EPerihelionControlSource::Playback;
		}
	}

	FDesk::FDesk()
	{
		HeadTargets.SetNum(FixtureCount);
		Asked = MakeUnique<FShowFrame>();
		TargetAt(Transport.Seconds, Transport.Seconds);
		Heads.Settle(HeadTargets, Transport.Seconds);
		PlayLights(Transport.Seconds);
		Hoists.Settle(HoistHeights, HoistHeights, MechanicsStepSeconds);
		Exposures.Settle(ExposuresAsked);
	}

	void FDesk::SetTransport(const FPerihelionTransport& Command)
	{
		const double Seconds = Wrapped(Command.Seconds);
		const bool bIsJump = Seconds != Transport.Seconds;
		bIsFrozen = false;
		bWaitsToPlay = false;
		Transport.Seconds = Seconds;
		Transport.bIsPlaying = Command.bIsPlaying;
		Transport.Rate = Command.Rate;

		if (bIsJump)
		{
			PreRoll();
		}
		else
		{
			Retarget();
		}

		LookAheadAnew();
		++Changes;
	}

	void FDesk::Release(const FPerihelionRelease& Command)
	{
		for (const EPerihelionChannel Channel : Channels)
		{
			if (Command.Channels.IsEmpty() || Command.Channels.Contains(Channel))
			{
				Programmer.Release(Channel);
			}
		}

		Retarget();
		LookAheadAnew();
		++Changes;
	}

	EPerihelionFlashForecast FDesk::SetShow(const FPerihelionShowParameters& Command)
	{
		Programmer.Program(Command);
		Retarget();
		++Changes;

		return LookAheadAnew();
	}

	EPerihelionFlashForecast FDesk::SetFixtures(const FPerihelionFixtures& Command)
	{
		// The beat of the step the wheels last heard of the show at, so taking hold turns none.
		Programmer.Program(Command, ShowStateAt(StepSeconds()).Clock.Beat);
		Retarget();
		++Changes;

		return LookAhead();
	}

	void FDesk::SetTrusses(const FPerihelionTrusses& Command)
	{
		Programmer.Program(Command);
		Retarget();
		++Changes;
	}

	void FDesk::SetLasers(const FPerihelionLasers& Command)
	{
		Programmer.Program(Command);
		++Changes;
	}

	EPerihelionFlashForecast FDesk::SetStrobes(const FPerihelionStrobes& Command)
	{
		Programmer.Program(Command, Heads.ClockAt(SinceStep));
		Retarget();
		++Changes;

		return LookAhead();
	}

	EPerihelionFlashForecast FDesk::SetPixelLines(const FPerihelionPixelLines& Command)
	{
		Programmer.Program(Command, Heads.ClockAt(SinceStep));
		Retarget();
		++Changes;

		return LookAhead();
	}

	EPerihelionFlashForecast FDesk::SetColorPresets(const FPerihelionColorPresets& Command)
	{
		Programmer.Store(Command);
		Retarget();
		++Changes;

		return LookAheadAnew();
	}

	void FDesk::RemoveColorPresets(const FPerihelionColorPresetRemoval& Command)
	{
		Programmer.Remove(Command);
		++Changes;
	}

	const FColorPresets& FDesk::ColorPresets() const
	{
		return Programmer.ColorPresets();
	}

	EPerihelionFlashForecast FDesk::SetScreens(const FPerihelionScreens& Command)
	{
		Programmer.Program(Command, BeatNow());
		Retarget();
		++Changes;

		return LookAheadAnew();
	}

	EPerihelionFlashForecast FDesk::SetScreenPresets(const FPerihelionScreenPresets& Command)
	{
		Programmer.Store(Command, BeatNow());
		Retarget();
		++Changes;

		return LookAheadAnew();
	}

	void FDesk::RemoveScreenPresets(const FPerihelionScreenPresetRemoval& Command)
	{
		Programmer.Remove(Command);
		++Changes;
	}

	const FScreenPresets& FDesk::ScreenPresets() const
	{
		return Programmer.ScreenPresets();
	}

	EPerihelionFlashForecast FDesk::StoreScreenDrawings(const TConstArrayView<FScreenDrawings::FBuilt> Built)
	{
		Programmer.Store(Built);
		Retarget();
		++Changes;

		return LookAheadAnew();
	}

	void FDesk::RemoveScreenDrawings(const FPerihelionScreenDrawingRemoval& Command)
	{
		Programmer.Remove(Command);
		++Changes;
	}

	const FScreenDrawings& FDesk::ScreenDrawings() const
	{
		return Programmer.ScreenDrawings();
	}

	TArray<FPerihelionScreenUse> FDesk::ScreenUses() const
	{
		return Programmer.ScreenUses();
	}

	void FDesk::SetFlashes(const FPerihelionFlashes& Command)
	{
		const bool bWasWarningGiven = bIsWarningGiven;
		bAreFlashesSoftened = Command.bAreSoftened.Get(bAreFlashesSoftened);
		bIsWarningGiven = Command.bIsWarningGiven.Get(bIsWarningGiven);
		Lights.Soften(ShouldSoften());

		if (bWasWarningGiven && !bIsWarningGiven)
		{
			bWaitsToPlay = Transport.bIsPlaying;
			Transport.bIsPlaying = false;
		}
		else if (!bWasWarningGiven && bIsWarningGiven)
		{
			Transport.bIsPlaying |= bWaitsToPlay;
			bWaitsToPlay = false;
		}

		Retarget();
		LookAhead();
		++Changes;
	}

	void FDesk::SetView(const FPerihelionViewCommand& Command)
	{
		ViewCommand = Command;
		ViewCommand.Yaw = FRotator::NormalizeAxis(Command.Yaw);
		++Changes;
	}

	void FDesk::SetWorkingLight(const double Share)
	{
		if (Share == WorkingLight)
		{
			return;
		}

		WorkingLight = Share;
		Retarget();
		++Changes;
	}

	void FDesk::NextAct()
	{
		const int32 CurrentAct = FMath::FloorToInt32(Transport.Seconds / ActSeconds);

		Transport.Seconds = Wrapped((CurrentAct + 1) * ActSeconds + NextActEntrySeconds);
		PreRoll();
		LookAheadAnew();
		++Changes;
	}

	void FDesk::Freeze()
	{
		Transport.bIsPlaying = false;
		bWaitsToPlay = false;
		bIsFrozen = true;
		PreRoll();
		LookAheadAnew();
		++Changes;
	}

	void FDesk::Advance(const double WorldSeconds)
	{
		// Frozen, nothing runs: the heads stay where the moment's pre-roll landed them, so a capture reads the same
		// frame however long loading and shaders took.
		if (bIsFrozen)
		{
			return;
		}

		const double World = FMath::Clamp(WorldSeconds, 0.0, LongestStepSeconds);
		const bool bIsShowMoving = IsShowMoving();
		const bool bWasRigMoving = bIsRigMoving;
		const bool bWereDevicesShowing = !bIsShowMoving && EffectDevices::IsAnyShowing(AgedDevices(MomentDevices, Heads.ClockAt(SinceStep)));

		if (bIsShowMoving && World > 0.0)
		{
			Transport.Seconds = Wrapped(Transport.Seconds + World * Transport.Rate);
			++Changes;
		}

		// The mechanics run in whole steps, each to the targets sampled at its start, so a moment's heads do not depend
		// on the frames that led to it. The show is sampled at its own steps, so a cue on one of them starts there
		// whatever rounding the frames before it left; a hold that ends between two leaves the mechanics out of step
		// with the show, and each takes its nearest.
		SinceStep += bIsShowMoving ? World * Transport.Rate : World;

		if (SinceStep >= MechanicsStepSeconds)
		{
			Lights.StartFrame();
		}

		while (SinceStep >= MechanicsStepSeconds)
		{
			const bool bAreHeadsMoving = Heads.Run(HeadTargets);
			const bool bAreExposuresMoving = Exposures.Run(ExposuresAsked, MechanicsStepSeconds);
			SinceStep -= MechanicsStepSeconds;
			const double DeviceSeconds = Heads.ClockAt(0.0);
			StoodSince = bIsShowMoving ? DeviceSeconds : StoodSince;
			TargetAt(StepSeconds(), DeviceSeconds);
			PlayLights(DeviceSeconds);
			// The hoists hang where they are asked to at the step's end, so the score's trusses keep up with it.
			const bool bAreHoistsMoving = Hoists.Run(HoistHeights, MechanicsStepSeconds);
			bIsRigMoving = bAreHeadsMoving || bAreHoistsMoving || bAreExposuresMoving;
		}

		if (bIsShowMoving)
		{
			FollowConfetti();

			if (Programmer.Holds(EPerihelionChannel::Screens))
			{
				Programmer.SettleScreens(BeatNow());
			}
		}

		// Held by the desk, the devices run on: a moving or strobing head, a truss on its way, a strobe's flash and a
		// shot an effect device fired change what the stage shows.
		if (!bIsShowMoving && World > 0.0 && (bWasRigMoving || bIsRigMoving || bWereDevicesShowing || Lights.HasChanged()))
		{
			++Changes;
		}
	}

	uint64 FDesk::Revision() const
	{
		return Changes;
	}

	double FDesk::Seconds() const
	{
		return Transport.Seconds;
	}

	const FPerihelionViewCommand& FDesk::View() const
	{
		return ViewCommand;
	}

	FPerihelionFlashes FDesk::Flashes() const
	{
		FPerihelionFlashes Flashes;
		Flashes.bAreSoftened = bAreFlashesSoftened;
		Flashes.bIsWarningGiven = bIsWarningGiven;

		return Flashes;
	}

	FShowFrame FDesk::Targets() const
	{
		return AskedAt(Transport.Seconds, Heads.ClockAt(SinceStep), Measured);
	}

	FShowFrame FDesk::Frame() const
	{
		FShowFrame Shown = Targets();

		// The heads move to the targets of the mechanics' current step, sampled at its start.
		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			Shown.Fixtures[Id] = HeadTargets[Id];
		}

		Heads.Show(MakeArrayView(Shown.Fixtures.GetData(), FixtureCount), SinceStep);
		Hoists.Show(Shown, SinceStep);
		Exposures.Show(Shown, SinceStep);
		Lights.Show(Shown, *Asked);
		Shown.DeviceSeconds = Heads.ClockAt(SinceStep);
		Shown.Show.Effects.Devices = AgedDevices(Shown.Show.Effects.Devices, Shown.DeviceSeconds);

		return Shown;
	}

	FPerihelionStageState FDesk::State() const
	{
		FShowFrame Shown;
		Shown.Show = ShowStateAt(Transport.Seconds);

		return StateOf(Shown);
	}

	FPerihelionStageState FDesk::StateOf(const FShowFrame& Shown) const
	{
		const FShowClock& Clock = Shown.Show.Clock;
		const bool bHoldsShow = Programmer.Holds(EPerihelionChannel::Show);
		const bool bHoldsFixtures = Programmer.Holds(EPerihelionChannel::Fixtures);
		const bool bHoldsTrusses = Programmer.Holds(EPerihelionChannel::Trusses);
		const bool bHoldsLasers = Programmer.Holds(EPerihelionChannel::Lasers);
		const bool bHoldsStrobes = Programmer.Holds(EPerihelionChannel::Strobes);
		const bool bHoldsPixelLines = Programmer.Holds(EPerihelionChannel::PixelLines);
		const bool bHoldsScreens = Programmer.Holds(EPerihelionChannel::Screens);

		FPerihelionStageState State;
		State.Seconds = Transport.Seconds;
		State.bIsPlaying = Transport.bIsPlaying;
		State.Rate = Transport.Rate;
		State.Tempo = Clock.Tempo;
		State.Beat = Clock.Beat;
		State.Act = Clock.Act;
		State.View = ViewCommand.View;
		State.Yaw = ViewCommand.Yaw;
		State.Pitch = ViewCommand.Pitch;
		State.Zoom = ViewCommand.Zoom;
		State.ControlSource = SourceOf(bHoldsShow || bHoldsFixtures || bHoldsTrusses || bHoldsLasers || bHoldsStrobes || bHoldsPixelLines || bHoldsScreens);
		State.ShowSource = SourceOf(bHoldsShow);
		State.FixturesSource = SourceOf(bHoldsFixtures);
		State.TrussesSource = SourceOf(bHoldsTrusses);
		State.LasersSource = SourceOf(bHoldsLasers);
		State.StrobesSource = SourceOf(bHoldsStrobes);
		State.PixelLinesSource = SourceOf(bHoldsPixelLines);
		State.ScreensSource = SourceOf(bHoldsScreens);
		State.FlashesHeldBack = Lights.HeldBack();
		State.bAreFlashesSoftened = bAreFlashesSoftened;
		State.bIsFlashWarningGiven = bIsWarningGiven;
		State.ColorPresets = Programmer.ColorPresets().All(Shown.Show.Palette);
		State.ScreenPresets = Programmer.ScreenPresets().All();
		State.ScreenDrawings = Programmer.ScreenDrawings().States();
		State.Screens = Programmer.ScreenUsesAt(Clock.Beat);
		State.bAreScreensHeldBack = Lights.AreScreensHeldBack();
		State.FlashForecast = Forecaster.Forecast();

		return State;
	}

	double FDesk::BeatNow() const
	{
		return ShowStateAt(Transport.Seconds).Clock.Beat;
	}

	double FDesk::StepSeconds() const
	{
		return IsShowMoving() ? Wrapped(MomentOf(ShowSteps::Nearest(Transport.Seconds - SinceStep))) : Transport.Seconds;
	}

	FShowState FDesk::ShowStateAt(const double Seconds) const
	{
		return Programmer.StateAt(Seconds, Transport.Rate);
	}

	FShowFrame FDesk::AskedAt(const double Seconds, const double DeviceSeconds, FMeasuredPicture& Picture) const
	{
		FShowFrame Frame = UnderHeadsAt(Seconds, DeviceSeconds);
		Programmer.LayHeadsAndScreens(Frame, Picture);

		return Frame;
	}

	FShowFrame FDesk::UnderHeadsAt(const double Seconds, const double DeviceSeconds) const
	{
		return Programmer.FrameUnderHeads(ShowStateAt(Seconds), DeviceSeconds, IsShowMoving() ? 0.0 : FMath::Max(DeviceSeconds - StoodSince, 0.0));
	}

	void FDesk::TargetAt(const double Seconds, const double DeviceSeconds)
	{
		Target(AskedAt(Seconds, DeviceSeconds, Measured));
	}

	void FDesk::Target(FShowFrame&& Frame)
	{
		*Asked = MoveTemp(Frame);
		HoistHeights = FHoistMechanics::HeightsOf(*Asked);
		ExposuresAsked = FExposureRides::AskedOf(*Asked, WorkingLight);

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			HeadTargets[Id] = Asked->Fixtures[Id];
		}
	}

	void FDesk::PlayLights(const double DeviceSeconds)
	{
		const double Speed = IsShowMoving() ? Transport.Rate : 1.0;

		Lights.Play(*Asked, {.DeviceSeconds = DeviceSeconds, .WorldSeconds = MechanicsStepSeconds / Speed, .DeviceSpeed = Speed});
	}

	EPerihelionFlashForecast FDesk::LookAhead()
	{
		const double DeviceSeconds = Heads.ClockAt(SinceStep);
		const bool bIsShowMoving = IsShowMoving();
		FLookAhead Look{
			.Programmer = Programmer,
			.Lights = Lights,
			.Under = UnderHeadsAt(Transport.Seconds, DeviceSeconds),
			.Measured = Measured,
			.Step = {.DeviceSeconds = DeviceSeconds, .DeviceSpeed = bIsShowMoving ? Transport.Rate : 1.0},
			.Seconds = Transport.Seconds,
			.Rate = bIsShowMoving ? Transport.Rate : 0.0,
		};

		if (!bIsShowMoving || !Programmer.DoPicturesRun(Look.Under.Show.Clock.Beat))
		{
			Forecaster.Tell(Look.WouldHoldBack(false));

			return Forecaster.Forecast();
		}

		if (const int32 Step = ShowSteps::Nearest(Transport.Seconds); !Pictures || !Pictures->Serves(Step))
		{
			Pictures = MakeShared<FPicturesAhead>(Programmer, Look.Under.Show, Step, Transport.Rate);
		}

		// The pictures take far longer than a command may.
		Look.Pictures = Pictures;
		Forecaster.Run([Look = MoveTemp(Look)](const std::atomic<bool>& bIsOvertaken) {
			return Look.WouldHoldBack(bIsOvertaken);
		});

		return EPerihelionFlashForecast::Looking;
	}

	EPerihelionFlashForecast FDesk::LookAheadAnew()
	{
		Pictures.Reset();

		return LookAhead();
	}

	void FDesk::AwaitForecast() const
	{
		Forecaster.Wait();
	}

	bool FDesk::ShouldSoften() const
	{
		return bAreFlashesSoftened || !bIsWarningGiven;
	}

	bool FDesk::IsShowMoving() const
	{
		return Transport.bIsPlaying && Transport.Rate > 0.0;
	}

	void FDesk::Retarget()
	{
		// Frozen, the heads and the trusses land on the new targets as a jump to the moment would, which no time
		// between commands changes.
		if (bIsFrozen)
		{
			PreRoll();
			return;
		}

		// The heads and the hoists take their new targets with the desk's next frame, as real ones do: where one is and
		// how fast it moves carries on through a command. Until that step runs, it counts as moving.
		bIsRigMoving = true;
		TakeShots(!TakenSeconds.IsSet() || *TakenSeconds != Transport.Seconds);
	}

	void FDesk::TakeShots(const bool bIsJump)
	{
		using EffectDevices::FDeviceFirings;
		using EffectDevices::ShotCount;

		const FEffectDevicesState Taken = ShowStateAt(Transport.Seconds).Effects.Devices;
		const double Now = Heads.ClockAt(SinceStep);
		const TStaticArray<const FDeviceShot*, ShotCount> Shots = EffectDevices::ShotsOf(Taken);
		const TStaticArray<const FDeviceShot*, ShotCount> Held = EffectDevices::ShotsOf(AsConst(MomentDevices));

		TArray<TPair<double, FEffectDevicesState>> Sampled;

		/**
		 * The devices as the show has them at a moment, sampled once: the devices that fire together ask for the same
		 * moments.
		 */
		const auto DevicesAt = [this, &Sampled](const double Seconds) -> const FEffectDevicesState& {
			const TPair<double, FEffectDevicesState>* const Known = Sampled.FindByPredicate([Seconds](const TPair<double, FEffectDevicesState>& Sample) {
				return Sample.Key == Seconds;
			});

			return Known ? Known->Value : Sampled.Emplace_GetRef(Seconds, ShowStateAt(Seconds).Effects.Devices).Value;
		};

		for (int32 Shot = 0; Shot < ShotCount; ++Shot)
		{
			const FDeviceShot& Latest = *Shots[Shot];
			FDeviceFirings& Record = Firings[Shot];

			if (bIsJump)
			{
				Record = FiringsUpTo(Latest, Shot, Now, DevicesAt);
			}
			else if (Latest.bHasFired && !EffectDevices::IsSameShot(Latest, *Held[Shot]))
			{
				// Carried on, a new shot ends the one before it: its valve stood open until then, or for its time.
				const double FiredAt = Now - Latest.SinceFiredSeconds;
				Record.BeforeFiredAt = Record.LatestFiredAt;
				Record.BeforeOnSeconds = Held[Shot]->bHasFired ? FMath::Clamp(FiredAt - Record.LatestFiredAt, 0.0, Held[Shot]->DurationSeconds) : 0.0;
				Record.EarlierOnSeconds += Record.BeforeOnSeconds;
				Record.LatestFiredAt = FiredAt;
			}
		}

		MomentDevices = Taken;
		TakenSeconds = Transport.Seconds;

		if (Confetti.IsJump(Transport.Seconds))
		{
			Confetti.Clear();
		}

		FollowConfetti();
	}

	EffectDevices::FDeviceFirings FDesk::FiringsUpTo(const FDeviceShot& Latest, const int32 Shot, const double Now, const TFunctionRef<const FEffectDevicesState&(double Seconds)>& DevicesAt) const
	{
		if (!Latest.bHasFired)
		{
			return {};
		}

		EffectDevices::FDeviceFirings Record{.LatestFiredAt = Now - Latest.SinceFiredSeconds};
		double Start = Transport.Seconds - Latest.SinceFiredSeconds;

		for (int32 Earlier = 0; Earlier < MostEarlierShots && Start - ShotGapSeconds >= 0.0; ++Earlier)
		{
			const FDeviceShot Before = *EffectDevices::ShotsOf(DevicesAt(Start - ShotGapSeconds))[Shot];

			if (!Before.bHasFired)
			{
				break;
			}

			const double BeforeStart = Start - ShotGapSeconds - Before.SinceFiredSeconds;
			const double OnSeconds = FMath::Min(Before.DurationSeconds, Start - BeforeStart);

			if (Earlier == 0)
			{
				Record.BeforeFiredAt = Now - (Transport.Seconds - BeforeStart);
				Record.BeforeOnSeconds = OnSeconds;
			}

			Record.EarlierOnSeconds += OnSeconds;
			Start = BeforeStart;
		}

		return Record;
	}

	void FDesk::FollowConfetti()
	{
		Confetti.Follow(ShowStateAt(Transport.Seconds).Effects.Devices.Confetti, Transport.Seconds, Heads.ClockAt(SinceStep));
	}

	FEffectDevicesState FDesk::AgedDevices(FEffectDevicesState Devices, const double DeviceSeconds) const
	{
		const TStaticArray<FDeviceShot*, EffectDevices::ShotCount> Shots = EffectDevices::ShotsOf(Devices);
		const TStaticArray<const FDeviceShot*, EffectDevices::ShotCount> Held = EffectDevices::ShotsOf(MomentDevices);

		// A shot the moment still holds runs on the devices' clock from when it fired; one the show or a later command
		// changed waits for `TakeShots`.
		for (int32 Shot = 0; Shot < EffectDevices::ShotCount; ++Shot)
		{
			if (Shots[Shot]->bHasFired && EffectDevices::IsSameShot(*Shots[Shot], *Held[Shot]))
			{
				Shots[Shot]->SinceFiredSeconds = DeviceSeconds - Firings[Shot].LatestFiredAt;
			}
		}

		// The smoke of a machine's burst before hangs on where the desk fired it again.
		for (int32 Machine = 0; Machine < SmokeMachineCount; ++Machine)
		{
			Devices.SmokeMachines[Machine].Earlier = EffectDevices::ShotBefore(Firings[EffectDevices::FirstSmokeShot + Machine], DeviceSeconds);
		}

		Devices.Confetti = Confetti.Shown(Devices.Confetti, DeviceSeconds);

		return Devices;
	}

	const TStaticArray<EffectDevices::FDeviceFirings, EffectDevices::ShotCount>& FDesk::DeviceFirings() const
	{
		return Firings;
	}

	void FDesk::PreRoll()
	{
		// The run ends on the show's last step before the moment, and the moment stands the rest of a step after it, as
		// playing up to it leaves them.
		const int32 Last = FMath::FloorToInt32(Transport.Seconds * MechanicsStepsASecond);
		const int32 First = Last - FMath::RoundToInt32(PreRollSeconds * MechanicsStepsASecond);

		// The programmer's flashes run on across the jump, and the limit on flicker goes on counting: a jump lifts
		// neither. Frozen, the lights are those of the run-up alone, so a moment always looks the same.
		Programmer.OnClockSet(Transport.Seconds - Heads.ClockAt(SinceStep));
		StoodSince = Transport.Seconds;

		if (bIsFrozen)
		{
			Lights = FRoomLights();
			Lights.Soften(ShouldSoften());
		}
		else
		{
			Lights.OnClockSet();
		}

		// Each moment's frame hangs on no other, so they are made side by side before the run takes them in turn.
		TArray<FShowFrame> Run;
		Run.SetNum(Last - First + 1);
		RunUpPictures.SetNum(Run.Num());
		ParallelFor(Run.Num(), [this, &Run, First](const int32 Step) {
			const double Moment = MomentOf(First + Step);
			Run[Step] = AskedAt(Wrapped(Moment), Moment, RunUpPictures[Step]);
		});

		Target(MoveTemp(Run[0]));
		// The heads' clock reaches the moment as they do, so a strobe's phase there is the moment's.
		Heads.Settle(HeadTargets, MomentOf(First));
		Exposures.Settle(ExposuresAsked);
		FHoistMechanics::FHeights HeightsBefore = HoistHeights;

		for (int32 Step = First + 1; Step <= Last; ++Step)
		{
			HeightsBefore = HoistHeights;
			Heads.Run(HeadTargets);
			Exposures.Run(ExposuresAsked, MechanicsStepSeconds);
			Target(MoveTemp(Run[Step - First]));

			if (bIsFrozen)
			{
				Lights.StartFrame();
				PlayLights(MomentOf(Step));
			}
		}

		if (!bIsFrozen)
		{
			// The jump takes no time, so its lights come at once behind those shown before it.
			Lights.StartFrame();
			Lights.Play(*Asked, {.DeviceSeconds = MomentOf(Last)});
		}

		// The trusses hang where they are asked to at once, moving on with a show that plays: a hoist takes longer to a
		// mark than any run-up lasts. In a show that stands they stand where the moment has them, between two steps
		// too.
		if (IsShowMoving())
		{
			Hoists.Settle(HeightsBefore, HoistHeights, MechanicsStepSeconds);
		}
		else
		{
			const FHoistMechanics::FHeights Standing = FHoistMechanics::HeightsOf(Targets());
			Hoists.Settle(Standing, Standing, MechanicsStepSeconds);
		}

		SinceStep = Transport.Seconds - MomentOf(Last);
		bIsRigMoving = true;
		TakeShots(true);
	}
}
