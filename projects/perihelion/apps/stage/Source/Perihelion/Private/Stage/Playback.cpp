#include "Stage/Playback.h"

#include "Algo/Find.h"

#include "Score/Music.h"
#include "Score/Opening.h"
#include "Stage/ShowSteps.h"

namespace Perihelion
{
	FPlayback::FPlayback(TSharedRef<const IScoreSource> InScore, const TOptional<double> ForSeconds)
		: ScoreSource(MoveTemp(InScore)), Length(ShowSteps::MomentOf(ShowSteps::From(ForSeconds.Get(ScoreSource->LengthSeconds())))), OpeningSource(MakeShared<FOpeningSource>(ScoreSource))
	{
		// Each time round would else sample the show a little off the steps of the time before.
		check(ScoreSource->LengthSeconds() == ShowSteps::MomentOf(ShowSteps::Nearest(ScoreSource->LengthSeconds())));
		check(Length > 0.0);
	}

	void FPlayback::Play(TSharedRef<const IScoreSource> Score, const TOptional<double> ForSeconds)
	{
		TSharedPtr<const FWallName> Name = OpeningName();
		*this = FPlayback(MoveTemp(Score), ForSeconds);
		NameOpening(MoveTemp(Name));
	}

	bool FPlayback::IsOf(const IScoreSource& Score) const
	{
		return &ScoreSource.Get() == &Score;
	}

	FShowMoment FPlayback::Within(const FShowMoment& Moment) const
	{
		return Moment.Seconds < Length ? Moment : FShowMoment{.Seconds = ShowSteps::MomentOf(ShowSteps::Nearest(Length) - 1)};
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
		return Moment.OpeningSeconds ? OpeningSource->StateAt(*Moment.OpeningSeconds) : ScoreSource->StateAt(InScore(Moment.Seconds));
	}

	FShowMoment FPlayback::MomentAt(const FShowMoment& Run, const double Position) const
	{
		if (!Run.OpeningSeconds)
		{
			return {.Seconds = Wrapped(Position)};
		}

		const double SinceStart = FMath::Max(Position, 0.0);
		const double InShow = FMath::Max(SinceStart - Opening::LengthSeconds, 0.0);

		if (InShow >= FMath::Min(Opening::RingSeconds, Length))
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
		return ShowSteps::Wrapped(Seconds, Length);
	}

	double FPlayback::InScore(const double Seconds) const
	{
		return ScoreSource->Wrapped(Seconds);
	}

	double FPlayback::LengthSeconds() const
	{
		return Length;
	}

	double FPlayback::NextActAfter(const FShowMoment& Moment) const
	{
		if (Moment.IsOpening())
		{
			return 0.0;
		}

		// Whole rounds are whole steps, which taking the rest off leaves a rounding beside them.
		const double Round = ShowSteps::MomentOf(ShowSteps::Nearest(Moment.Seconds - InScore(Moment.Seconds)));
		const double* const Next = Algo::FindByPredicate(ScoreSource->Music().ActStarts(), [&Moment, Round](const double Start) {
			return Round + Start > Moment.Seconds;
		});
		const double Start = Round + (Next ? *Next : ScoreSource->LengthSeconds());

		return Start < Length ? Start : 0.0;
	}
}
