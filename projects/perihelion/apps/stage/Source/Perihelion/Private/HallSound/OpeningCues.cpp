#include "HallSound/OpeningCues.h"

#include "Logging/StructuredLog.h"
#include "Sound/SoundWave.h"
#include "UObject/UObjectGlobals.h"

#include "Score.h"
#include "Score/Eclipse.h"
#include "Stage/StageLog.h"
#include "StageAssets.h"

namespace Perihelion::OpeningCues
{
	TArray<FSoundCue> Heart(const TSharedRef<const FSoundClip>& Beat)
	{
		TArray<FSoundCue> Cues;

		for (const Eclipse::FStroke& Stroke : Eclipse::Strokes())
		{
			Cues.Add({.Clip = Beat, .Seconds = Stroke.Beat * 60.0 / Score::Tempo, .Gain = static_cast<float>(Stroke.Strength)});
		}

		return Cues;
	}

	TArray<FSoundCue> Load()
	{
		const FString Path = StageAssets::ObjectPath(StageAssets::SoundPath(StageAssets::HeartSound));
		USoundWave* const Wave = LoadObject<USoundWave>(nullptr, *Path, nullptr, LOAD_NoWarn | LOAD_Quiet);

		if (!Wave)
		{
			UE_LOGFMT(LogPerihelionStage, Warning, "The opening plays without {Sound}, which the Generator has not written.", Path);

			return {};
		}

		TValueOrError<FSoundClip, FString> Clip = SoundClips::Of(*Wave);

		if (Clip.HasError())
		{
			UE_LOGFMT(LogPerihelionStage, Warning, "The opening plays without {Sound}: {Reason}", Path, Clip.GetError());

			return {};
		}

		return Heart(MakeShared<const FSoundClip>(Clip.StealValue()));
	}
}
