#include "Stage/Desk.h"

#include "Async/ParallelFor.h"

#include "Stage/LookAhead.h"
#include "Stage/MeasuredPicture.h"
#include "Stage/ShowSteps.h"
#include "StageHaze.h"

namespace Perihelion
{
	using ShowSteps::MomentOf;

	namespace
	{
		/**
		 * What a skip leaves of the opening, seconds: the last of the fire and the breath held before the hit.
		 */
		constexpr double SkippedSeconds = 0.9;

		/**
		 * Every channel, in the order `Release` lists them.
		 */
		constexpr EPerihelionChannel Channels[] = {EPerihelionChannel::Show, EPerihelionChannel::Fixtures, EPerihelionChannel::Trusses, EPerihelionChannel::Lasers, EPerihelionChannel::Strobes, EPerihelionChannel::PixelLines, EPerihelionChannel::Screens};

		/**
		 * The source a channel's values come from, by whether the programmer holds any of them.
		 */
		EPerihelionControlSource SourceOf(const bool bIsAnyHeld)
		{
			return bIsAnyHeld ? EPerihelionControlSource::Programmer : EPerihelionControlSource::Playback;
		}

		/**
		 * What the stage plays at a moment.
		 */
		EPerihelionPhase PhaseOf(const FShowMoment& Moment)
		{
			if (Moment.IsDark())
			{
				return Moment.IsPause() ? EPerihelionPhase::Pause : EPerihelionPhase::Over;
			}

			return Moment.IsOpening() ? EPerihelionPhase::Opening : EPerihelionPhase::Show;
		}
	}

	FDesk::FDesk(TSharedRef<const IScoreSource> InScore) : Playback(InScore), Programmer(MoveTemp(InScore))
	{
		const FDeviceSeconds Start(Stands.Seconds);
		HeadTargets.SetNum(FixtureCount);
		Asked = MakeUnique<FShowFrame>();
		// Nothing hangs yet: what the trusses are asked for is where they start.
		FShowFrame First = Programmer.FrameUnderHeads(ShowStateAt(Now()), Start, 0.0);
		Programmer.LayHeadsAndScreens(First, Measured);
		Target(MoveTemp(First));
		Heads.Settle(HeadTargets, Start);
		PlayLights(Start);
		Hoists.Settle(HoistHeights, HoistHeights, MechanicsStepSeconds);
		Exposures.Settle(ExposuresAsked);
	}

	void FDesk::SetTransport(const FPerihelionTransport& Command, const bool bWaitsForWarning)
	{
		const FShowMoment Wanted = Playback.MomentInShow({}, StartsOver(Command) ? Playback.FirstSeconds() : Command.Seconds.Get(Stands.Seconds));
		const bool bIsElsewhere = Stands.IsDark() ? !Wanted.IsDark() || Stands.IsPause() : Stands.OpeningSeconds || Wanted.IsDark() || Wanted.Seconds != Stands.Seconds;
		const bool bIsJump = bIsElsewhere && (Command.Seconds || StartsOver(Command));
		const bool bIsToWait = bWaitsForWarning && !bIsWarningGiven;
		bIsFrozen = false;
		bWaitsToPlay = bIsToWait && Command.bIsPlaying;
		Transport = {.bIsPlaying = Command.bIsPlaying && !bIsToWait, .Rate = Command.Rate.Get(Transport.Rate)};

		if (bIsJump)
		{
			JumpTo(Wanted);

			return;
		}

		Transport.bIsPlaying &= !Stands.IsOver();
		Retarget();
		LookAheadAnew();
		++Changes;
	}

	bool FDesk::StartsOver(const FPerihelionTransport& Command) const
	{
		return Stands.IsOver() && Command.bIsPlaying && !Command.Seconds;
	}

	void FDesk::StandAt(const FShowMoment& Moment)
	{
		// What fell in the dark after a show is not in the air of the next.
		if (Stands.IsDark() && !Moment.IsDark())
		{
			Confetti.Clear();
		}

		Playback.Follow(Stands, Moment);
		Stands = Moment;
		Stands.bGoesOn = Stands.IsDark() && Following.IsSet();
		Transport.bIsPlaying &= !Stands.IsOver();
	}

	void FDesk::PlayScore(TSharedRef<const IScoreSource> Score, const TOptional<double> ForSeconds)
	{
		PlayScore({.Score = MoveTemp(Score), .ForSeconds = ForSeconds});
	}

	void FDesk::PlayScore(const FShowPart& Part)
	{
		const double Before = BeatNow();
		const FShowMoment Stood = Now();
		// The score that plays already goes on in its round once its track is gone, so the light stays as it is.
		const bool bGoesOn = !Part.ForSeconds && Playback.IsOf(*Part.Score);
		const FPlayback Played = Playback;
		const double ShowSeconds = Playback.ShowSeconds(Stood);
		Playback.Play(Part);

		if (Stood.IsDark())
		{
			// Frozen, a moment goes by its part alone.
			if (!bIsFrozen)
			{
				Playback.GoOnFrom(Played, ShowSeconds, Stood, false);
			}

			Programmer.PlayOver(Part.Score, Before, Before);
			LookAheadAnew();
			++Changes;

			return;
		}

		StandAt(bGoesOn ? Playback.MomentAt(Stood, Stood.Position()) : Playback.Within(Stood));
		Programmer.PlayOver(Part.Score, Before, BeatNow());
		Confetti.Clear();

		if (bGoesOn || (!Stands.IsDark() && Stands.Position() == Stood.Position()))
		{
			Playback.GoOnFrom(Played, ShowSeconds, Stands, Stands.Seconds <= Playback.FirstSeconds());
		}
		else
		{
			LeftInAir.Clear();
		}

		// The sound knows no score: where the moment stays it plays on, under a changed one as in the opening.
		if (!Stands.OpeningSeconds && (Stands.IsDark() || Stands.Seconds != Stood.Seconds))
		{
			++JumpCount;
		}

		PreRoll();
		LookAheadAnew();
		++Changes;
	}

	void FDesk::PlayPart(const FShowPart& Part, const FPerihelionTransport& Command, const bool bWaitsForWarning)
	{
		const double Before = BeatNow();
		const bool bIsToWait = bWaitsForWarning && !bIsWarningGiven;
		Playback.Play(Part);
		bIsFrozen = false;
		bWaitsToPlay = bIsToWait && Command.bIsPlaying;
		Transport = {.bIsPlaying = Command.bIsPlaying && !bIsToWait, .Rate = Command.Rate.Get(Transport.Rate)};
		StandAt(Playback.MomentInShow({}, Command.Seconds.Get(Playback.FirstSeconds())));
		Programmer.PlayOver(Part.Score, Before, BeatNow());
		Confetti.Clear();
		JumpTo(Now());
	}

	void FDesk::FollowWith(TOptional<FFollowing> InFollowing)
	{
		Following = MoveTemp(InFollowing);

		if (Stands.IsPause() && !Following)
		{
			StandAt(Now());
			++Changes;
		}
	}

	uint32 FDesk::Turns() const
	{
		return TurnCount;
	}

	bool FDesk::HasActAfter() const
	{
		return Playback.HasActAfter(Now(), NextActEntrySeconds);
	}

	bool FDesk::WaitsToPlay() const
	{
		return bWaitsToPlay;
	}

	FDesk::ECrossing FDesk::Cross(const FShowMoment& Before, const double Position)
	{
		if (!Following)
		{
			return ECrossing::None;
		}

		FShowMoment Dark = Before.IsDark() ? Before : Playback.AfterEnd(Playback.SinceSoundEnded(Before, Position));

		if (Before.IsDark())
		{
			Dark.OverSeconds += Position - Before.Position();
		}

		// The light ends on a step of the desk, which may fall a little before the sound's last frame: it is dark from
		// there on, and the time in the dark is counted from the sound all the same.
		if (!Dark.IsDark() || (Dark.OverSeconds < -ShowSteps::RoundingSeconds && !Playback.MomentAt(Before, Position).IsDark()))
		{
			return ECrossing::None;
		}

		const double PastPause = Dark.OverSeconds - Following->PauseSeconds;

		if (!Following->Part || PastPause < -ShowSteps::RoundingSeconds)
		{
			Dark.WaitedSeconds = FMath::Max(PastPause, 0.0);
			StandAt(Dark);

			return ECrossing::Dark;
		}

		// One that the stage waited for in the dark is late already, and is played from its first moment all the same.
		const bool bWasWaitedFor = Before.IsDark() && Before.OverSeconds > Following->PauseSeconds;
		Turn(bWasWaitedFor ? 0.0 : FMath::Max(PastPause, 0.0), Position - Before.Position());

		return ECrossing::Turned;
	}

	void FDesk::Turn(const double Past, const double Moved)
	{
		const double Before = BeatNow();
		const FEffectDevicesState Devices = AgedDevices(ShowStateAt(Now()).Effects.Devices, Heads.ClockAt(SinceStep) + Moved);
		FShowPart Part = *Following->Part;
		Part.StartsAt = Playback.NextStartsAt(Part, Following->PauseSeconds);
		Following.Reset();
		const FPlayback Played = Playback;
		Playback.Play(Part);
		// A fast show may move on by more in a frame than a short part lasts.
		StandAt(Playback.MomentInShow({}, FMath::Min(Playback.FirstSeconds() + Past, Playback.LastStep())));
		Programmer.PlayOver(Part.Score, Before, BeatNow());
		Confetti.Clear();

		// A part that was too short to fly home from, or whose score changed near its end, leaves the crane on its way.
		Playback.GoOnFrom(Played, Playback.ShowSeconds(Stands) + Played.AheadSeconds(), Stands, true);
		++TurnCount;
		PreRoll();
		LeftInAir.Take(Devices, Heads.ClockAt(SinceStep));
		LookAheadAnew();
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
		if (Stands.IsOver())
		{
			Transport.bIsPlaying = bIsWarningGiven;
			bWaitsToPlay = !bIsWarningGiven;
		}

		JumpTo({.Seconds = Playback.Wrapped(Playback.IntoActAfter(Now(), NextActEntrySeconds))});
	}

	void FDesk::JumpTo(const FShowMoment& Moment)
	{
		StandAt(Moment);
		bIsNameDue = false;
		++JumpCount;
		Playback.StartAnew();
		LeftInAir.Clear();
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
		const bool bWereDevicesShowing = !bIsShowMoving && EffectDevices::IsAnyShowing(AgedDevices(Firings.Latest(), Heads.ClockAt(SinceStep)));
		const double Moved = bIsShowMoving ? MoveOn(World) : World;

		if (!bIsShowMoving && Stands.IsOver() && World > 0.0)
		{
			Stands.OverSeconds += World;
			++Changes;
		}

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
			TargetAt(StepMoment(), DeviceSeconds, Hoists.HeightsAt(MechanicsStepSeconds));
			PlayLights(DeviceSeconds);
			// The hoists hang where they are asked to at the step's end, so
			// a truss that is asked for no more than they lift keeps up.
			const bool bAreHoistsMoving = Hoists.Run(HoistHeights, MechanicsStepSeconds);
			bIsRigMoving = bAreHeadsMoving || bAreHoistsMoving || bAreExposuresMoving;
		}

		if (bIsShowMoving || Stands.IsOver())
		{
			TakeDevices(false);
		}

		if (bIsShowMoving)
		{
			bHasShowRun |= Moved > 0.0;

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
		const ECrossing Crossing = Cross(Before, Before.Position() + Moved);

		if (Crossing != ECrossing::None)
		{
			++Changes;

			return Crossing == ECrossing::Turned ? 0.0 : Moved;
		}

		const FShowMoment After = Playback.MomentAt(Before, Before.Position() + Moved);
		StandAt(After);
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
		return Stands.Seconds;
	}

	double FDesk::Rate() const
	{
		return Transport.Rate;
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
		return AskedAt(Now(), Heads.ClockAt(SinceStep), Hoists.HeightsAt(SinceStep), Measured);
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
		Shown.DeviceSeconds = Heads.ClockAt(SinceStep);
		Shown.Show.Effects.Devices = AgedDevices(Shown.Show.Effects.Devices, Shown.DeviceSeconds);
		Shown.AirSeconds = ShowSteps::Wrapped(AmbientSeconds(), StageAirLayout::AirLoopSeconds);
		Lights.Show(Shown, *Asked);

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
		State.Phase = PhaseOf(Moment);
		State.OpeningSecondsLeft = bIsOpening ? Opening::LengthSeconds - Moment.Position() : 0.0;
		// A track that was taken up in the dark after another is over with that one.
		State.Seconds = Moment.IsDark() ? Playback.LengthSeconds() : Moment.Seconds;
		State.LengthSeconds = Playback.LengthSeconds();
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
		return ShowStateAt(Stands.IsDark() ? Stands : FShowMoment{.Seconds = Stands.Seconds}).Clock.Beat;
	}

	FShowMoment FDesk::Now() const
	{
		return Stands;
	}

	double FDesk::AmbientSeconds() const
	{
		return Playback.ShowSeconds(Now());
	}

	FCranePose FDesk::Crane() const
	{
		return Playback.CraneAt(Now());
	}

	FStringView FDesk::Announcement() const
	{
		return Now().IsOpening() ? FStringView(OpeningAnnouncement) : FStringView();
	}

	FShowMoment FDesk::StepMoment() const
	{
		FShowMoment Moment = Now();

		if (Moment.IsDark())
		{
			// No head still shines from a step before the dark, but what was fired is as old as at the step.
			Moment.OverSeconds -= IsShowMoving() || Moment.IsOver() ? SinceStep : 0.0;

			return Moment;
		}

		return IsShowMoving() ? Playback.MomentAt(Moment, MomentOf(ShowSteps::Nearest(Moment.Position() - SinceStep))) : Moment;
	}

	FShowState FDesk::ShowStateAt(const FShowMoment& Moment) const
	{
		return Programmer.StateOver(Playback.StateAt(Moment), Transport.Rate);
	}

	FShowFrame FDesk::AskedAt(const FShowMoment& Moment, const FDeviceSeconds DeviceSeconds, const FHoistMechanics::FHeights& Hung, FMeasuredPicture& Picture) const
	{
		FShowFrame Frame = UnderHeadsAt(Moment, DeviceSeconds, Hung);
		Programmer.LayHeadsAndScreens(Frame, Picture);

		return Frame;
	}

	FShowFrame FDesk::UnderHeadsAt(const FShowMoment& Moment, const FDeviceSeconds DeviceSeconds, const FHoistMechanics::FHeights& Hung) const
	{
		return Programmer.FrameUnderHeads(ShowStateAt(Moment), DeviceSeconds, IsShowMoving() ? 0.0 : FMath::Max(DeviceSeconds - StoodSince, 0.0), &Hung);
	}

	void FDesk::TargetAt(const FShowMoment& Moment, const FDeviceSeconds DeviceSeconds, const FHoistMechanics::FHeights& Hung)
	{
		FShowFrame Frame = AskedAt(Moment, DeviceSeconds, Hung, Measured);
		// In a show that stands the devices run on, so the limit on flicker sees a burst burn out and another begin.
		Frame.Show.Effects.Devices = AgedDevices(Frame.Show.Effects.Devices, DeviceSeconds);
		Target(MoveTemp(Frame));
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
		const bool bDoClipsPlay = bIsShowMoving && Playback.HasClips();
		// On the heap: a look is over a megabyte, and Linux runs the game on the process's own stack of eight.
		const TSharedRef<FLookAhead> Look = MakeShareable(new FLookAhead{
			.Programmer = Programmer,
			.Playback = Playback,
			.Lights = Lights,
			.Under = bIsOpening ? Programmer.FrameUnderHeads(ShowStateAt(From), DeviceSeconds, 0.0) : UnderHeadsAt(Moment, DeviceSeconds, Hoists.HeightsAt(SinceStep)),
			.Measured = Measured,
			.Step = {.DeviceSeconds = DeviceSeconds, .DeviceSpeed = bIsShowMoving ? Transport.Rate : 1.0},
			.From = From,
			.Rate = bIsShowMoving ? Transport.Rate : 0.0,
		});

		FEffectDevicesState& Devices = Look->Under.Show.Effects.Devices;
		Devices = bIsOpening ? Devices : AgedDevices(Devices, DeviceSeconds);

		if (bIsOpening)
		{
			// By then the room stands in the dark before the hit, and
			// what it flashed before the opening lies as far back.
			const FDeviceSeconds DarkSeconds = DeviceSeconds - MechanicsStepSeconds;
			Look->Lights.Play(AskedAt(Playback.MomentAt(Moment, Opening::LengthSeconds - MechanicsStepSeconds), DarkSeconds, Hoists.HeightsAt(SinceStep), Look->Measured), {.DeviceSeconds = DarkSeconds, .WorldSeconds = UntilShow, .DeviceSpeed = 1.0});
		}

		if (!bIsRinging && !bDoClipsPlay && (!bIsShowMoving || !Programmer.DoPicturesRun(Look->Under.Show.Clock.Beat)))
		{
			Forecaster.Tell(Look->WouldHoldBack(false));

			return Forecaster.Forecast();
		}

		if (const int32 Step = ShowSteps::Nearest(Stands.Seconds); !Pictures || !Pictures->Serves(Step, bIsRinging))
		{
			Pictures = MakeShared<FPicturesAhead>(Programmer, Playback, From, Transport.Rate);
		}

		// The pictures, and all that Clips light, take far longer than a command may.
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
		TakeDevices(bHasShowRun);
	}

	void FDesk::TakeDevices(const bool bIsAnew)
	{
		const FShowMoment Moment = Now();
		const FDeviceSeconds Clock = Heads.ClockAt(SinceStep);
		const FEffectDevicesState Devices = ShowStateAt(Moment).Effects.Devices;

		/**
		 * The devices as the show has them at a moment of it.
		 */
		const auto DevicesAt = [this](const double Seconds) {
			return ShowStateAt({.Seconds = Seconds}).Effects.Devices;
		};

		if (bIsAnew)
		{
			Firings.Rebuild(Devices, Moment, Clock, DevicesAt);
			bHasShowRun = false;

			if (Confetti.IsJump(Moment.SinceStart(), Playback.LengthSeconds()))
			{
				Confetti.Clear();
			}
		}
		else
		{
			Firings.Follow(Devices, Moment, Clock, DevicesAt);
		}

		Confetti.Follow(Devices.Confetti, Moment.SinceStart(), Clock);
	}

	FEffectDevicesState FDesk::AgedDevices(FEffectDevicesState Devices, const FDeviceSeconds DeviceSeconds) const
	{
		FEffectDevicesState Aged = Firings.Shown(MoveTemp(Devices), DeviceSeconds);
		Aged.Confetti = Confetti.Shown(Aged.Confetti, DeviceSeconds);

		return LeftInAir.Shown(MoveTemp(Aged), DeviceSeconds);
	}

	const FDeviceHistory& FDesk::DeviceFirings() const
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
		const int32 Earliest = Last - FMath::RoundToInt32(PreRollSeconds * MechanicsStepsASecond);
		// A part that follows another has nothing before its first moment: its heads
		// rest there, and the desk goes over into it in no more time than a step takes.
		const int32 First = Playback.FollowsOn() ? FMath::Max(Earliest, FMath::FloorToInt32(Playback.FirstSeconds() * MechanicsStepsASecond)) : Earliest;

		// The programmer's flashes run on across the jump, and the limit on flicker goes on counting: a jump lifts
		// neither. Frozen, the lights are those of the run-up alone, so a moment always looks the same.
		StoodSince = FDeviceSeconds(Position);
		const double SetBy = StoodSince - Heads.ClockAt(SinceStep);
		Programmer.OnClockSet(SetBy);
		LeftInAir.OnClockSet(SetBy);

		if (bIsFrozen)
		{
			Playback.StartAnew();
			LeftInAir.Clear();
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
		TArray<FMeasuredPicture> Known = MoveTemp(RunUpPictures);
		RunUpPictures.Reset();
		RunUpPictures.SetNum(Run.Num());

		for (int32 Step = 0; Step < Run.Num(); ++Step)
		{
			if (const int32 Before = First + Step - RunUpFirst; Known.IsValidIndex(Before))
			{
				RunUpPictures[Step] = MoveTemp(Known[Before]);
			}
		}

		RunUpFirst = First;
		const TArray<FHoistMechanics> Hung = HoistsUpTo(Moment, First, Last);
		Programmer.RunUpTo(BeatNow());
		// Nothing leads up to the end: the stage stands dark there, and no head still shines from a
		// step before it. What was fired is as old as at the run's last step.
		FShowMoment Dark = Moment;
		Dark.OverSeconds -= Position - MomentOf(Last);
		ParallelFor(Run.Num(), [this, &Run, &Hung, &Moment, &Dark, First](const int32 Step) {
			const double Clock = MomentOf(First + Step);
			Run[Step] = AskedAt(Moment.IsDark() ? Dark : Playback.MomentAt(Moment, Clock), FDeviceSeconds(Clock), Hung[Step].HeightsAt(0.0), RunUpPictures[Step]);
		});
		Programmer.RunUpTo({});

		// The heads' clock reaches the moment as they do, so a strobe's phase there is the moment's.
		Heads.Settle(MakeArrayView(Run[0].Fixtures.GetData(), FixtureCount), FDeviceSeconds(MomentOf(First)));
		// A step takes them to what the one before it asked for.
		Heads.RunThrough(MakeArrayView(Run).LeftChop(1));
		Target(MoveTemp(Run[0]));
		Exposures.Settle(ExposuresAsked);
		FHoistMechanics::FHeights HeightsBefore = HoistHeights;

		for (int32 Step = First + 1; Step <= Last; ++Step)
		{
			HeightsBefore = HoistHeights;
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

		// The trusses that follow what they are asked hang there, moving on with a show that plays. In a show that
		// stands they stand where the moment has them, between two steps too. The others are on their way.
		if (IsShowMoving())
		{
			Hoists.Settle(HeightsBefore, HoistHeights, MechanicsStepSeconds);
		}
		else
		{
			const FHoistMechanics::FHeights Standing = FHoistMechanics::HeightsOf(Targets());
			Hoists.Settle(Standing, Standing, MechanicsStepSeconds);
		}

		Hoists.TakeTravelling(Hung.Last());
		SinceStep = Position - MomentOf(Last);
		bIsRigMoving = true;
		TakeDevices(true);
	}

	TArray<FHoistMechanics> FDesk::HoistsUpTo(const FShowMoment& Moment, const int32 First, const int32 Last) const
	{
		const int32 Begins = Playback.FollowsOn() ? FMath::FloorToInt32(Playback.FirstSeconds() * MechanicsStepsASecond) : MIN_int32;

		// The last step's first, so that a run-up from further back only adds to them.
		TArray<FHoistMechanics::FHeights> Heights;
		// A frame is large, and the trusses are little of it: each thread fills one of its own again and again.
		TArray<FShowFrame> Frames;

		for (double Seconds = FHoistMechanics::LongestWaySeconds();; Seconds *= 2.0)
		{
			const int32 From = FMath::Max(First - FMath::CeilToInt32(Seconds * MechanicsStepsASecond), Begins);
			const int32 Known = Heights.Num();
			Heights.SetNumUninitialized(Last - From + 1);
			ParallelForWithTaskContext(Frames, Heights.Num() - Known, [this, &Heights, &Moment, Last, Known](FShowFrame& Frame, const int32 Index) {
				const int32 Back = Known + Index;
				Programmer.Hang(ShowStateAt(Moment.IsDark() ? Moment : Playback.MomentAt(Moment, MomentOf(Last - Back))), Frame);
				Heights[Back] = FHoistMechanics::HeightsOf(Frame);
			});

			TStaticArray<FHoistMechanics, 2> Runs = FHoistMechanics::Extremes();

			if (From == Begins)
			{
				Runs[0].Settle(Heights.Last(), Heights.Last(), MechanicsStepSeconds);
				Runs[1] = Runs[0];
			}

			for (FHoistMechanics& Run : Runs)
			{
				Run.RunThrough(MakeArrayView(Heights).RightChop(Last - First), MechanicsStepSeconds);
			}

			// A show that goes round without an end has no start to run up from, so a whole round of it is enough.
			if (Runs[0].HangsLike(Runs[1]) || Seconds > Playback.LengthSeconds() + Opening::LengthSeconds + FHoistMechanics::LongestWaySeconds())
			{
				TArray<FHoistMechanics> Steps{Runs[0]};

				for (int32 Back = Last - First - 1; Back >= 0; --Back)
				{
					Steps.Add_GetRef(FHoistMechanics(Steps.Last())).Run(Heights[Back], MechanicsStepSeconds);
				}

				return Steps;
			}
		}
	}
}
