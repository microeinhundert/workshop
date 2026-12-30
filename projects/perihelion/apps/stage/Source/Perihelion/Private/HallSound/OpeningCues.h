#pragma once

#include "CoreMinimal.h"

#include "HallSound/SoundCue.h"

/**
 * What is heard in the opening, and when.
 */
namespace Perihelion::OpeningCues
{
	/**
	 * The cues of the heart (`OpeningSound::HeartBeats`), but for the strokes the glitch tears, which the bed holds.
	 */
	TArray<FSoundCue> Heart(const TSharedRef<const FSoundClip>& Beat);

	/**
	 * Everything that is heard in the opening, from the sounds the Generator built: the
	 * heart, the bed under it from the opening's start, and the hit on the show's first beat.
	 * A sound it did not build, or that cannot be read, is left out, which the log says.
	 */
	TArray<FSoundCue> Load();

	/**
	 * The brass that answers the name, whose moment follows from the announcement's end; none where it cannot be read.
	 */
	TSharedPtr<const FSoundClip> Answer();
}
