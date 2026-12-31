#include "Score/PlaybackSource.h"

#include "Score/ScoreSource.h"

namespace Perihelion
{
	const IPlaybackSource& IPlaybackSource::Of(const FShowState& State)
	{
		return State.Source ? *State.Source : *Score::BuiltIn();
	}

	FShowState IPlaybackSource::StateAt(const double Seconds) const
	{
		FShowState State = MakeState(Seconds);
		State.Source = AsShared();

		return State;
	}

	FShowFrame IPlaybackSource::HungFrom(const FShowState& State) const
	{
		FShowFrame Frame;
		Frame.Show = State;
		Frame.DeviceSeconds = FDeviceSeconds(State.Clock.Seconds);
		Hang(Frame);

		return Frame;
	}

	FShowFrame IPlaybackSource::RigFrom(const FShowState& State) const
	{
		FShowFrame Frame = HungFrom(State);
		Light(Frame, {});

		return Frame;
	}
}
