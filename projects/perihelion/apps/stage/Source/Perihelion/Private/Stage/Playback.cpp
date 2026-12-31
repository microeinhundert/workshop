#include "Stage/Playback.h"

#include "Algo/Find.h"

#include "Score/Music.h"
#include "Score/Opening.h"
#include "Stage/ShowSteps.h"

namespace Perihelion
{
	FPlayback::FPlayback(TSharedRef<const IScoreSource> InScore) : ScoreSource(MoveTemp(InScore)), OpeningSource(MakeShared<FOpeningSource>(ScoreSource))
	{
		// Each time round would else sample the show a little off the steps of the time before.
		check(LengthSeconds() > 0.0 && LengthSeconds() == ShowSteps::MomentOf(ShowSteps::Nearest(LengthSeconds())));
	}

	void FPlayback::Play(TSharedRef<const IScoreSource> Score)
	{
		TSharedPtr<const FWallName> Name = OpeningName();
		*this = FPlayback(MoveTemp(Score));
		NameOpening(MoveTemp(Name));
	}

	FShowMoment FPlayback::Within(const FShowMoment& Moment) const
	{
		return Moment.Seconds < LengthSeconds() ? Moment : FShowMoment{.Seconds = ShowSteps::MomentOf(ShowSteps::Nearest(LengthSeconds()) - 1)};
	}

	void FPlayback::NameOpening(TSharedPtr<const FWallName> Name)
	{
		OpeningSource = MakeShared<FOpeningSource>(ScoreSource, MoveTemp(Name));
	}

	const TSharedPtr<const FWallName>& FPlayback::OpeningName() const
	{
		return OpeningSource->Name();
	}

	FShowState FPlayback::StateAt(const FShowMoment& Moment) const
	{
		return Moment.OpeningSeconds ? OpeningSource->StateAt(*Moment.OpeningSeconds) : ScoreSource->StateAt(Moment.Seconds);
	}

	FShowMoment FPlayback::MomentAt(const FShowMoment& Run, const double Position) const
	{
		if (!Run.OpeningSeconds)
		{
			return {.Seconds = Wrapped(Position)};
		}

		const double SinceStart = FMath::Max(Position, 0.0);
		const double InShow = FMath::Max(SinceStart - Opening::LengthSeconds, 0.0);

		if (InShow >= Opening::RingSeconds)
		{
			return {.Seconds = Wrapped(InShow)};
		}

		return {.Seconds = InShow, .OpeningSeconds = SinceStart};
	}

	FShowMoment FPlayback::MomentInShow(const FShowMoment& Run, const double Seconds) const
	{
		return MomentAt(Run, Run.OpeningSeconds ? Opening::LengthSeconds + Seconds : Seconds);
	}

	double FPlayback::Wrapped(const double Seconds) const
	{
		return ScoreSource->Wrapped(Seconds);
	}

	double FPlayback::LengthSeconds() const
	{
		return ScoreSource->LengthSeconds();
	}

	double FPlayback::NextActAfter(const FShowMoment& Moment) const
	{
		const double* const Next = Moment.IsOpening() ? nullptr : Algo::FindByPredicate(ScoreSource->Music().ActStarts(), [&Moment](const double Start) {
			return Start > Moment.Seconds;
		});

		return Next ? *Next : 0.0;
	}
}
