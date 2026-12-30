#include "HallSound/OpeningCues.h"

#include "Logging/StructuredLog.h"
#include "Sound/SoundWave.h"
#include "UObject/UObjectGlobals.h"

#include "OpeningSound.h"
#include "Score/Opening.h"
#include "Stage/StageLog.h"
#include "StageAssets.h"

namespace Perihelion::OpeningCues
{
	namespace
	{
		/**
		 * How loud everything of the mix is played.
		 */
		constexpr float Gain = static_cast<float>(OpeningSound::Level);

		/**
		 * A sound the Generator built, by its name; none where it
		 * did not build it or it cannot be read, which the log says.
		 */
		TSharedPtr<const FSoundClip> Built(const TCHAR* const Name)
		{
			const FString Path = StageAssets::ObjectPath(StageAssets::SoundPath(Name));
			USoundWave* const Wave = LoadObject<USoundWave>(nullptr, *Path, nullptr, LOAD_NoWarn | LOAD_Quiet);

			if (!Wave)
			{
				UE_LOGFMT(LogPerihelionStage, Warning, "The opening plays without {Sound}, which the Generator has not written.", Path);

				return nullptr;
			}

			TValueOrError<FSoundClip, FString> Clip = SoundClips::Of(*Wave);

			if (Clip.HasError())
			{
				UE_LOGFMT(LogPerihelionStage, Warning, "The opening plays without {Sound}: {Reason}", Path, Clip.GetError());

				return nullptr;
			}

			return MakeShared<const FSoundClip>(Clip.StealValue());
		}
	}

	TArray<FSoundCue> Heart(const TSharedRef<const FSoundClip>& Beat)
	{
		TArray<FSoundCue> Cues;

		for (const OpeningSound::FHeartBeat& Stroke : OpeningSound::HeartBeats())
		{
			if (!Stroke.bIsTorn)
			{
				Cues.Add({.Clip = Beat, .Seconds = Stroke.Seconds, .Gain = static_cast<float>(Gain * Stroke.Gain)});
			}
		}

		return Cues;
	}

	TArray<FSoundCue> Load()
	{
		TArray<FSoundCue> Cues;

		if (const TSharedPtr<const FSoundClip> Beat = Built(StageAssets::HeartSound))
		{
			Cues.Append(Heart(Beat.ToSharedRef()));
		}

		if (const TSharedPtr<const FSoundClip> Bed = Built(StageAssets::OpeningBedSound))
		{
			Cues.Add({.Clip = Bed.ToSharedRef(), .Seconds = 0.0, .Gain = Gain});
		}

		if (const TSharedPtr<const FSoundClip> Hit = Built(StageAssets::OpeningHitSound))
		{
			Cues.Add({.Clip = Hit.ToSharedRef(), .Seconds = Opening::LengthSeconds, .Gain = Gain});
		}

		return Cues;
	}

	TSharedPtr<const FSoundClip> Answer()
	{
		return Built(StageAssets::OpeningAnswerSound);
	}
}
