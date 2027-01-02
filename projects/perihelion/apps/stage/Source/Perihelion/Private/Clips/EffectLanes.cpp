#include "Clips/EffectLanes.h"

#include "Algo/BinarySearch.h"

#include "EffectDevices.h"
#include "Score/EffectCues.h"
#include "Stage/ShowSteps.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * A cue fired at a second for some seconds, as it stands at another. Its devices stay armed
		 * after their valves have closed for as long as the built-in show's do, while the last burns out.
		 */
		FEffectCue FiredFor(FEffectCue Cue, const double Seconds, const double StartSeconds, const double LengthSeconds)
		{
			Cue.DurationSeconds += LengthSeconds - Cue.ValveSeconds;
			Cue.ValveSeconds = LengthSeconds;

			// A moment on the Clip's start may come out a rounding before it.
			return EffectCues::FiredAt(Cue, FMath::Max(Seconds, StartSeconds), StartSeconds);
		}
	}

	FEffectLanes::FEffectLanes(const FEffectClips& Clips, const FMusic& Music)
	{
		for (int32 Effect = 0; Effect < Clips.Num(); ++Effect)
		{
			for (const FEffectClip& Clip : Clips[Effect])
			{
				const double Start = Music.SecondsAt(Clip.StartBeat);
				Shots[Effect].Add({.Clip = Clip, .StartSeconds = Start, .LengthSeconds = Music.SecondsAt(Clip.StartBeat + Clip.LengthBeats) - Start});
			}
		}

		for (const FShot& Shot : Shots[static_cast<int32>(EEffect::Jets)])
		{
			for (int32 Jet = 0; Jet < JetCount; ++Jet)
			{
				if ((Shot.Clip.JetMask & (1U << Jet)) != 0U)
				{
					Blasts[Jet].Add(Shot);
				}
			}
		}
	}

	const FEffectLanes::FShot* FEffectLanes::LastOf(const TArray<FShot>& Fired, const double Seconds)
	{
		const int32 Begun = Algo::UpperBoundBy(Fired, Seconds + ShowSteps::RoundingSeconds, &FShot::StartSeconds);

		return Begun > 0 ? &Fired[Begun - 1] : nullptr;
	}

	FEffectsState FEffectLanes::At(const double Seconds) const
	{
		FEffectsState Effects = EffectCues::Unfired();

		/**
		 * Fires the cue of an effect as its last Clip did, and says which that was; null where none has.
		 */
		const auto Fire = [this, Seconds](const EEffect Effect, FEffectCue& Cue) {
			const FShot* const Last = LastOf(Shots[static_cast<int32>(Effect)], Seconds);

			if (Last)
			{
				Cue = FiredFor(Cue, Seconds, Last->StartSeconds, Last->LengthSeconds);
			}

			return Last;
		};

		if (const FShot* const Burst = Fire(EEffect::Flames, Effects.Flames))
		{
			Effects.KeptFlameLevel = Burst->Clip.FlameLevel;
			Effects.FlameLevel = EffectCues::FlameLevelOf(Effects);
		}

		Fire(EEffect::Sparks, Effects.Sparks);
		Fire(EEffect::SmokeColumns, Effects.SmokeColumns);
		Fire(EEffect::SmokeBed, Effects.SmokeBed);

		// The cannons empty at once, however long the Clip lasts.
		if (const FShot* const Shot = LastOf(Shots[static_cast<int32>(EEffect::Confetti)], Seconds))
		{
			Effects.Confetti = EffectCues::FiredAt(Effects.Confetti, FMath::Max(Seconds, Shot->StartSeconds), Shot->StartSeconds);
			Effects.ConfettiPieces = Shot->Clip.ConfettiPieces.Get(Effects.ConfettiPieces);
		}

		Effects.Devices = EffectDevices::Program(Effects, 0);

		// Each jet blasts as the last Clip did that it was in.
		for (int32 Jet = 0; Jet < JetCount; ++Jet)
		{
			if (const FShot* const Blast = LastOf(Blasts[Jet], Seconds))
			{
				FEffectsState Own;
				Own.Jets = FiredFor(Effects.Jets, Seconds, Blast->StartSeconds, Blast->LengthSeconds);
				FEffectDevicesState Blasting;
				EffectDevices::Program(EEffect::Jets, Own, AllJets, Blasting);
				Effects.Devices.Co2Jets[Jet] = Blasting.Co2Jets[Jet];
			}
		}

		if (const FShot* const Blast = Fire(EEffect::Jets, Effects.Jets))
		{
			Effects.JetMask = Effects.Jets.bIsRunning ? Blast->Clip.JetMask : 0;
		}

		return Effects;
	}

	TOptional<FClipPlace> FEffectLanes::FlamesOf(const double Seconds) const
	{
		const FShot* const Burst = LastOf(Shots[static_cast<int32>(EEffect::Flames)], Seconds);

		return Burst ? Burst->Clip.Place : TOptional<FClipPlace>();
	}
}
