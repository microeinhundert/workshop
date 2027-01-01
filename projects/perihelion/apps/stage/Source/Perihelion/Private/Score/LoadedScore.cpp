#include "Score/LoadedScore.h"

#include "RigLayout.h"
#include "Score.h"
#include "Score/Envelope.h"
#include "Score/KeyLight.h"

namespace Perihelion
{
	FLoadedScore::FLoadedScore(TSharedRef<const FMeasuredMusic> Measured, FScoreDocument Document)
		: Played(Measured->Tempos(), MoveTemp(Document.Acts), Measured->ShowSeconds()), SoundStart(-Measured->TrackSecondsAt(0.0)), ClipMusic(MakeShared<const FClipMusic>(MoveTemp(Measured), MoveTemp(Document.Colors), MoveTemp(Document.Palettes))),
		  Heads(ClipMusic, Document.Heads)
	{
	}

	double FLoadedScore::SoundStartsAt() const
	{
		return SoundStart;
	}

	const FMusic& FLoadedScore::Music() const
	{
		return Played;
	}

	FShowState FLoadedScore::MakeState(const double Seconds) const
	{
		const double Rest = FMath::Fmod(Seconds, Played.LengthSeconds());

		FShowState State;
		State.Clock.Seconds = Rest < 0.0 ? Rest + Played.LengthSeconds() : Rest;
		State.Clock.Beat = Played.BeatAt(Seconds);
		State.bHasOwnActs = true;
		FollowBeat(State);

		return State;
	}

	void FLoadedScore::FollowBeat(FShowState& State) const
	{
		const double Beat = State.Clock.Beat;
		const FMusicMoment Moment = Played.MomentAt(Beat);
		State.Clock = {
			.Seconds = State.Clock.Seconds,
			.Tempo = Played.TempoAt(Beat),
			.Beat = Beat,
			.Pulse = Envelope::PulseAt(Beat),
			.Bar = FMath::FloorToInt32(Beat / Score::BeatsPerBar),
			.Phrase = Moment.Phrase,
			.PhraseBeat = Moment.PhraseBeat,
			.Act = Moment.Act,
		};
		State.Palette = ClipMusic->PaletteAt(Beat);
		State.Screens.Primary = State.Palette.Primary;
		State.Screens.Secondary = State.Palette.Secondary;
		State.RoofBeat = Beat;
	}

	void FLoadedScore::Hang(FShowFrame& Frame) const
	{
		for (int32 Rail = 0; Rail < RailCount; ++Rail)
		{
			Frame.Rails[Rail] = RigLayout::RestState({ECarrierKind::Rail, Rail});
		}

		for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
		{
			Frame.Flown[Batten] = RigLayout::RestState({ECarrierKind::FlownBatten, Batten});
		}
	}

	void FLoadedScore::Light(FShowFrame& Frame, const TConstArrayView<TOptional<int32>> WaitingGobos) const
	{
		Heads.Show(Frame.Show.Clock.Beat, Frame.Fixtures);

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			const FRigFixture& Fixture = RigLayout::Fixtures()[Id];

			if (Score::LightsThePerformer(Fixture))
			{
				const FTrussState Carrier = RigLayout::CarrierState(Frame, Fixture.Carrier);
				Frame.Fixtures[Id] = Score::SteadyKeyLightAt(Fixture, RigLayout::PlanPositionOf(Fixture, Carrier), Carrier.Tilt);
			}

			if (!WaitingGobos.IsEmpty() && WaitingGobos[Id])
			{
				Frame.Fixtures[Id].RotatingGobo = *WaitingGobos[Id];
			}
		}
	}

	TArray<FScreenUseDrawing> FLoadedScore::PicturesFrom(const FScreenState& /*Screens*/, const FShowClock& /*Clock*/) const
	{
		return {};
	}
}
