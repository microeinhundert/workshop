#include "Score/LoadedScore.h"

#include "FixtureOptics.h"
#include "PanelsLight.h"
#include "PixelLines.h"
#include "RigLayout.h"
#include "RigLights.h"
#include "Score.h"
#include "Score/Envelope.h"
#include "Score/KeyLight.h"
#include "Screens/ScreenUses.h"
#include "Stage/ShowSteps.h"
#include "StrobeField.h"

namespace Perihelion
{
	FLoadedScore::FLoadedScore(TSharedRef<const FMeasuredMusic> Measured, FScoreDocument Document)
		: Heard(Measured), Outline(MoveTemp(Document.Outline)), Played(Measured->Tempos(), MoveTemp(Document.Acts), Measured->ShowSeconds()), SoundStart(-Measured->TrackSecondsAt(0.0)),
		  ClipMusic(MakeShared<const FClipMusic>(MoveTemp(Measured), MoveTemp(Document.Colors), MoveTemp(Document.Palettes))), Heads(ClipMusic, Document.Heads), Lasers(ClipMusic, Document.Lasers), Strobes(ClipMusic, Document.Strobes),
		  PixelTubes(ClipMusic, Document.PixelTubes), Trusses(ClipMusic, Document.Trusses), Screens(Document.Screens), Effects(Document.Effects, Played), Drawings(MoveTemp(Document.Drawings))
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

	TArray<FClipLight> FLoadedScore::Brightening(const FRoomLight& Light, const int32 Step, const double Before, const double Now) const
	{
		TArray<FClipLight> Clips;

		if (Light.Kind == FRoomLight::EKind::Panels)
		{
			/**
			 * The Clips whose pictures are on the panels at a step, sharing out the light those give.
			 */
			const auto Sharing = [this, &Light](const int32 At, const double Gives) {
				TArray<FClipLight> Pictures = PicturesOn(Light.Index, Played.BeatAt(ShowSteps::MomentOf(At)));
				double Sum = 0.0;

				for (const FClipLight& Each : Pictures)
				{
					Sum += Each.Light;
				}

				for (FClipLight& Each : Pictures)
				{
					Each.Light *= Gives / Sum;
				}

				return Pictures;
			};

			const TArray<FClipLight> Gave = Before > 0.0 && Step > 0 ? Sharing(Step - 1, Before) : TArray<FClipLight>();

			for (const FClipLight& Each : Sharing(Step, Now))
			{
				const FClipLight* const Known = Gave.FindByPredicate([&Each](const FClipLight& Other) {
					return Other.Clip == Each.Clip;
				});
				FClipLight::Add(Clips, Each.Clip, Each.Light - (Known ? Known->Light : 0.0));
			}

			return Clips;
		}

		for (const FClipPlace& Each : BrighteningLamp(Light, Step, Now > 0.0 ? Before / Now : 0.0))
		{
			FClipLight::Add(Clips, Each, Now - Before);
		}

		return Clips;
	}

	TArray<FClipPlace> FLoadedScore::BrighteningLamp(const FRoomLight& Light, const int32 Step, const double Gave) const
	{
		constexpr double Span = 1.0 / ShowSteps::ASecond;
		const double Seconds = ShowSteps::MomentOf(Step);
		const double SecondsBefore = ShowSteps::MomentOf(Step - 1);
		const double Beat = Played.BeatAt(Seconds);
		const TOptional<double> Before = Step > 0 ? Played.BeatAt(SecondsBefore) : TOptional<double>();

		switch (Light.Kind)
		{
			case FRoomLight::EKind::Head:
				// The Key light is the show's own.
				return Score::LightsThePerformer(RigLayout::Fixtures()[Light.Index]) ? TArray<FClipPlace>() : Heads.Brightening({Light.Index}, Before, Gave, Beat, [Seconds, SecondsBefore, Beat](const FFixtureState& Head, const int32 Id, const double At) {
					return RigLights::Output(Head) * FixtureOptics::FlashIn(Head.ShutterMode, Head.StrobeRate, Id, At == Beat ? Seconds : SecondsBefore, Span).Light;
				});
			case FRoomLight::EKind::Strobe:
				return Strobes.Brightening({Light.Index}, Before, Gave, Beat, [this](FStrobeState Strobe, const int32 Id, const double At) {
					TimeSpread(At, Id, Strobe);

					return StrobeField::ShareOf(StrobeField::AskedOf(Strobe)) * StrobeField::FlashIn(Strobe, Id, Span).Light;
				});
			case FRoomLight::EKind::PixelLine:
			{
				TArray<int32> Tubes;

				for (int32 Tube = 0; Tube < PixelTubesPerLine; ++Tube)
				{
					if (PixelLines::HasTube(Light.Index, Tube))
					{
						Tubes.Add(Light.Index * PixelTubesPerLine + Tube);
					}
				}

				TMap<double, FLinearColor> Walls;

				return PixelTubes.Brightening(Tubes, Before, Gave, Beat, [this, &Walls](const FPixelTubeState& Tube, const int32 Id, const double At) {
					if (Tube.Source == EPixelLineSource::Screens && !Walls.Contains(At))
					{
						Walls.Add(At, WallAt(At));
					}

					return PixelLines::MeanOf(Tube, Id % PixelTubesPerLine, Walls.FindRef(At)).GetLuminance();
				});
			}
			case FRoomLight::EKind::Flames:
			{
				const TOptional<FClipPlace> Burst = Effects.FlamesOf(Seconds);

				return Burst ? TArray<FClipPlace>{*Burst} : TArray<FClipPlace>();
			}
			case FRoomLight::EKind::Panels:
				break;
		}

		checkNoEntry();

		return {};
	}

	FLinearColor FLoadedScore::WallAt(const double Beat) const
	{
		return ScreenUses::LightOf(PicturesFrom({}, {.Beat = Beat})).MeanOf(EPerihelionScreenSurfaces::Wall);
	}

	TArray<FClipLight> FLoadedScore::PicturesOn(const int32 Group, const double Beat) const
	{
		const TArray<FShownPicture> Shown = Screens.ShownAt(Beat);
		TArray<FPlayedUse> Uses = Screens.UsesAt(Beat, *ClipMusic, Drawings);
		TArray<FClipLight> Lights;

		for (int32 Index = 0; Index < Shown.Num(); ++Index)
		{
			const FScreenUseDrawing Alone[] = {ScreenUses::PictureOf(MoveTemp(Uses[Index]))};
			FClipLight::Add(Lights, Screens.ClipOf(Shown[Index]), ScreenUses::LightOf(Alone).Groups[Group].GetLuminance());
		}

		return Lights;
	}

	const FScoreClip& FLoadedScore::ClipAt(const FClipPlace& Place) const
	{
		return Outline[Place];
	}

	TOptional<FBeatSpan> FLoadedScore::ChangesTo(const FLoadedScore& Next) const
	{
		return Heard == Next.Heard ? Outline.ChangesTo(Next.Outline) : FBeatSpan{.Start = 0.0, .End = UE_DOUBLE_BIG_NUMBER};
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

	bool FLoadedScore::HasClips() const
	{
		return true;
	}

	void FLoadedScore::Light(FShowFrame& Frame, const TConstArrayView<TOptional<int32>> WaitingGobos) const
	{
		Heads.Show(Frame.Show.Clock.Beat, Frame.Fixtures);
		Lasers.Show(Frame.Show.Clock.Beat, Frame.Lasers);
		Strobes.Show(Frame.Show.Clock.Beat, Frame.Strobes);

		for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
		{
			TimeSpread(Frame.Show.Clock.Beat, Strobe, Frame.Strobes[Strobe]);
		}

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

	void FLoadedScore::TimeSpread(const double Beat, const int32 Strobe, FStrobeState& State) const
	{
		const double Delay = StrobeField::DelayBeatsOf(State, Strobe);

		if (Delay > 0.0)
		{
			const double Began = Played.SecondsAt(Beat) - State.SinceStart;
			State.BeatSeconds = (Played.SecondsAt(Played.BeatRunningOn(Began) + Delay) - Began) / Delay;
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
