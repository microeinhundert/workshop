#include "HallSound/OpeningCues.h"

#include "Logging/StructuredLog.h"
#include "Sound/SoundWave.h"
#include "UObject/UObjectGlobals.h"

#include "Score.h"
#include "Score/Opening.h"
#include "Score/OpeningHeart.h"
#include "Stage/StageLog.h"
#include "StageAssets.h"

namespace Perihelion::OpeningCues
{
	namespace
	{
		/**
		 * How loud the heart's strongest stroke is beside the bed, which its beat is louder than on its own.
		 */
		constexpr double HeartGain = 0.465;

		/**
		 * The share of that it has once it is back under the name, where the pulse of the bed beats with it.
		 */
		constexpr double UnderTheName = 0.78;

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

		for (const Opening::FStroke& Stroke : Opening::Strokes())
		{
			const double Share = Stroke.Beat < Opening::NameBeat ? 1.0 : UnderTheName;
			Cues.Add({.Clip = Beat, .Seconds = Stroke.Beat * 60.0 / Score::Tempo, .Gain = static_cast<float>(HeartGain * Share * Stroke.Strength)});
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
			Cues.Add({.Clip = Bed.ToSharedRef(), .Seconds = 0.0});
		}

		if (const TSharedPtr<const FSoundClip> Hit = Built(StageAssets::OpeningHitSound))
		{
			Cues.Add({.Clip = Hit.ToSharedRef(), .Seconds = Opening::LengthSeconds});
		}

		return Cues;
	}
}
