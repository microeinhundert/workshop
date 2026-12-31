#include "Stage/Desk.h"

#include "Async/ParallelFor.h"

#include "Stage/LookAhead.h"
#include "Stage/MeasuredPicture.h"
#include "Stage/ShowSteps.h"

namespace Perihelion
{
	using ShowSteps::MomentOf;

	namespace
	{
		/**
		 * How far into the next act a jump lands, seconds.
		 */
		constexpr double NextActEntrySeconds = 1.25;

		/**
		 * What a skip leaves of the opening, seconds: the last of the fire and the breath held before the hit.
		 */
		constexpr double SkippedSeconds = 0.9;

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

	FDesk::FDesk(TSharedRef<const IScoreSource> InScore) : Playback(InScore), Programmer(MoveTemp(InScore))
	{
		const FDeviceSeconds Start(Transport.Seconds);
		HeadTargets.SetNum(FixtureCount);
		Asked = MakeUnique<FShowFrame>();
		TargetAt(Now(), Start);
		Heads.Settle(HeadTargets, Start);
		PlayLights(Start);
		Hoists.Settle(HoistHeights, HoistHeights, MechanicsStepSeconds);
		Exposures.Settle(ExposuresAsked);
	}

	void FDesk::SetTransport(const FPerihelionTransport& Command)
	{
		const double Seconds = Command.Seconds ? Playback.Wrapped(*Command.Seconds) : Transport.Seconds;
		const bool bIsJump = Command.Seconds && (OpeningSeconds || Seconds != Transport.Seconds);
		bIsFrozen = false;
		bWaitsToPlay = false;
		Transport = {.Seconds = Seconds, .bIsPlaying = Command.bIsPlaying, .Rate = Command.Rate.Get(Transport.Rate)};

		if (bIsJump)
		{
			OpeningSeconds.Reset();
			bIsNameDue = false;
			++JumpCount;
			PreRoll();
		}
		else
		{
			Retarget();
		}

		LookAheadAnew();
		++Changes;
	}

	void FDesk::StartShow(const FShowMoment& From, TSharedPtr<const FWallName> Name, FString Announcement)
	{
		Playback.NameOpening(MoveTemp(Name));
		OpeningAnnouncement = MoveTemp(Announcement);
		bIsFrozen = false;
		Transport.bIsPlaying = bIsWarningGiven;
		bWaitsToPlay = !bIsWarningGiven;
		JumpTo(Playback.MomentAt(From, From.Position()));
	}

	void FDesk::NameOpening(TSharedPtr<const FWallName> Name)
	{
		if (Name == Playback.OpeningName())
		{
			return;
		}

		Playback.NameOpening(MoveTemp(Name));
		Retarget();
		++Changes;
	}

	bool FDesk::IsNameDue() const
	{
		return bIsNameDue;
	}

	void FDesk::SkipOpening()
	{
		const FShowMoment Moment = Now();

		if (!Moment.IsOpening())
		{
			return;
		}

		if (!Transport.bIsPlaying)
		{
			JumpTo({});
			return;
		}

		if (Moment.Position() < Opening::LengthSeconds - SkippedSeconds)
		{
			JumpTo(Playback.MomentAt(Moment, Opening::LengthSeconds - SkippedSeconds));
		}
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
		// The heads of the step the wheels last heard of the show at, so taking hold turns none.
		const FShowState Shown = ShowStateAt({.Seconds = StepMoment().Seconds});
		Programmer.Program(Command, IPlaybackSource::Of(Shown).RigFrom(Shown).Fixtures);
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
		JumpTo({.Seconds = Playback.Wrapped(Playback.NextActAfter(Now()) + NextActEntrySeconds)});
	}

	void FDesk::JumpTo(const FShowMoment& Moment)
	{
		Transport.Seconds = Moment.Seconds;
		OpeningSeconds = Moment.OpeningSeconds;
		bIsNameDue = false;
		++JumpCount;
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
		// Frozen, nothing runs: the heads stay where the moment's pre-roll landed them,
		// so a capture reads the same frame however long loading and shaders took.
		if (bIsFrozen)
		{
			return;
		}

		const double World = FMath::Clamp(WorldSeconds, 0.0, LongestStepSeconds);
		const bool bIsShowMoving = IsShowMoving();
		const bool bWasRigMoving = bIsRigMoving;
		const bool bWereDevicesShowing = !bIsShowMoving && EffectDevices::IsAnyShowing(AgedDevices(MomentDevices, Heads.ClockAt(SinceStep)));
		const double Moved = bIsShowMoving ? MoveOn(World) : World;

		// The mechanics run in whole steps, each to the targets sampled at its start, so a moment's
		// heads do not depend on the frames that led to it. The show is sampled at its own steps, so a
		// cue on one of them starts there whatever rounding the frames before it left; a hold that
		// ends between two leaves the mechanics out of step with the show, and each takes its nearest.
		SinceStep += Moved;

		if (SinceStep >= MechanicsStepSeconds)
		{
			Lights.StartFrame();
		}

		while (SinceStep >= MechanicsStepSeconds)
		{
			const bool bAreHeadsMoving = Heads.Run(HeadTargets);
			const bool bAreExposuresMoving = Exposures.Run(ExposuresAsked, MechanicsStepSeconds);
			SinceStep -= MechanicsStepSeconds;
			const FDeviceSeconds DeviceSeconds = Heads.ClockAt(0.0);
			StoodSince = bIsShowMoving ? DeviceSeconds : StoodSince;
			TargetAt(StepMoment(), DeviceSeconds);
			PlayLights(DeviceSeconds);
			// The hoists hang where they are asked to at the step's end, so the score's trusses keep up with it.
			const bool bAreHoistsMoving = Hoists.Run(HoistHeights, MechanicsStepSeconds);
			bIsRigMoving = bAreHeadsMoving || bAreHoistsMoving || bAreExposuresMoving;
		}

		if (bIsShowMoving)
		{
			FollowConfetti();

			// A picture that comes in as the opening plays waits for the show's first beat too.
			if (Programmer.Holds(EPerihelionChannel::Screens) && !Now().IsOpening())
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

	double FDesk::MoveOn(const double World)
	{
		if (World <= 0.0)
		{
			return 0.0;
		}

		const FShowMoment Before = Now();
		const double InOpening = Before.IsOpening() ? FMath::Min(World, Opening::LengthSeconds - Before.Position()) : 0.0;
		const double Moved = InOpening + (World - InOpening) * Transport.Rate;
		const FShowMoment After = Playback.MomentAt(Before, Before.Position() + Moved);
		Transport.Seconds = After.Seconds;
		OpeningSeconds = After.OpeningSeconds;
		constexpr double NameSeconds = Opening::NameBeat * 60.0 / Opening::Tempo;
		bIsNameDue |= Before.IsOpening() && Before.Position() < NameSeconds && After.Position() >= NameSeconds;
		++Changes;

		return Moved;
	}

	uint64 FDesk::Revision() const
	{
		return Changes;
	}

	uint32 FDesk::Jumps() const
	{
		return JumpCount;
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
		return AskedAt(Now(), Heads.ClockAt(SinceStep), Measured);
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
		Shown.Show = ShowStateAt(Now());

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

		const FShowMoment Moment = Now();
		const bool bIsOpening = Moment.IsOpening();

		FPerihelionStageState State;
		State.Phase = bIsOpening ? EPerihelionPhase::Opening : EPerihelionPhase::Show;
		State.OpeningSecondsLeft = bIsOpening ? Opening::LengthSeconds - Moment.Position() : 0.0;
		State.Seconds = Transport.Seconds;
		State.bIsPlaying = Transport.bIsPlaying;
		State.Rate = Transport.Rate;
		State.Tempo = Clock.Tempo;
		// The show stands at its start until the opening is over.
		State.Beat = bIsOpening ? 0.0 : Clock.Beat;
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
		State.Screens = Programmer.ScreenUsesAt(State.Beat);
		State.bAreScreensHeldBack = Lights.AreScreensHeldBack();
		State.FlashForecast = Forecaster.Forecast();

		return State;
	}

	double FDesk::BeatNow() const
	{
		return ShowStateAt({.Seconds = Transport.Seconds}).Clock.Beat;
	}

	FShowMoment FDesk::Now() const
	{
		return {.Seconds = Transport.Seconds, .OpeningSeconds = OpeningSeconds};
	}

	double FDesk::AmbientSeconds() const
	{
		const FShowMoment Moment = Now();

		return Moment.IsOpening() ? Playback.Wrapped(Moment.Position() - Opening::LengthSeconds) : Moment.Seconds;
	}

	FStringView FDesk::Announcement() const
	{
		return Now().IsOpening() ? FStringView(OpeningAnnouncement) : FStringView();
	}

	FShowMoment FDesk::StepMoment() const
	{
		const FShowMoment Moment = Now();

		return IsShowMoving() ? Playback.MomentAt(Moment, MomentOf(ShowSteps::Nearest(Moment.Position() - SinceStep))) : Moment;
	}

	FShowState FDesk::ShowStateAt(const FShowMoment& Moment) const
	{
		return Programmer.StateOver(Playback.StateAt(Moment), Transport.Rate);
	}

	FShowFrame FDesk::AskedAt(const FShowMoment& Moment, const FDeviceSeconds DeviceSeconds, FMeasuredPicture& Picture) const
	{
		FShowFrame Frame = UnderHeadsAt(Moment, DeviceSeconds);
		Programmer.LayHeadsAndScreens(Frame, Picture);

		return Frame;
	}

	FShowFrame FDesk::UnderHeadsAt(const FShowMoment& Moment, const FDeviceSeconds DeviceSeconds) const
	{
		return Programmer.FrameUnderHeads(ShowStateAt(Moment), DeviceSeconds, IsShowMoving() ? 0.0 : FMath::Max(DeviceSeconds - StoodSince, 0.0));
	}

	void FDesk::TargetAt(const FShowMoment& Moment, const FDeviceSeconds DeviceSeconds)
	{
		Target(AskedAt(Moment, DeviceSeconds, Measured));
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

	void FDesk::PlayLights(const FDeviceSeconds DeviceSeconds)
	{
		const double Speed = IsShowMoving() ? Pace() : 1.0;

		Lights.Play(*Asked, {.DeviceSeconds = DeviceSeconds, .WorldSeconds = MechanicsStepSeconds / Speed, .DeviceSpeed = Speed});
	}

	EPerihelionFlashForecast FDesk::LookAhead()
	{
		const FShowMoment Moment = Now();
		// What is held comes with the show's first beat, so in the opening the
		// look is at the show from there, the hit that falls with it included.
		const bool bIsOpening = Moment.IsOpening();
		const double UntilShow = bIsOpening ? Opening::LengthSeconds - Moment.Position() : 0.0;
		const FDeviceSeconds DeviceSeconds = Heads.ClockAt(SinceStep) + UntilShow;
		const bool bIsShowMoving = Transport.bIsPlaying && Transport.Rate > 0.0;
		const FShowMoment From = bIsOpening ? Playback.MomentAt(Moment, Opening::LengthSeconds) : Moment;
		const bool bIsRinging = bIsShowMoving && From.OpeningSeconds.IsSet();
		// On the heap: a look is over a megabyte, and Linux runs the game on the process's own stack of eight.
		const TSharedRef<FLookAhead> Look = MakeShareable(new FLookAhead{
			.Programmer = Programmer,
			.Playback = Playback,
			.Lights = Lights,
			.Under = bIsOpening ? Programmer.FrameUnderHeads(ShowStateAt(From), DeviceSeconds, 0.0) : UnderHeadsAt(Moment, DeviceSeconds),
			.Measured = Measured,
			.Step = {.DeviceSeconds = DeviceSeconds, .DeviceSpeed = bIsShowMoving ? Transport.Rate : 1.0},
			.From = From,
			.Rate = bIsShowMoving ? Transport.Rate : 0.0,
		});

		if (bIsOpening)
		{
			// By then the room stands in the dark before the hit, and
			// what it flashed before the opening lies as far back.
			const FDeviceSeconds DarkSeconds = DeviceSeconds - MechanicsStepSeconds;
			Look->Lights.Play(AskedAt(Playback.MomentAt(Moment, Opening::LengthSeconds - MechanicsStepSeconds), DarkSeconds, Look->Measured), {.DeviceSeconds = DarkSeconds, .WorldSeconds = UntilShow, .DeviceSpeed = 1.0});
		}

		if (!bIsRinging && (!bIsShowMoving || !Programmer.DoPicturesRun(Look->Under.Show.Clock.Beat)))
		{
			Forecaster.Tell(Look->WouldHoldBack(false));

			return Forecaster.Forecast();
		}

		if (const int32 Step = ShowSteps::Nearest(Transport.Seconds); !Pictures || !Pictures->Serves(Step, bIsRinging))
		{
			Pictures = MakeShared<FPicturesAhead>(Programmer, Playback, From, Transport.Rate);
		}

		// The pictures take far longer than a command may.
		Look->Pictures = Pictures;
		Forecaster.Run([Look](const std::atomic<bool>& bIsOvertaken) {
			return Look->WouldHoldBack(bIsOvertaken);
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

	double FDesk::Pace() const
	{
		if (!Transport.bIsPlaying)
		{
			return 0.0;
		}

		return Now().IsOpening() ? 1.0 : Transport.Rate;
	}

	bool FDesk::IsShowMoving() const
	{
		return Pace() > 0.0;
	}

	void FDesk::Retarget()
	{
		// Frozen, the heads and the trusses land on the new targets as a
		// jump to the moment would, which no time between commands changes.
		if (bIsFrozen)
		{
			PreRoll();
			return;
		}

		// The heads and the hoists take their new targets with the desk's next frame, as real ones do: where one is and
		// how fast it moves carries on through a command. Until that step runs, it counts as moving.
		bIsRigMoving = true;
		TakeShots(!TakenSeconds.IsSet() || *TakenSeconds != Now().Position());
	}

	void FDesk::TakeShots(const bool bIsJump)
	{
		using EffectDevices::FDeviceFirings;
		using EffectDevices::ShotCount;

		const FShowMoment Moment = Now();
		const FEffectDevicesState Taken = ShowStateAt(Moment).Effects.Devices;
		const FDeviceSeconds Clock = Heads.ClockAt(SinceStep);
		const TStaticArray<const FDeviceShot*, ShotCount> Shots = EffectDevices::ShotsOf(Taken);
		const TStaticArray<const FDeviceShot*, ShotCount> Held = EffectDevices::ShotsOf(AsConst(MomentDevices));

		TArray<TPair<double, FEffectDevicesState>> Sampled;

		/**
		 * The devices as the show has them at a moment, sampled once:
		 * the devices that fire together ask for the same moments.
		 */
		const auto DevicesAt = [this, &Sampled](const double Seconds) -> const FEffectDevicesState& {
			const TPair<double, FEffectDevicesState>* const Known = Sampled.FindByPredicate([Seconds](const TPair<double, FEffectDevicesState>& Sample) {
				return Sample.Key == Seconds;
			});

			return Known ? Known->Value : Sampled.Emplace_GetRef(Seconds, ShowStateAt({.Seconds = Seconds}).Effects.Devices).Value;
		};

		for (int32 Shot = 0; Shot < ShotCount; ++Shot)
		{
			const FDeviceShot& Latest = *Shots[Shot];
			FDeviceFirings& Record = Firings[Shot];

			if (bIsJump)
			{
				Record = FiringsUpTo(Latest, Shot, Clock, DevicesAt);
			}
			else if (Latest.bHasFired && !EffectDevices::IsSameShot(Latest, *Held[Shot]))
			{
				// Carried on, a new shot ends the one before it: its valve stood open until then, or for its time.
				const FDeviceSeconds FiredAt = Clock - Latest.SinceFiredSeconds;
				Record.BeforeFiredAt = Record.LatestFiredAt;
				Record.BeforeOnSeconds = Held[Shot]->bHasFired ? FMath::Clamp(FiredAt - Record.LatestFiredAt, 0.0, Held[Shot]->DurationSeconds) : 0.0;
				Record.EarlierOnSeconds += Record.BeforeOnSeconds;
				Record.LatestFiredAt = FiredAt;
			}
		}

		MomentDevices = Taken;
		TakenSeconds = Moment.Position();

		if (Confetti.IsJump(Transport.Seconds, Playback.LengthSeconds()))
		{
			Confetti.Clear();
		}

		FollowConfetti();
	}

	EffectDevices::FDeviceFirings FDesk::FiringsUpTo(const FDeviceShot& Latest, const int32 Shot, const FDeviceSeconds Clock, const TFunctionRef<const FEffectDevicesState&(double Seconds)>& DevicesAt) const
	{
		if (!Latest.bHasFired)
		{
			return {};
		}

		EffectDevices::FDeviceFirings Record{.LatestFiredAt = Clock - Latest.SinceFiredSeconds};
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
				Record.BeforeFiredAt = Clock - (Transport.Seconds - BeforeStart);
				Record.BeforeOnSeconds = OnSeconds;
			}

			Record.EarlierOnSeconds += OnSeconds;
			Start = BeforeStart;
		}

		return Record;
	}

	void FDesk::FollowConfetti()
	{
		Confetti.Follow(ShowStateAt(Now()).Effects.Devices.Confetti, Transport.Seconds, Heads.ClockAt(SinceStep));
	}

	FEffectDevicesState FDesk::AgedDevices(FEffectDevicesState Devices, const FDeviceSeconds DeviceSeconds) const
	{
		const TStaticArray<FDeviceShot*, EffectDevices::ShotCount> Shots = EffectDevices::ShotsOf(Devices);
		const TStaticArray<const FDeviceShot*, EffectDevices::ShotCount> Held = EffectDevices::ShotsOf(MomentDevices);

		// A shot the moment still holds runs on the devices' clock from when it
		// fired; one the show or a later command changed waits for `TakeShots`.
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
		// The run ends on the show's last step before the moment, and the moment
		// stands the rest of a step after it, as playing up to it leaves them.
		const FShowMoment Moment = Now();
		const double Position = Moment.Position();
		const int32 Last = FMath::FloorToInt32(Position * MechanicsStepsASecond);
		const int32 First = Last - FMath::RoundToInt32(PreRollSeconds * MechanicsStepsASecond);

		// The programmer's flashes run on across the jump, and the limit on flicker goes on counting: a jump lifts
		// neither. Frozen, the lights are those of the run-up alone, so a moment always looks the same.
		StoodSince = FDeviceSeconds(Position);
		Programmer.OnClockSet(StoodSince - Heads.ClockAt(SinceStep));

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
		ParallelFor(Run.Num(), [this, &Run, &Moment, First](const int32 Step) {
			const double Clock = MomentOf(First + Step);
			Run[Step] = AskedAt(Playback.MomentAt(Moment, Clock), FDeviceSeconds(Clock), RunUpPictures[Step]);
		});

		Target(MoveTemp(Run[0]));
		// The heads' clock reaches the moment as they do, so a strobe's phase there is the moment's.
		Heads.Settle(HeadTargets, FDeviceSeconds(MomentOf(First)));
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
				PlayLights(FDeviceSeconds(MomentOf(Step)));
			}
		}

		if (!bIsFrozen)
		{
			// The jump takes no time, so its lights come at once behind those shown before it.
			Lights.StartFrame();
			Lights.Play(*Asked, {.DeviceSeconds = FDeviceSeconds(MomentOf(Last))});
		}

		// The trusses hang where they are asked to at once, moving on with a show
		// that plays: a hoist takes longer to a mark than any run-up lasts. In a show
		// that stands they stand where the moment has them, between two steps too.
		if (IsShowMoving())
		{
			Hoists.Settle(HeightsBefore, HoistHeights, MechanicsStepSeconds);
		}
		else
		{
			const FHoistMechanics::FHeights Standing = FHoistMechanics::HeightsOf(Targets());
			Hoists.Settle(Standing, Standing, MechanicsStepSeconds);
		}

		SinceStep = Position - MomentOf(Last);
		bIsRigMoving = true;
		TakeShots(true);
	}
}
