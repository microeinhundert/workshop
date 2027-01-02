#include "Score/OpeningSource.h"

#include "Score/Opening.h"
#include "Score/OpeningHit.h"
#include "Screens/OpeningPictures.h"
#include "Screens/ScreenPictures.h"

namespace Perihelion
{
	FOpeningSource::FOpeningSource(TSharedRef<const IScoreSource> InInto, TSharedPtr<const FWallName> InName) : Into(MoveTemp(InInto)), Shown(MoveTemp(InName))
	{
	}

	const TSharedPtr<const FWallName>& FOpeningSource::Name() const
	{
		return Shown;
	}

	const FMusic& FOpeningSource::Music() const
	{
		return Into->Music();
	}

	void FOpeningSource::FollowBeat(FShowState& State) const
	{
		Into->FollowBeat(State);
	}

	FShowState FOpeningSource::MakeState(const double Seconds) const
	{
		FShowState State = Opening::StateInto(*Into, Seconds);
		State.Screens.OpeningName = Shown;

		return State;
	}

	void FOpeningSource::Hang(FShowFrame& Frame) const
	{
		if (Opening::IsPlaying(Frame.Show))
		{
			Opening::Hang(*Into, Frame);
		}
		else
		{
			Into->Hang(Frame);
		}
	}

	void FOpeningSource::Light(FShowFrame& Frame, const TConstArrayView<TOptional<int32>> WaitingGobos) const
	{
		if (Opening::IsPlaying(Frame.Show))
		{
			Opening::Light(*Into, Frame);
		}
		else
		{
			Into->Light(Frame, WaitingGobos);
			Opening::RingOn(Frame);
		}
	}

	TArray<FScreenUseDrawing> FOpeningSource::PicturesFrom(const FScreenState& Screens, const FShowClock& Clock) const
	{
		const double Remaining = Screens.OpeningBeat ? OpeningPictures::RemainingAt(*Screens.OpeningBeat) : 0.0;

		if (Remaining >= 1.0)
		{
			return ScreenPictures::OpeningOf(Screens, *Screens.OpeningBeat);
		}

		TArray<FScreenUseDrawing> Pictures = Into->PicturesFrom(Screens, Clock);

		if (Remaining > 0.0)
		{
			for (FScreenUseDrawing& Ringing : ScreenPictures::OpeningOf(Screens, *Screens.OpeningBeat))
			{
				Ringing.Crossing = ScreenText::StageCrossingCross;
				Ringing.Crossed = static_cast<float>(Remaining);
				Pictures.Add(MoveTemp(Ringing));
			}
		}

		return Pictures;
	}
}
