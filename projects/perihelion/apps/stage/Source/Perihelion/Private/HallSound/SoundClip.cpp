#include "HallSound/SoundClip.h"

#include "Audio.h"
#include "AudioResampler.h"
#include "Sound/SoundWave.h"
#include "Sound/SoundWaveProxyPlayer.h"

namespace Perihelion
{
	int32 FSoundClip::Frames() const
	{
		return Samples.Num() / Channels;
	}

	double FSoundClip::Seconds() const
	{
		return static_cast<double>(Frames()) / SampleRate;
	}

	namespace SoundClips
	{
		namespace
		{
			/**
			 * The lowest and the highest sample rate a file may have.
			 */
			const FInt32Interval SampleRates(8000, 96000);

			/**
			 * How many bits a file's sample has.
			 */
			constexpr uint16 SampleBits = 16;

			/**
			 * What a 16-bit sample is divided by to lie between -1 and 1.
			 */
			constexpr float FullScale = 32768.0f;
		}

		TValueOrError<FSoundClip, FString> Of(USoundWave& Wave)
		{
			const FSoundWaveProxyPtr Proxy = Wave.CreateSoundWaveProxy();

			if (!Proxy)
			{
				return MakeError(FString::Printf(TEXT("%s holds no sound."), *Wave.GetPathName()));
			}

			const TSharedRef<const FSoundWaveData> Data = Proxy->GetSoundWaveDataRef();
			const int32 Channels = Wave.NumChannels;
			const int32 SampleRate = FMath::RoundToInt32(Wave.GetSampleRateForCurrentPlatform());

			if (Channels < 1 || Channels > 2 || SampleRate <= 0)
			{
				return MakeError(FString::Printf(TEXT("%s has %d channels at %d Hz."), *Wave.GetPathName(), Channels, SampleRate));
			}

			const TUniquePtr<FSoundWaveProxyPlayer> Player = FSoundWaveProxyPlayer::Create({static_cast<float>(SampleRate), Channels});

			if (!Player || !Player->SetSoundWave(Data))
			{
				return MakeError(FString::Printf(TEXT("%s cannot be decoded."), *Wave.GetPathName()));
			}

			FSoundClip Clip{.Channels = Channels, .SampleRate = SampleRate};
			Clip.Samples.SetNumZeroed(Player->GetSourceNumFrames() * Channels);

			if (Player->GenerateSourceAudio(Clip.Samples) <= 0)
			{
				return MakeError(FString::Printf(TEXT("%s gave no samples."), *Wave.GetPathName()));
			}

			return MakeValue(MoveTemp(Clip));
		}

		TValueOrError<FSoundClip, FString> OfWav(const TConstArrayView<uint8> Bytes)
		{
			FWaveModInfo Info;
			FString Why;

			if (!Info.ReadWaveInfo(Bytes.GetData(), Bytes.Num(), &Why))
			{
				return MakeError(FString::Printf(TEXT("It is no WAV file: %s"), *Why));
			}

			const int32 Channels = *Info.pChannels;
			const int32 SampleRate = static_cast<int32>(*Info.pSamplesPerSec);

			if (*Info.pFormatTag != FWaveModInfo::WAVE_INFO_FORMAT_PCM || *Info.pBitsPerSample != SampleBits || Channels < 1 || Channels > 2 || !SampleRates.Contains(SampleRate))
			{
				return MakeError(FString::Printf(TEXT("It holds format %d of %d bits and %d channels at %d Hz, not 16-bit PCM of one or two channels."), *Info.pFormatTag, *Info.pBitsPerSample, Channels, SampleRate));
			}

			// The header's own word on the length is not to be trusted past the file's end.
			const int64 Held = FMath::Min<int64>(Info.SampleDataSize, Bytes.GetData() + Bytes.Num() - Info.SampleDataStart);
			const int32 FrameBytes = Channels * static_cast<int32>(sizeof(int16));
			const int64 Frames = Held / FrameBytes;

			if (Frames <= 0 || Frames > static_cast<int64>(LongestSeconds * SampleRate))
			{
				return MakeError(FString::Printf(TEXT("It holds %lld frames at %d Hz, not between one and %.0f seconds' worth."), Frames, SampleRate, LongestSeconds));
			}

			FSoundClip Clip{.Channels = Channels, .SampleRate = SampleRate};
			Clip.Samples.SetNumUninitialized(static_cast<int32>(Frames) * Channels);

			for (int32 Sample = 0; Sample < Clip.Samples.Num(); ++Sample)
			{
				// A chunk of a file may begin on any byte.
				int16 Value = 0;
				FMemory::Memcpy(&Value, Info.SampleDataStart + Sample * sizeof(int16), sizeof(int16));
				Clip.Samples[Sample] = Value / FullScale;
			}

			return MakeValue(MoveTemp(Clip));
		}

		TSharedRef<const FSoundClip> AtRate(const TSharedRef<const FSoundClip>& Clip, const int32 SampleRate)
		{
			if (Clip->SampleRate == SampleRate)
			{
				return Clip;
			}

			Audio::VectorOps::FAlignedFloatBuffer Input(Clip->Samples);
			Audio::VectorOps::FAlignedFloatBuffer Output;
			const Audio::FResamplingParameters Parameters{Audio::EResamplingMethod::BestSinc, Clip->Channels, static_cast<float>(Clip->SampleRate), static_cast<float>(SampleRate), Input};
			Output.SetNumZeroed(Audio::GetOutputBufferSize(Parameters));
			Audio::FResamplerResults Results;
			Results.OutBuffer = &Output;
			const bool bIsResampled = Audio::Resample(Parameters, Results);
			checkf(bIsResampled, TEXT("The engine resamples any clip between two rates it knows."));

			const TSharedRef<FSoundClip> Resampled = MakeShared<FSoundClip>();
			Resampled->Channels = Clip->Channels;
			Resampled->SampleRate = SampleRate;
			Resampled->Samples.Append(Output.GetData(), Results.OutputFramesGenerated * Clip->Channels);

			return Resampled;
		}
	}
}
