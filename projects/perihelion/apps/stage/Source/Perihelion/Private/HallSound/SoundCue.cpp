#include "HallSound/SoundCue.h"

namespace Perihelion
{
	FSoundCueSheet::FSoundCueSheet(const TConstArrayView<FSoundCue> Cues, const int32 SampleRate) : Rate(SampleRate)
	{
		Add(Cues);
	}

	TSharedRef<const FSoundCueSheet> FSoundCueSheet::With(const TConstArrayView<FSoundCue> More) const
	{
		const TSharedRef<FSoundCueSheet> Sheet = MakeShared<FSoundCueSheet>(*this);
		Sheet->Add(More);

		return Sheet;
	}

	void FSoundCueSheet::Add(const TConstArrayView<FSoundCue> Cues)
	{
		TMap<const FSoundClip*, TSharedRef<const FSoundClip>> AtRate;

		for (const FSoundCue& Cue : Cues)
		{
			const TSharedRef<const FSoundClip>* const Known = AtRate.Find(&Cue.Clip.Get());
			const TSharedRef<const FSoundClip> Clip = Known ? *Known : AtRate.Add(&Cue.Clip.Get(), SoundClips::AtRate(Cue.Clip, Rate));
			Laid.Add({.Clip = Clip, .Seconds = Cue.Seconds, .Gain = Cue.Gain, .bDoesFadeOut = Cue.bDoesFadeOut});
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
