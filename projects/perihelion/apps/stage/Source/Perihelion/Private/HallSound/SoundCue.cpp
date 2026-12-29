#include "HallSound/SoundCue.h"

namespace Perihelion
{
	FSoundCueSheet::FSoundCueSheet(const TConstArrayView<FSoundCue> Cues, const int32 SampleRate) : Rate(SampleRate)
	{
		TMap<const FSoundClip*, TSharedRef<const FSoundClip>> AtRate;

		for (const FSoundCue& Cue : Cues)
		{
			const TSharedRef<const FSoundClip>* const Known = AtRate.Find(&Cue.Clip.Get());
			const TSharedRef<const FSoundClip> Clip = Known ? *Known : AtRate.Add(&Cue.Clip.Get(), SoundClips::AtRate(Cue.Clip, SampleRate));
			Laid.Add({.Clip = Clip, .Seconds = Cue.Seconds, .Gain = Cue.Gain});
		}
	}

	TConstArrayView<FSoundCue> FSoundCueSheet::Cues() const
	{
		return Laid;
	}

	int32 FSoundCueSheet::SampleRate() const
	{
		return Rate;
	}
}
