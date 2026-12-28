#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

class USoundWave;

namespace Perihelion
{
	/**
	 * A piece of sound as its samples, which the stage's sound is laid out of (`FSoundTimeline`): whether it was built
	 * by the Generator or fetched while the stage runs, it is the same from here on.
	 */
	struct FSoundClip
	{
		/**
		 * The samples, -1 to 1, those of a frame's channels side by side.
		 */
		TArray<float> Samples;

		/**
		 * How many channels it has: 1, or 2 for a left and a right one.
		 */
		int32 Channels = 1;

		/**
		 * How many frames a second of it holds.
		 */
		int32 SampleRate = 48000;

		/**
		 * How many frames it holds.
		 */
		int32 Frames() const;

		/**
		 * How long it lasts, seconds.
		 */
		double Seconds() const;
	};

	/**
	 * Where clips come from.
	 */
	namespace SoundClips
	{
		/**
		 * The longest clip a file may hold, seconds.
		 */
		inline constexpr double LongestSeconds = 30.0;

		/**
		 * The clip of a sound asset, decoded whole; an error that says why where the engine cannot decode it.
		 */
		TValueOrError<FSoundClip, FString> Of(USoundWave& Wave);

		/**
		 * The clip of a WAV file's bytes: 16-bit PCM of one or two channels, no longer than `LongestSeconds`. Anything
		 * else is an error that says why.
		 */
		TValueOrError<FSoundClip, FString> OfWav(TConstArrayView<uint8> Bytes);

		/**
		 * A clip at another sample rate; the same one where it has that rate already.
		 */
		TSharedRef<const FSoundClip> AtRate(const TSharedRef<const FSoundClip>& Clip, int32 SampleRate);
	}
}
