#include "Stage/Desk.h"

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

	void FDesk::SetTransport(const FPerihelionTransport& Command)
	{
		Transport.Seconds = Wrapped(Command.Seconds);
		Transport.bIsPlaying = Command.bIsPlaying;
		Transport.Rate = Command.Rate;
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

		++Changes;
	}

	void FDesk::SetShow(const FPerihelionShowParameters& Command)
	{
		Programmer.Program(Command);
		++Changes;
	}

	void FDesk::SetFixtures(const FPerihelionFixtures& Command)
	{
		Programmer.Program(Command);
		++Changes;
	}

	void FDesk::SetTrusses(const FPerihelionTrusses& Command)
	{
		Programmer.Program(Command);
		++Changes;
	}

	void FDesk::SetLasers(const FPerihelionLasers& Command)
	{
		Programmer.Program(Command);
		++Changes;
	}

	void FDesk::SetView(const FPerihelionViewCommand& Command)
	{
		ViewCommand = Command;
		ViewCommand.Yaw = FRotator::NormalizeAxis(Command.Yaw);
		++Changes;
	}

	void FDesk::NextAct()
	{
		const int32 CurrentAct = FMath::FloorToInt32(Transport.Seconds / ActSeconds);

		Transport.Seconds = Wrapped((CurrentAct + 1) * ActSeconds + NextActEntrySeconds);
		++Changes;
	}

	void FDesk::Advance(const double WorldSeconds)
	{
		const double Step = FMath::Min(WorldSeconds, LongestStepSeconds) * Transport.Rate;

		if (Transport.bIsPlaying && Step > 0.0)
		{
			Transport.Seconds = Wrapped(Transport.Seconds + Step);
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

	FShowFrame FDesk::Frame() const
	{
		return Programmer.FrameOver(ShowState());
	}

	FPerihelionStageState FDesk::State() const
	{
		FShowFrame Shown;
		Shown.Show = ShowState();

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

	FShowState FDesk::ShowState() const
	{
		FShowState Playback = Score::StateAt(Transport.Seconds, ViewCommand.View == EPerihelionView::Solo);
		Playback.Clock.Tempo = Score::Tempo * Transport.Rate;

		return Programmer.StateOver(Playback);
	}
}
