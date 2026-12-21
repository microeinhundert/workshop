#include "Stage/Desk.h"

#include "Algo/AnyOf.h"

#include "LaserBeams.h"

namespace Perihelion
{
	namespace
	{
		/** How far into the next act a jump lands, seconds. */
		constexpr double NextActEntrySeconds = 1.25;

		/** Every channel, in the order `Release` lists them. */
		constexpr EPerihelionChannel Channels[] = {EPerihelionChannel::Show, EPerihelionChannel::Fixtures, EPerihelionChannel::Trusses, EPerihelionChannel::Lasers};

		/** A moment wrapped into the score's loop. */
		double Wrapped(const double Seconds)
		{
			const double Wrapped = FMath::Fmod(Seconds, Score::LoopSeconds);

			return Wrapped < 0.0 ? Wrapped + Score::LoopSeconds : Wrapped;
		}

		/** The source a channel's values come from, by whether the programmer holds any of them. */
		EPerihelionControlSource SourceOf(const bool bIsAnyHeld)
		{
			return bIsAnyHeld ? EPerihelionControlSource::Programmer : EPerihelionControlSource::Playback;
		}
	}

	FDesk::FDesk()
	{
		HeadTargets.SetNum(FixtureCount);
		TargetHeadsAt(Transport.Seconds, HeadTargets);
		Heads.Settle(HeadTargets, Transport.Seconds);
	}

	void FDesk::SetTransport(const FPerihelionTransport& Command)
	{
		const double Seconds = Wrapped(Command.Seconds);
		const bool bIsJump = Seconds != Transport.Seconds;
		bIsFrozen = false;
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
		++Changes;
	}

	void FDesk::SetShow(const FPerihelionShowParameters& Command)
	{
		Programmer.Program(Command);
		Retarget();
		++Changes;
	}

	void FDesk::SetFixtures(const FPerihelionFixtures& Command)
	{
		Programmer.Program(Command);
		Retarget();
		++Changes;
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
		RelightLasers();
		++Changes;
	}

	void FDesk::SetView(const FPerihelionViewCommand& Command)
	{
		ViewCommand = Command;
		ViewCommand.Yaw = FRotator::NormalizeAxis(Command.Yaw);
		// The solo view's set has its own heads' looks.
		Retarget();
		++Changes;
	}

	void FDesk::NextAct()
	{
		const int32 CurrentAct = FMath::FloorToInt32(Transport.Seconds / ActSeconds);

		Transport.Seconds = Wrapped((CurrentAct + 1) * ActSeconds + NextActEntrySeconds);
		PreRoll();
		++Changes;
	}

	void FDesk::Freeze()
	{
		Transport.bIsPlaying = false;
		bIsFrozen = true;
		PreRoll();
		++Changes;
	}

	bool FDesk::IsFrozen() const
	{
		return bIsFrozen;
	}

	void FDesk::Advance(const double WorldSeconds)
	{
		// Frozen, nothing runs: the heads stay where the moment's pre-roll landed them, so a capture reads the same frame however long loading and shaders took.
		if (bIsFrozen)
		{
			return;
		}

		const double World = FMath::Clamp(WorldSeconds, 0.0, LongestStepSeconds);
		const bool bIsShowMoving = IsShowMoving();
		const bool bWereHeadsMoving = bAreHeadsMoving;

		if (bIsShowMoving && World > 0.0)
		{
			Transport.Seconds = Wrapped(Transport.Seconds + World * Transport.Rate);
			++Changes;
		}

		// The mechanics run in whole steps, each to the targets sampled at its start, so a moment's heads do not depend on the frames that led to it.
		SinceStep += bIsShowMoving ? World * Transport.Rate : World;

		while (SinceStep >= MechanicsStepSeconds)
		{
			bAreHeadsMoving = Heads.Run(HeadTargets, MechanicsStepSeconds);
			SinceStep -= MechanicsStepSeconds;
			TargetHeadsAt(bIsShowMoving ? Wrapped(Transport.Seconds - SinceStep) : Transport.Seconds, HeadTargets);
		}

		// Held by the desk, the devices run on: a moving or strobing head, and a lit laser's scanners, change what the stage shows.
		if (!bIsShowMoving && World > 0.0 && (bWereHeadsMoving || bAreHeadsMoving || bAreLasersLit))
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

	FShowFrame FDesk::Targets() const
	{
		return Programmer.FrameOver(ShowStateAt(Transport.Seconds));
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
		Shown.DeviceSeconds = Heads.ClockAt(SinceStep);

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
		State.ControlSource = SourceOf(bHoldsShow || bHoldsFixtures || bHoldsTrusses || bHoldsLasers);
		State.ShowSource = SourceOf(bHoldsShow);
		State.FixturesSource = SourceOf(bHoldsFixtures);
		State.TrussesSource = SourceOf(bHoldsTrusses);
		State.LasersSource = SourceOf(bHoldsLasers);

		return State;
	}

	FShowState FDesk::ShowStateAt(const double Seconds) const
	{
		FShowState Playback = Score::StateAt(Seconds, ViewCommand.View == EPerihelionView::Solo);
		Playback.Clock.Tempo = Score::Tempo * Transport.Rate;

		return Programmer.StateOver(Playback);
	}

	void FDesk::TargetHeadsAt(const double Seconds, const TArrayView<FFixtureState> Targets) const
	{
		const FShowFrame Asked = Programmer.FrameOver(ShowStateAt(Seconds));

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			Targets[Id] = Asked.Fixtures[Id];
		}
	}

	bool FDesk::IsShowMoving() const
	{
		return Transport.bIsPlaying && Transport.Rate > 0.0;
	}

	void FDesk::Retarget()
	{
		// Frozen, the heads land on the new targets as a jump to the moment would, which no time between commands changes.
		if (bIsFrozen)
		{
			PreRoll();
			return;
		}

		Heads.Run(HeadTargets, SinceStep);
		SinceStep = 0.0;
		TargetHeadsAt(Transport.Seconds, HeadTargets);
		// A run of no time moves nothing and says whether any head has somewhere to go.
		bAreHeadsMoving = Heads.Run(HeadTargets, 0.0);
		RelightLasers();
	}

	void FDesk::RelightLasers()
	{
		const FShowFrame Asked = Targets();
		bAreLasersLit = Algo::AnyOf(Asked.Lasers, [](const FLaserState& Laser) {
			return Laser.Level >= LaserBeams::DarkLevel;
		});
	}

	void FDesk::PreRoll()
	{
		const int32 Steps = FMath::RoundToInt32(PreRollSeconds / MechanicsStepSeconds);
		const double Start = Transport.Seconds - Steps * MechanicsStepSeconds;

		TargetHeadsAt(Wrapped(Start), HeadTargets);
		// The heads' clock reaches the moment as they do, so a strobe's phase there is the moment's.
		Heads.Settle(HeadTargets, Start);

		for (int32 Step = 1; Step <= Steps; ++Step)
		{
			Heads.Run(HeadTargets, MechanicsStepSeconds);
			TargetHeadsAt(Step == Steps ? Transport.Seconds : Wrapped(Start + Step * MechanicsStepSeconds), HeadTargets);
		}

		SinceStep = 0.0;
		bAreHeadsMoving = Heads.Run(HeadTargets, 0.0);
		RelightLasers();
	}
}
