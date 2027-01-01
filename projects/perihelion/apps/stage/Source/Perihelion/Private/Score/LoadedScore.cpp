#include "Score/LoadedScore.h"

#include "RigLayout.h"
#include "Score.h"
#include "Score/Envelope.h"
#include "Score/KeyLight.h"
#include "Screens/ScreenUses.h"
#include "StrobeField.h"

namespace Perihelion
{
	FLoadedScore::FLoadedScore(TSharedRef<const FMeasuredMusic> Measured, FScoreDocument Document)
		: Played(Measured->Tempos(), MoveTemp(Document.Acts), Measured->ShowSeconds()), SoundStart(-Measured->TrackSecondsAt(0.0)), ClipMusic(MakeShared<const FClipMusic>(MoveTemp(Measured), MoveTemp(Document.Colors), MoveTemp(Document.Palettes))),
		  Heads(ClipMusic, Document.Heads), Lasers(ClipMusic, Document.Lasers), Strobes(ClipMusic, Document.Strobes), PixelTubes(ClipMusic, Document.PixelTubes), Trusses(ClipMusic, Document.Trusses), Screens(Document.Screens),
		  Effects(Document.Effects, Played), Drawings(MoveTemp(Document.Drawings))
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
		State.Effects = Effects.At(Played.SecondsAt(Beat));
	}

	void FLoadedScore::Hang(FShowFrame& Frame) const
	{
		TStaticArray<FTrussState, MovingCarrierCount> Hung;
		Trusses.Show(Frame.Show.Clock.Beat, Hung);

		for (int32 Index = 0; Index < MovingCarrierCount; ++Index)
		{
			*RigLayout::EntryFor(RigLayout::MovingCarriers()[Index], Frame.Rails, Frame.Flown) = Hung[Index];
		}
	}

	void FLoadedScore::Light(FShowFrame& Frame, const TConstArrayView<TOptional<int32>> WaitingGobos) const
	{
		Heads.Show(Frame.Show.Clock.Beat, Frame.Fixtures);
		Lasers.Show(Frame.Show.Clock.Beat, Frame.Lasers);
		Strobes.Show(Frame.Show.Clock.Beat, Frame.Strobes);
		TimeSpreads(Frame.Show.Clock.Beat, Frame.Strobes);
		PixelTubes.Show(Frame.Show.Clock.Beat, Frame.PixelTubes);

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

	void FLoadedScore::TimeSpreads(const double Beat, const TArrayView<FStrobeState> Field) const
	{
		const double Now = Played.SecondsAt(Beat);

		for (int32 Strobe = 0; Strobe < Field.Num(); ++Strobe)
		{
			FStrobeState& State = Field[Strobe];
			const double Delay = StrobeField::DelayBeatsOf(State, Strobe);

			if (Delay > 0.0)
			{
				const double Began = Now - State.SinceStart;
				State.BeatSeconds = (Played.SecondsAt(Played.BeatRunningOn(Began) + Delay) - Began) / Delay;
			}
		}
	}

	TArray<FScreenUseDrawing> FLoadedScore::PicturesFrom(const FScreenState& /*State*/, const FShowClock& Clock) const
	{
		TArray<FScreenUseDrawing> Pictures;

		for (FPlayedUse& Use : Screens.UsesAt(Clock.Beat, *ClipMusic, Drawings))
		{
			Pictures.Add(ScreenUses::PictureOf(MoveTemp(Use)));
		}

		return Pictures;
	}

	TOptional<TArray<FPlayedUse>> FLoadedScore::UsesAt(const FShowClock& Clock) const
	{
		return Screens.UsesAt(Clock.Beat, *ClipMusic, Drawings);
	}
}
