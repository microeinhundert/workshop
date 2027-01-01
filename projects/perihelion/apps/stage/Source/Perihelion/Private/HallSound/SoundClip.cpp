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
			 * How many frames a conversion takes at a time.
			 */
			constexpr int32 FramesAtATime = 65536;

			/**
			 * How many more frames than its input makes one step of a conversion
			 * may give: what the resampler held back of the steps before, and rounding.
			 */
			constexpr int32 FramesHeldBack = 4096;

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
			 * The number that two or four bytes of a file spell from one on,
			 * the lowest first. The caller has seen that they are there.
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
			 * Whether four letters stand in a file from a byte on, to the letter:
			 * `riff` is no `RIFF`. The caller has seen that the bytes are there.
			 */
			bool IsNamed(const TConstArrayView<uint8> Bytes, const int32 At, const FAnsiStringView Name)
			{
				return FMemory::Memcmp(Bytes.GetData() + At, Name.GetData(), Name.Len()) == 0;
			}

			/**
			 * The channels and the rate that the format of a WAV file names, or why it is none of a clip.
			 */
			TValueOrError<FWavHead, FString> FormatOf(const TConstArrayView<uint8> Format)
			{
				const uint32 Kind = NumberAt(Format, 0, 2);
				const uint32 Count = NumberAt(Format, 2, 2);
				const TOptional<ESoundChannels> Channels = ChannelsOf(static_cast<int32>(Count));
				const uint32 Rate = NumberAt(Format, 4, 4);
				const uint32 Bits = NumberAt(Format, 14, 2);

				if (Kind != PlainFormat || Bits != SampleBits || !Channels || !SampleRates.Contains(static_cast<int32>(Rate)))
				{
					return MakeError(FString::Printf(TEXT("It holds format %u of %u bits and %u channels at %u Hz, not 16-bit PCM of one or two channels."), Kind, Bits, Count, Rate));
				}

				return MakeValue(FWavHead{.Channels = *Channels, .SampleRate = static_cast<int32>(Rate)});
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
					// What is not streamed comes whole or filled up with silence,
					// which the sound's own word on its length is held against.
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
			Clip.Samples.SetNumZeroed(static_cast<int32>(Told.SampleDataSize / sizeof(int16)));
			const int32 Named = Data->GetNumFrames();
			const int64 Wanted = static_cast<int64>(Clip.Samples.NumBytes());
			const int64 Got = DecodedBytes(*Decoder, bIsStreamed, Clip.Samples);

			if (Wanted == 0 || Got != Wanted || Clip.Frames() < Named)
			{
				return MakeError(FString::Printf(TEXT("%s gave %lld bytes of the %lld its samples have, for the %d frames it names."), *Wave.GetPathName(), Got, Wanted, Named));
			}

			return MakeValue(MoveTemp(Clip));
		}

		int16 SampleOf(const float Level)
		{
			return static_cast<int16>(FMath::Clamp(FMath::RoundToInt32(Level * FSoundClip::FullScale), MIN_int16, MAX_int16));
		}

		double FWavHead::Seconds() const
		{
			return static_cast<double>(Frames) / SampleRate;
		}

		TOptional<TValueOrError<FWavHead, FString>> WavHeadOf(const TConstArrayView<uint8> Bytes, const double LongestSeconds)
		{
			/**
			 * What the bytes say once there are enough of them: the head, or why the file cannot be played.
			 */
			using FOutcome = TValueOrError<FWavHead, FString>;

			if (Bytes.Num() < WavHeadBytes)
			{
				return {};
			}

			if (!IsNamed(Bytes, 0, ANSITEXTVIEW("RIFF")) || !IsNamed(Bytes, 8, ANSITEXTVIEW("WAVE")))
			{
				return FOutcome(MakeError(FString(TEXT("It is no WAV file."))));
			}

			TOptional<FWavHead> Head;
			int64 At = WavHeadBytes;

			while (At + ChunkHeadBytes <= Bytes.Num())
			{
				const int32 Chunk = static_cast<int32>(At);
				const int64 Length = NumberAt(Bytes, Chunk + 4, 4);

				if (IsNamed(Bytes, Chunk, ANSITEXTVIEW("data")))
				{
					if (!Head)
					{
						return FOutcome(MakeError(FString(CutOff)));
					}

					const int64 Frames = Length / (static_cast<int64>(Head->Channels) * static_cast<int64>(sizeof(int16)));

					if (Frames <= 0 || Frames > static_cast<int64>(LongestSeconds * Head->SampleRate))
					{
						return FOutcome(MakeError(FString::Printf(TEXT("It holds %lld frames at %d Hz, not between one and %.0f seconds' worth."), Frames, Head->SampleRate, LongestSeconds)));
					}

					Head->Frames = static_cast<int32>(Frames);
					Head->SamplesAt = Chunk + ChunkHeadBytes;

					return FOutcome(MakeValue(*Head));
				}

				if (IsNamed(Bytes, Chunk, ANSITEXTVIEW("fmt ")))
				{
					if (Length < FormatBytes)
					{
						return FOutcome(MakeError(FString(CutOff)));
					}

					if (At + ChunkHeadBytes + FormatBytes > Bytes.Num())
					{
						return {};
					}

					FOutcome Format = FormatOf(Bytes.Mid(Chunk + ChunkHeadBytes, FormatBytes));

					if (Format.HasError())
					{
						return Format;
					}

					Head = Format.GetValue();
				}

				// A chunk of an odd length is followed by a byte that belongs to none.
				At += ChunkHeadBytes + Length + Length % 2;
			}

			return {};
		}

		TValueOrError<FSoundClip, FString> OfWav(const TConstArrayView<uint8> Bytes, const double LongestSeconds)
		{
			if (const int32 Most = MostWavBytes(LongestSeconds); Bytes.Num() > Most)
			{
				return MakeError(FString::Printf(TEXT("Its %d bytes are more than the %d of the longest file."), Bytes.Num(), Most));
			}

			TOptional<TValueOrError<FWavHead, FString>> Read = WavHeadOf(Bytes, LongestSeconds);

			if (Read && Read->HasError())
			{
				return MakeError(Read->StealError());
			}

			FSoundClip Clip;

			if (Read)
			{
				Clip.Channels = Read->GetValue().Channels;
				Clip.SampleRate = Read->GetValue().SampleRate;
			}

			const int32 Samples = Read ? Read->GetValue().Frames * Clip.FrameSamples() : 0;

			if (!Read || static_cast<int64>(Samples) * static_cast<int64>(sizeof(int16)) > Bytes.Num() - Read->GetValue().SamplesAt)
			{
				return MakeError(FString(CutOff));
			}

			static_assert(PLATFORM_LITTLE_ENDIAN, "A WAV file spells its samples the lowest byte first, as the machine does.");
			Clip.Samples.SetNumUninitialized(Samples);
			FMemory::Memcpy(Clip.Samples.GetData(), Bytes.GetData() + Read->GetValue().SamplesAt, Clip.Samples.NumBytes());

			return MakeValue(MoveTemp(Clip));
		}

		TSharedRef<const FSoundClip> AtRate(const TSharedRef<const FSoundClip>& Clip, const int32 SampleRate)
		{
			if (Clip->SampleRate == SampleRate)
			{
				return Clip;
			}

			const std::atomic<bool> bIsLetGo = false;

			return MakeShared<const FSoundClip>(*ConvertedUnless(*Clip, SampleRate, bIsLetGo));
		}

		TOptional<FSoundClip> ConvertedUnless(const FSoundClip& Clip, const int32 SampleRate, const std::atomic<bool>& bIsLetGo)
		{
			const int32 Channels = Clip.FrameSamples();
			const double Ratio = static_cast<double>(SampleRate) / Clip.SampleRate;
			FSoundClip Converted{.Channels = Clip.Channels, .SampleRate = SampleRate};
			Converted.Samples.Reserve((FMath::CeilToInt32(Clip.Frames() * Ratio) + FramesHeldBack) * Channels);

			Audio::FResampler Resampler;
			Resampler.Init(Audio::EResamplingMethod::BestSinc, static_cast<float>(Ratio), Channels);
			TArray<float> In;
			In.SetNumUninitialized(FramesAtATime * Channels);
			const int32 MostFrames = FMath::CeilToInt32(FramesAtATime * Ratio) + FramesHeldBack;
			TArray<float> Out;
			Out.SetNumUninitialized(MostFrames * Channels);

			for (int32 First = 0; First < Clip.Frames(); First += FramesAtATime)
			{
				if (bIsLetGo)
				{
					return {};
				}

				const int32 Frames = FMath::Min(FramesAtATime, Clip.Frames() - First);

				for (int32 Sample = 0; Sample < Frames * Channels; ++Sample)
				{
					In[Sample] = static_cast<float>(Clip.Samples[First * Channels + Sample]) / FSoundClip::FullScale;
				}

				int32 Came = 0;
				const int32 Error = Resampler.ProcessAudio(In.GetData(), Frames, First + Frames == Clip.Frames(), Out.GetData(), MostFrames, Came);
				checkf(Error == 0 && Came < MostFrames, TEXT("The engine resamples any clip between two rates it knows, and holds little of it back."));

				for (int32 Sample = 0; Sample < Came * Channels; ++Sample)
				{
					Converted.Samples.Add(SampleOf(Out[Sample]));
				}
			}

			return Converted;
		}
	}
}
