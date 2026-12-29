#include "HallSound/SoundClip.h"

#include "Audio.h"
#include "AudioDecompress.h"
#include "AudioResampler.h"
#include "Interfaces/IAudioFormat.h"
#include "Sound/SoundWave.h"

namespace Perihelion
{
	int32 FSoundClip::FrameSamples() const
	{
		return static_cast<int32>(Channels);
	}

	int32 FSoundClip::Frames() const
	{
		return Samples.Num() / FrameSamples();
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
			const FInt32Interval SampleRates(8000, HighestRate);

			/**
			 * How many bits a file's sample has.
			 */
			constexpr uint32 SampleBits = 16;

			/**
			 * What a 16-bit sample is divided by to lie between -1 and 1.
			 */
			constexpr float FullScale = 32768.0f;

			/**
			 * How many bytes a WAV file begins with before its chunks: its kind, its length and what it holds.
			 */
			constexpr int32 WavHeadBytes = 12;

			/**
			 * How many bytes a chunk of a WAV file begins with: its name and its length.
			 */
			constexpr int32 ChunkHeadBytes = 8;

			/**
			 * How many bytes of a WAV file's format the stage reads: all that 16-bit PCM has.
			 */
			constexpr int32 FormatBytes = 16;

			/**
			 * The format of a WAV file whose samples are plain numbers.
			 */
			constexpr uint32 PlainFormat = 1;

			/**
			 * The number that two or four bytes of a file spell from one on, the lowest first. The caller has seen that
			 * they are there.
			 */
			uint32 NumberAt(const TConstArrayView<uint8> Bytes, const int32 At, const int32 Size)
			{
				uint32 Number = 0;

				for (int32 Byte = 0; Byte < Size; ++Byte)
				{
					Number |= static_cast<uint32>(Bytes[At + Byte]) << (8 * Byte);
				}

				return Number;
			}

			/**
			 * Whether four letters stand in a file from a byte on, to the letter: `riff` is no `RIFF`. The caller has
			 * seen that the bytes are there.
			 */
			bool IsNamed(const TConstArrayView<uint8> Bytes, const int32 At, const FAnsiStringView Name)
			{
				return FMemory::Memcmp(Bytes.GetData() + At, Name.GetData(), Name.Len()) == 0;
			}

			/**
			 * What the first chunk of a name holds, among the chunks of a WAV file; none where there is none before
			 * the file ends or a chunk says to hold more than is left of it.
			 */
			TOptional<TConstArrayView<uint8>> ChunkOf(TConstArrayView<uint8> Chunks, const FAnsiStringView Name)
			{
				while (Chunks.Num() >= ChunkHeadBytes)
				{
					const uint32 Length = NumberAt(Chunks, 4, 4);
					const TConstArrayView<uint8> Rest = Chunks.RightChop(ChunkHeadBytes);

					if (Length > static_cast<uint32>(Rest.Num()))
					{
						return {};
					}

					if (IsNamed(Chunks, 0, Name))
					{
						return Rest.Left(static_cast<int32>(Length));
					}

					// A chunk of an odd length is followed by a byte that belongs to none.
					Chunks = Rest.RightChop(static_cast<int32>(FMath::Min<uint32>(Length + Length % 2, Rest.Num())));
				}

				return {};
			}

			/**
			 * Has the engine decode a sound into 16-bit samples, and gives how many bytes of them came.
			 */
			int64 DecodedBytes(ICompressedAudioInfo& Decoder, const bool bIsStreamed, const TArrayView<int16> Out)
			{
				uint8* const Bytes = reinterpret_cast<uint8*>(Out.GetData());
				const int64 Wanted = static_cast<int64>(Out.NumBytes());

				if (!bIsStreamed)
				{
					// What is not streamed comes whole or filled up with silence, which the sound's own word on its
					// length is held against.
					Decoder.ReadCompressedData(Bytes, false, static_cast<uint32>(Wanted));

					return Wanted;
				}

				int64 Got = 0;
				bool bIsEnded = false;

				while (!bIsEnded && Got < Wanted)
				{
					int32 Came = 0;
					bIsEnded = Decoder.StreamCompressedData(Bytes + Got, false, static_cast<uint32>(Wanted - Got), Came);

					if (Came <= 0)
					{
						break;
					}

					Got += Came;
				}

				return Got;
			}
		}

		TOptional<ESoundChannels> ChannelsOf(const int32 Count)
		{
			switch (Count)
			{
				case 1:
					return ESoundChannels::Mono;
				case 2:
					return ESoundChannels::Stereo;
				default:
					return {};
			}
		}

		TValueOrError<FSoundClip, FString> Of(USoundWave& Wave)
		{
			const TSharedRef<const FSoundWaveData> Data = Wave.GetSoundWaveProxy()->GetSoundWaveDataRef();
			const TUniquePtr<ICompressedAudioInfo> Decoder(IAudioInfoFactoryRegistry::Get().Create(Data->GetRuntimeFormat(), Data->GetFName()));
			const bool bIsStreamed = Data->IsStreaming();
			FSoundQualityInfo Told{};

			if (!Decoder || !(bIsStreamed ? Decoder->StreamCompressedInfo(Data, &Told) : Decoder->ReadCompressedInfo(Data->GetResourceData(), static_cast<uint32>(Data->GetResourceSize()), &Told)))
			{
				return MakeError(FString::Printf(TEXT("%s cannot be decoded."), *Wave.GetPathName()));
			}

			const TOptional<ESoundChannels> Channels = ChannelsOf(static_cast<int32>(Told.NumChannels));
			const int32 SampleRate = static_cast<int32>(Told.SampleRate);

			if (!Channels || SampleRate <= 0)
			{
				return MakeError(FString::Printf(TEXT("%s has %u channels at %d Hz."), *Wave.GetPathName(), Told.NumChannels, SampleRate));
			}

			// The decoder's own word on how many samples there are: the frames the asset names are counted by the
			// engine in single precision, which comes out one short for about one length in twenty.
			FSoundClip Clip{.Channels = *Channels, .SampleRate = SampleRate};
			TArray<int16> Decoded;
			Decoded.SetNumZeroed(static_cast<int32>(Told.SampleDataSize / sizeof(int16)));
			const int32 Named = Data->GetNumFrames();
			const int64 Wanted = static_cast<int64>(Decoded.NumBytes());
			const int64 Got = DecodedBytes(*Decoder, bIsStreamed, Decoded);

			if (Wanted == 0 || Got != Wanted || Decoded.Num() / Clip.FrameSamples() < Named)
			{
				return MakeError(FString::Printf(TEXT("%s gave %lld bytes of the %lld its samples have, for the %d frames it names."), *Wave.GetPathName(), Got, Wanted, Named));
			}

			Clip.Samples.Reserve(Decoded.Num());

			for (const int16 Sample : Decoded)
			{
				Clip.Samples.Add(static_cast<float>(Sample) / FullScale);
			}

			return MakeValue(MoveTemp(Clip));
		}

		TValueOrError<FSoundClip, FString> OfWav(const TConstArrayView<uint8> Bytes)
		{
			if (Bytes.Num() < WavHeadBytes || Bytes.Num() > LongestWavBytes || !IsNamed(Bytes, 0, ANSITEXTVIEW("RIFF")) || !IsNamed(Bytes, 8, ANSITEXTVIEW("WAVE")))
			{
				return MakeError(FString::Printf(TEXT("Its %d bytes are no WAV file of at most %d."), Bytes.Num(), LongestWavBytes));
			}

			const TConstArrayView<uint8> Chunks = Bytes.RightChop(WavHeadBytes);
			const TOptional<TConstArrayView<uint8>> Format = ChunkOf(Chunks, ANSITEXTVIEW("fmt "));
			const TOptional<TConstArrayView<uint8>> Data = ChunkOf(Chunks, ANSITEXTVIEW("data"));

			if (!Format || Format->Num() < FormatBytes || !Data)
			{
				return MakeError(FString(TEXT("It is a WAV file without its format or its samples, or one that is cut off.")));
			}

			const uint32 Kind = NumberAt(*Format, 0, 2);
			const TOptional<ESoundChannels> Channels = ChannelsOf(static_cast<int32>(NumberAt(*Format, 2, 2)));
			const uint32 Rate = NumberAt(*Format, 4, 4);
			const uint32 Bits = NumberAt(*Format, 14, 2);

			if (Kind != PlainFormat || Bits != SampleBits || !Channels || !SampleRates.Contains(static_cast<int32>(Rate)))
			{
				return MakeError(FString::Printf(TEXT("It holds format %u of %u bits and %u channels at %u Hz, not 16-bit PCM of one or two channels."), Kind, Bits, NumberAt(*Format, 2, 2), Rate));
			}

			FSoundClip Clip{.Channels = *Channels, .SampleRate = static_cast<int32>(Rate)};
			const int32 Frames = Data->Num() / (Clip.FrameSamples() * static_cast<int32>(sizeof(int16)));

			if (Frames <= 0 || Frames > static_cast<int64>(LongestSeconds * Clip.SampleRate))
			{
				return MakeError(FString::Printf(TEXT("It holds %d frames at %d Hz, not between one and %.0f seconds' worth."), Frames, Clip.SampleRate, LongestSeconds));
			}

			Clip.Samples.Reserve(Frames * Clip.FrameSamples());

			for (int32 Sample = 0; Sample < Frames * Clip.FrameSamples(); ++Sample)
			{
				Clip.Samples.Add(static_cast<float>(static_cast<int16>(NumberAt(*Data, Sample * static_cast<int32>(sizeof(int16)), 2))) / FullScale);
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
			const Audio::FResamplingParameters Parameters{Audio::EResamplingMethod::BestSinc, Clip->FrameSamples(), static_cast<float>(Clip->SampleRate), static_cast<float>(SampleRate), Input};
			Output.SetNumZeroed(Audio::GetOutputBufferSize(Parameters));
			Audio::FResamplerResults Results;
			Results.OutBuffer = &Output;
			const bool bIsResampled = Audio::Resample(Parameters, Results);
			checkf(bIsResampled, TEXT("The engine resamples any clip between two rates it knows."));

			const TSharedRef<FSoundClip> Resampled = MakeShared<FSoundClip>();
			Resampled->Channels = Clip->Channels;
			Resampled->SampleRate = SampleRate;
			Resampled->Samples.Append(Output.GetData(), Results.OutputFramesGenerated * Clip->FrameSamples());

			return Resampled;
		}
	}
}
