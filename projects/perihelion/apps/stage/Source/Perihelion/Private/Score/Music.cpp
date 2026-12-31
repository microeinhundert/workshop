#include "Score/Music.h"

#include "Algo/BinarySearch.h"

namespace Perihelion
{
	FMusic::FMusic(TArray<FTempoChange> InTempos, TArray<FMusicAct> InActs, const int32 InPhraseBeats) : Acts(MoveTemp(InActs)), BeatsPerPhrase(InPhraseBeats)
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

		ActBeats.Add(Beat);
	}

	int32 FMusic::BeatCount() const
	{
		return ActBeats.Last();
	}

	double FMusic::LengthSeconds() const
	{
		return SecondsAt(BeatCount());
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
		const double Length = LengthSeconds();
		const double Rest = FMath::Fmod(Seconds, Length);
		const double Within = Rest < 0.0 ? Rest + Length : Rest;
		const int32 Next = Algo::UpperBoundBy(Tempos, Within, &FTempoSpan::Seconds);
		const FTempoSpan& Span = Tempos[FMath::Max(Next - 1, 0)];

		return Span.Change.Beat + (Within - Span.Seconds) * Span.Change.Tempo / 60.0;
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

		return FMath::Min(ActBeats[Index] + Phrases * BeatsPerPhrase, static_cast<double>(ActBeats[Index + 1]));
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
