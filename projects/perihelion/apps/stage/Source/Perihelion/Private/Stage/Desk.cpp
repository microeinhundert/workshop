#include "Stage/Desk.h"

namespace Perihelion
{
	namespace
	{
		/** The View's ranges, as `FPerihelionViewCommand` documents them. */
		constexpr double LowestPitch = -75.0;
		constexpr double HighestPitch = 70.0;
		constexpr double ClosestZoom = 7.0;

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
		Transport.Rate = FMath::Max(0.0, Command.Rate);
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
	}

	void FDesk::SetShow(const FPerihelionShowParameters& Command)
	{
		Programmer.Program(Command);
	}

	void FDesk::SetFixtures(const FPerihelionFixtures& Command)
	{
		Programmer.Program(Command);
	}

	void FDesk::SetTrusses(const FPerihelionTrusses& Command)
	{
		Programmer.Program(Command);
	}

	void FDesk::SetLasers(const FPerihelionLasers& Command)
	{
		Programmer.Program(Command);
	}

	void FDesk::SetView(const FPerihelionViewCommand& Command)
	{
		ViewCommand.View = Command.View;
		ViewCommand.Yaw = Command.Yaw;
		ViewCommand.Pitch = FMath::Clamp(Command.Pitch, LowestPitch, HighestPitch);
		ViewCommand.Zoom = FMath::Clamp(Command.Zoom, 1.0, ClosestZoom);
	}

	void FDesk::NextAct(const FPerihelionNextAct& Command)
	{
		const int32 CurrentAct = FMath::FloorToInt32(Transport.Seconds / ActSeconds);

		Transport.Seconds = Wrapped((CurrentAct + 1) * ActSeconds + NextActEntrySeconds);
	}

	void FDesk::Advance(const double WorldSeconds)
	{
		if (Transport.bIsPlaying)
		{
			Transport.Seconds = Wrapped(Transport.Seconds + FMath::Min(WorldSeconds, LongestStepSeconds) * Transport.Rate);
		}
	}

	double FDesk::Seconds() const
	{
		return Transport.Seconds;
	}

	int32 FDesk::Act() const
	{
		return ShowState().Clock.Act;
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
		const FShowClock Clock = ShowState().Clock;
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
