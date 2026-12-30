#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

class USoundWave;

namespace Perihelion
{
	/**
	 * How many channels a piece of sound has.
	 */
	enum class ESoundChannels : uint8
	{
		/**
		 * One, heard from the left and the right alike.
		 */
		Mono = 1,

		/**
		 * A left and a right one.
		 */
		Stereo = 2,
	};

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
		 * Its channels.
		 */
		ESoundChannels Channels = ESoundChannels::Mono;

		/**
		 * How many frames a second of it holds.
		 */
		int32 SampleRate = 48000;

		/**
		 * How many samples a frame of it holds.
		 */
		int32 FrameSamples() const;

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
		 * The highest sample rate a file may have, Hz.
		 */
		inline constexpr int32 HighestRate = 96000;

		/**
		 * The largest WAV file that holds a clip, bytes: its header,
		 * and the longest clip in two channels at the highest rate.
		 */
		inline constexpr int32 LongestWavBytes = 44 + static_cast<int32>(LongestSeconds) * HighestRate * 2 * static_cast<int32>(sizeof(int16));

		/**
		 * The channels of a sound that has so many; none where a clip cannot have as many.
		 */
		TOptional<ESoundChannels> ChannelsOf(int32 Count);

		/**
		 * The clip of a sound asset, decoded whole; an error that says why where the
		 * engine cannot decode it, or decodes less than the asset says it holds.
		 */
		TValueOrError<FSoundClip, FString> Of(USoundWave& Wave);

		/**
		 * The clip of a WAV file's bytes: 16-bit PCM of one or two channels, no longer
		 * than `LongestSeconds`. Anything else is an error that says why, a file that
		 * is cut off included. The bytes are only read, and none past their end.
		 */
		TValueOrError<FSoundClip, FString> OfWav(TConstArrayView<uint8> Bytes);

		/**
		 * A clip at another sample rate; the same one where it has that rate already.
		 */
		TSharedRef<const FSoundClip> AtRate(const TSharedRef<const FSoundClip>& Clip, int32 SampleRate);
	}
}
