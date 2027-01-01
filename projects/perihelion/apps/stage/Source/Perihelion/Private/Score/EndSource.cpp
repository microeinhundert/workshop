#include "Score/EndSource.h"

#include "EffectDevices.h"
#include "Score/EffectCues.h"
#include "Stage/ShowSteps.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * A shot some seconds later, where there was one.
		 */
		void RunOn(FDeviceShot& Shot, const double Seconds)
		{
			Shot.SinceFiredSeconds += Shot.bHasFired ? Seconds : 0.0;
		}

		/**
		 * A cue some seconds later, which has run out by its own length.
		 */
		FEffectCue Later(FEffectCue Cue, const double Seconds)
		{
			Cue.Elapsed += Cue.Elapsed >= 0.0 ? Seconds : 0.0;
			Cue.bIsRunning &= Cue.Elapsed < Cue.DurationSeconds;

			return Cue;
		}

		/**
		 * The effects some seconds later, in which nothing new is fired.
		 */
		FEffectsState Later(FEffectsState Effects, const double Seconds)
		{
			for (FEffectCue* const Cue : {&Effects.Flames, &Effects.Sparks, &Effects.Jets, &Effects.SmokeColumns, &Effects.SmokeBed, &Effects.Confetti})
			{
				*Cue = Later(*Cue, Seconds);
			}

			for (FDeviceShot* const Shot : EffectDevices::ShotsOf(Effects.Devices))
			{
				RunOn(*Shot, Seconds);
			}

			RunOn(Effects.Devices.Confetti.Shot, Seconds);

			Effects.FlameLevel = Effects.Flames.bIsRunning ? EffectCues::FlameLevelOf(Effects) : 0.0;
			Effects.JetMask = Effects.Jets.bIsRunning ? Effects.JetMask : 0;

			return Effects;
		}
	}

	FEndSource::FEndSource(TSharedRef<const IScoreSource> InShow, const double LastSeconds) : Show(MoveTemp(InShow)), Last(Show->StateAt(LastSeconds)), EndSeconds(LastSeconds + ShowSteps::MomentOf(1))
	{
	}

	const FMusic& FEndSource::Music() const
	{
		return Show->Music();
	}

	FShowState FEndSource::MakeState(const double Seconds) const
	{
		const double SinceLast = ShowSteps::MomentOf(1) + Seconds;
		FShowState State = Last;
		State.Clock.Seconds += SinceLast;
		State.Clock.Pulse = 0.0;
		// The edge lights of the stage and the hall glow in the act's colours.
		State.Palette = {.Primary = FLinearColor::Black, .Secondary = FLinearColor::Black};
		State.Screens.Primary = FLinearColor::Black;
		State.Screens.Secondary = FLinearColor::Black;
		State.Effects = Later(State.Effects, SinceLast);
		// Its act crosses into none, and no camera opens for the one that would come.
		State.bIsActHeld = true;
		State.bIsOver = true;
		State.bIsProgrammable = false;

		return State;
	}

	void FEndSource::Hang(FShowFrame& Frame) const
	{
		const FShowFrame Hung = Show->HungFrom(Last);
		Frame.Rails = Hung.Rails;
		Frame.Flown = Hung.Flown;
	}

	void FEndSource::Light(FShowFrame& Frame, const TConstArrayView<TOptional<int32>> WaitingGobos) const
	{
		FShowFrame Lit;
		Lit.Show = Last;
		Lit.Rails = Frame.Rails;
		Lit.Flown = Frame.Flown;
		Show->Light(Lit, WaitingGobos);
		Frame.Fixtures = Lit.Fixtures;

		for (FFixtureState& Head : Frame.Fixtures)
		{
			Head.Dimmer = 0.0;
		}

		Frame.Crowd = Lit.Crowd;
		Frame.Crowd.EndSeconds = EndSeconds;
	}

	TArray<FScreenUseDrawing> FEndSource::PicturesFrom(const FScreenState& /*Screens*/, const FShowClock& /*Clock*/) const
	{
		return {};
	}
}
