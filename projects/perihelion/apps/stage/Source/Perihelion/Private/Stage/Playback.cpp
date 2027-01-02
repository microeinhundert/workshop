#include "Stage/Playback.h"

#include "Algo/Find.h"

#include "Score/Music.h"
#include "Score/Opening.h"
#include "Stage/ShowSteps.h"

namespace Perihelion
{
	FPlayback::FPlayback(TSharedRef<const IScoreSource> InScore, const TOptional<double> ForSeconds) : FPlayback(FShowPart{.Score = MoveTemp(InScore), .ForSeconds = ForSeconds})
	{
	}

	FPlayback::FPlayback(const FShowPart& Part)
		: ScoreSource(Part.Score), Length(ShowSteps::MomentOf(ShowSteps::From(Part.ForSeconds.Get(ScoreSource->LengthSeconds())))), SoundEndsAt(Part.SoundEndsAt.Get(Part.ForSeconds.Get(Length))), EntersAt(Part.EntersAt),
		  Own{.Crane = MakeShared<FCraneFlight>(*ScoreSource, FirstSeconds(), FliesUntil(), !Part.ForSeconds), .StartSeconds = Part.StartsAt}, OpeningSource(MakeShared<FOpeningSource>(ScoreSource))
	{
		// Each time round would else sample the show a little off the steps of the time before.
		check(ScoreSource->LengthSeconds() == ShowSteps::MomentOf(ShowSteps::Nearest(ScoreSource->LengthSeconds())));
		check(Length > 0.0);

		if (Part.ForSeconds)
		{
			EndSource = MakeShared<FEndSource>(ScoreSource, this->InScore(LastStep()));
		}
	}

	void FPlayback::Play(const FShowPart& Part)
	{
		TSharedPtr<const FWallName> Name = OpeningName();
		*this = FPlayback(Part);
		NameOpening(MoveTemp(Name));
	}

	bool FPlayback::IsOf(const IScoreSource& Score) const
	{
		return &ScoreSource.Get() == &Score;
	}

	bool FPlayback::HasClips() const
	{
		return ScoreSource->HasClips();
	}

	FShowMoment FPlayback::Within(const FShowMoment& Moment) const
	{
		if (Moment.Seconds >= Length - ShowSteps::RoundingSeconds)
		{
			return InShow(EndSource ? Length : LastStep());
		}

		return Moment.Seconds < FirstSeconds() ? InShow(FirstSeconds()) : Moment;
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
		if (Moment.IsDark())
		{
			return Moment.Ended->StateAt(Moment.OverSeconds);
		}

		return Moment.OpeningSeconds ? OpeningSource->StateAt(*Moment.OpeningSeconds) : ScoreSource->StateAt(InScore(Moment.Seconds));
	}

	FShowMoment FPlayback::MomentAt(const FShowMoment& Run, const double Position) const
	{
		if (Run.IsDark() && Position >= Run.Seconds)
		{
			return {.Seconds = Run.Seconds, .Ended = Run.Ended, .OverSeconds = Position - Run.Seconds, .bGoesOn = Run.bGoesOn, .WaitedSeconds = Run.WaitedSeconds};
		}

		if (!Run.OpeningSeconds)
		{
			return InShow(Position);
		}

		const double SinceStart = FMath::Max(Position, 0.0);
		const double Seconds = FMath::Max(SinceStart - Opening::LengthSeconds, 0.0);

		if (Seconds >= FMath::Min(Opening::RingSeconds, Length))
		{
			return InShow(Seconds);
		}

		return {.Seconds = Seconds, .OpeningSeconds = SinceStart};
	}

	FShowMoment FPlayback::InShow(const double Seconds) const
	{
		if (!EndSource)
		{
			return {.Seconds = Wrapped(Seconds)};
		}

		// A hair before the end is the end, or the score would show its first beat there.
		if (Seconds >= Length - ShowSteps::RoundingSeconds)
		{
			return {.Seconds = Length, .Ended = EndSource, .OverSeconds = FMath::Max(Seconds - Length, 0.0)};
		}

		return {.Seconds = FMath::Max(Seconds, FirstSeconds())};
	}

	double FPlayback::FirstSeconds() const
	{
		return EntersAt.Get(0.0);
	}

	bool FPlayback::FollowsOn() const
	{
		return EntersAt.IsSet();
	}

	double FPlayback::SinceSoundEnded(const FShowMoment& Run, const double Position) const
	{
		return Position - (Run.OpeningSeconds ? Opening::LengthSeconds : 0.0) - SoundEndsAt;
	}

	FShowMoment FPlayback::AfterEnd(const double Seconds) const
	{
		return {.Seconds = Length, .Ended = EndSource, .OverSeconds = Seconds};
	}

	double FPlayback::LastStep() const
	{
		return ShowSteps::MomentOf(ShowSteps::Nearest(Length) - 1);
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

	double FPlayback::SinceFirstBeat(const FShowMoment& Moment) const
	{
		if (Moment.IsOpening())
		{
			return Moment.Position() - Opening::LengthSeconds;
		}

		// A pause is counted from the end of the sound, and the dark after the show from that of the light.
		return (Moment.IsPause() ? SoundEndsAt + Moment.OverSeconds : Moment.SinceStart()) - Moment.WaitedSeconds;
	}

	double FPlayback::ShowSeconds(const FShowMoment& Moment) const
	{
		return Course().StartSeconds + SinceFirstBeat(Moment);
	}

	double FPlayback::NextStartsAt(const FShowPart& Next, const double PauseSeconds) const
	{
		return Course().StartSeconds + SoundEndsAt + PauseSeconds - Next.EntersAt.Get(0.0);
	}

	void FPlayback::GoOnFrom(const FPlayback& Before, const double AtShowSeconds, const FShowMoment& Stands)
	{
		const TSharedRef<const FCraneFlight>& Old = Before.Course().Crane;
		const double Flown = Before.InFlight(AtShowSeconds);
		const double Seconds = SinceFirstBeat(Stands);
		FCourse Next{.Crane = Own.Crane, .StartSeconds = AtShowSeconds - Seconds};

		if (Stands.IsDark())
		{
			// Nothing is flown in the dark but what the part that ended left.
			Next.Crane = Old;
			Next.CraneAheadSeconds = Flown - Seconds;
		}
		else if (!Stands.IsOpening())
		{
			Next.Crane = MakeShared<FCraneFlight>(*ScoreSource, Seconds, FliesUntil(), *Old, Flown);
		}

		GoingOn = MoveTemp(Next);
	}

	void FPlayback::StartAnew()
	{
		GoingOn.Reset();
	}

	void FPlayback::Follow(const FShowMoment& From, const FShowMoment& To)
	{
		if (!GoingOn)
		{
			return;
		}

		if (From.IsDark() && !To.IsDark())
		{
			StartAnew();
		}
		else if (!From.IsOpening() && To.Seconds < From.Seconds)
		{
			const FPlayback Before = *this;
			const double Show = ShowSeconds(To) + Length;
			GoOnFrom(Before, Show, To);
			GoingOn->Crane = Before.IsCraneHomeAt(Show) ? Own.Crane : GoingOn->Crane;
		}
	}

	bool FPlayback::IsCraneHomeAt(const double AtShowSeconds) const
	{
		return Course().Crane->IsHomeAt(InFlight(AtShowSeconds));
	}

	const FPlayback::FCourse& FPlayback::Course() const
	{
		return GoingOn ? *GoingOn : Own;
	}

	double FPlayback::InFlight(const double AtShowSeconds) const
	{
		return AtShowSeconds - Course().StartSeconds + Course().CraneAheadSeconds;
	}

	double FPlayback::FliesUntil() const
	{
		return FMath::Min(Length, SoundEndsAt);
	}

	FCranePose FPlayback::CraneAt(const FShowMoment& Moment) const
	{
		return Course().Crane->At(SinceFirstBeat(Moment) + Course().CraneAheadSeconds, ShowSeconds(Moment));
	}

	double FPlayback::NextActStart(const double Seconds) const
	{
		// Whole rounds are whole steps, which taking the rest off leaves a rounding beside them.
		const double Round = ShowSteps::MomentOf(ShowSteps::Nearest(Seconds - InScore(Seconds)));
		const double* const Next = Algo::FindByPredicate(ScoreSource->Music().ActStarts(), [Seconds, Round](const double Start) {
			return Round + Start > Seconds;
		});

		return Round + (Next ? *Next : ScoreSource->LengthSeconds());
	}

	bool FPlayback::HasActAfter(const FShowMoment& Moment, const double EntrySeconds) const
	{
		return !Moment.IsDark() && (Moment.IsOpening() || NextActStart(Moment.Seconds) + EntrySeconds < Length);
	}

	double FPlayback::IntoActAfter(const FShowMoment& Moment, const double EntrySeconds) const
	{
		if (Moment.IsOpening() || Moment.IsDark())
		{
			return FirstSeconds() + EntrySeconds;
		}

		const double Entry = NextActStart(Moment.Seconds) + EntrySeconds;

		return Entry < Length ? Entry : FirstSeconds() + EntrySeconds;
	}
}
