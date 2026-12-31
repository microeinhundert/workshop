#include "Score/Music.h"

#include "Algo/BinarySearch.h"

#include "Score.h"
#include "Stage/ShowSteps.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * What a beat may be short of by the rounding of its seconds alone, beats.
		 */
		constexpr double SameBeat = 1e-6;

		/**
		 * What two times that are the same differ by at most, once they are worked out in two ways, seconds.
		 */
		constexpr double SameSecond = 1e-9;
	}

	FMusic::FMusic(TArray<FTempoChange> InTempos, TArray<FMusicAct> InActs, const int32 InPhraseBeats, const TOptional<double> InLengthSeconds) : Acts(MoveTemp(InActs)), BeatsPerPhrase(InPhraseBeats)
	{
		check(!InTempos.IsEmpty() && InTempos[0].Beat == 0.0 && !Acts.IsEmpty() && BeatsPerPhrase > 0);

		for (const FTempoChange& Change : InTempos)
		{
			check(Change.Tempo > 0.0 && (Tempos.IsEmpty() || Change.Beat > Tempos.Last().Change.Beat));
			const double Seconds = Tempos.IsEmpty() ? 0.0 : SecondsAt(Change.Beat);
			Tempos.Add({.Change = Change, .Seconds = Seconds});
		}

		int32 Beat = 0;

		for (const FMusicAct& Each : Acts)
		{
			check(Each.Beats > 0);
			ActBeats.Add(Beat);
			ActSeconds.Add(SecondsAt(Beat));
			Beat += Each.Beats;
		}

		Length = ShowSteps::MomentOf(ShowSteps::From(InLengthSeconds.Get(SecondsAt(Beat))));
		check(Length > 0.0);
		End = BeatFromStart(Length);

		// One that starts between the last step and the end is never played.
		const int32 Begun = Algo::UpperBound(ActSeconds, LastSeconds() + SameSecond);
		Acts.SetNum(Begun);
		ActBeats.SetNum(Begun);
		ActSeconds.SetNum(Begun);
	}

	int32 FMusic::BeatCount() const
	{
		return FMath::Max(FMath::FloorToInt32(End + SameBeat), 1);
	}

	int32 FMusic::WholeBeatAt(const double Beat) const
	{
		return FMath::Clamp(FMath::FloorToInt32(Beat), 0, BeatCount() - 1);
	}

	double FMusic::EndBeat() const
	{
		return End;
	}

	double FMusic::LengthSeconds() const
	{
		return Length;
	}

	double FMusic::LastSeconds() const
	{
		return ShowSteps::MomentOf(ShowSteps::Nearest(Length) - 1);
	}

	int32 FMusic::LastAct() const
	{
		return Acts.Num() - 1;
	}

	int32 FMusic::LastBar() const
	{
		return FMath::FloorToInt32((BeatAt(LastSeconds()) + SameBeat) / Score::BeatsPerBar);
	}

	int32 FMusic::LastPhrase() const
	{
		int32 Before = 0;

		for (int32 Index = 0; Index < LastAct(); ++Index)
		{
			Before += FMath::DivideAndRoundUp(ActBeats[Index + 1] - ActBeats[Index], BeatsPerPhrase);
		}

		const double SinceAct = BeatAt(LastSeconds()) - ActBeats[LastAct()];

		return Before + FMath::Max(FMath::FloorToInt32((SinceAct + SameBeat) / BeatsPerPhrase), 0);
	}

	int32 FMusic::PhraseBeats() const
	{
		return BeatsPerPhrase;
	}

	TConstArrayView<double> FMusic::ActStarts() const
	{
		return ActSeconds;
	}

	const FMusicAct& FMusic::Act(const int32 Index) const
	{
		return Acts[FMath::Clamp(Index, 0, Acts.Num() - 1)];
	}

	double FMusic::BeatAt(const double Seconds) const
	{
		const double Rest = FMath::Fmod(Seconds, Length);

		return BeatFromStart(Rest < 0.0 ? Rest + Length : Rest);
	}

	double FMusic::BeatFromStart(const double Seconds) const
	{
		const int32 Next = Algo::UpperBoundBy(Tempos, Seconds, &FTempoSpan::Seconds);
		const FTempoSpan& Span = Tempos[FMath::Max(Next - 1, 0)];

		return Span.Change.Beat + (Seconds - Span.Seconds) * Span.Change.Tempo / 60.0;
	}

	double FMusic::SecondsAt(const double Beat) const
	{
		const FTempoSpan& Span = SpanAt(Beat);

		return Span.Seconds + (Beat - Span.Change.Beat) * 60.0 / Span.Change.Tempo;
	}

	double FMusic::TempoAt(const double Beat) const
	{
		return SpanAt(Beat).Change.Tempo;
	}

	FMusicMoment FMusic::MomentAt(const double Beat) const
	{
		const int32 Index = ActIn(Beat);
		const FMusicAct& Here = Acts[Index];
		const double ActBeat = Beat - ActBeats[Index];
		const double PhraseBeat = FMath::Fmod(ActBeat, static_cast<double>(BeatsPerPhrase));
		const double SinceDrop = PhraseBeat - BeatsPerPhrase / 2.0;

		return {
			.Act = Index,
			.ActBeat = ActBeat,
			.PhraseBeat = PhraseBeat,
			.SinceDrop = SinceDrop,
			.Energy = Here.Energy + (SinceDrop >= 0.0 ? Here.DropLift : 0.0),
		};
	}

	double FMusic::PhraseFrom(const double Beat) const
	{
		const int32 Index = ActIn(Beat);
		const double Phrases = FMath::CeilToDouble((Beat - ActBeats[Index]) / BeatsPerPhrase);

		return FMath::Min(ActBeats[Index] + Phrases * BeatsPerPhrase, ActEnd(Index));
	}

	double FMusic::ActEnd(const int32 Index) const
	{
		return Index < LastAct() ? ActBeats[Index + 1] : End;
	}

	const FMusic::FTempoSpan& FMusic::SpanAt(const double Beat) const
	{
		const int32 Next = Algo::UpperBoundBy(Tempos, Beat, [](const FTempoSpan& Span) {
			return Span.Change.Beat;
		});

		return Tempos[FMath::Max(Next - 1, 0)];
	}

	int32 FMusic::ActIn(const double Beat) const
	{
		return FMath::Clamp(Algo::UpperBound(ActBeats, Beat) - 1, 0, Acts.Num() - 1);
	}
}
