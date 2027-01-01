#pragma once

#include <atomic>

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
	 * by the Generator or fetched while the stage runs, it is the same from here on. A track of a quarter of an hour
	 * is one too, 173 MB of them at 48 kHz, so they stay as short as the files have them.
	 */
	struct FSoundClip
	{
		/**
		 * What a sample at full scale is: the samples are heard divided by it, between -1 and 1.
		 */
		static constexpr float FullScale = 32768.0f;

		/**
		 * The samples, those of a frame's channels side by side.
		 */
		TArray<int16> Samples;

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
		 * The highest sample rate a file may have, Hz.
		 */
		inline constexpr int32 HighestRate = 96000;

		/**
		 * How much a file may hold beside its samples, bytes: its header, its title and a cover picture.
		 */
		inline constexpr int32 MostBesideSamples = 4 * 1024 * 1024;

		/**
		 * The largest WAV file of a clip of whole seconds, bytes: as long a clip in
		 * two channels at the highest rate, and what a file may hold beside it.
		 */
		constexpr int32 MostWavBytes(const double Seconds)
		{
			return MostBesideSamples + static_cast<int32>(Seconds) * HighestRate * 2 * static_cast<int32>(sizeof(int16));
		}

		/**
		 * A level between -1 and 1 as a clip's sample, the nearest one there is.
		 */
		int16 SampleOf(float Level);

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
		 * Why a WAV file is refused that has no samples, or ends before they do.
		 */
		inline constexpr const TCHAR* CutOff = TEXT("It is a WAV file without its format or its samples, or one that is cut off.");

		/**
		 * What a WAV file says of its sound before the first sample.
		 */
		struct FWavHead
		{
			/**
			 * Its channels.
			 */
			ESoundChannels Channels = ESoundChannels::Mono;

			/**
			 * How many frames a second holds.
			 */
			int32 SampleRate = 0;

			/**
			 * How many frames it has.
			 */
			int32 Frames = 0;

			/**
			 * The byte its first sample begins at.
			 */
			int32 SamplesAt = 0;

			/**
			 * How long it lasts, seconds.
			 */
			double Seconds() const;
		};

		/**
		 * The head of a WAV file as far as its bytes have come, or why it is none of a clip (`OfWav`); none of the
		 * two where more bytes are needed to tell. Whether all its samples are there is not the head's to say.
		 */
		TOptional<TValueOrError<FWavHead, FString>> WavHeadOf(TConstArrayView<uint8> Bytes, double LongestSeconds);

		/**
		 * The clip of a WAV file's bytes: 16-bit PCM of one or two channels, no longer
		 * than some whole seconds. Anything else is an error that says why, a file
		 * that is cut off included. The bytes are only read, and none past their end.
		 */
		TValueOrError<FSoundClip, FString> OfWav(TConstArrayView<uint8> Bytes, double LongestSeconds);

		/**
		 * A clip at another sample rate; the same one where it has that rate already.
		 */
		TSharedRef<const FSoundClip> AtRate(const TSharedRef<const FSoundClip>& Clip, int32 SampleRate);

		/**
		 * A clip converted to a sample rate by the engine's best resampler, a
		 * stretch at a time, so it needs little more memory than the two clips; none
		 * once nobody wants it any more, which a long one takes seconds enough for.
		 */
		TOptional<FSoundClip> ConvertedUnless(const FSoundClip& Clip, int32 SampleRate, const std::atomic<bool>& bIsLetGo);
	}
}
