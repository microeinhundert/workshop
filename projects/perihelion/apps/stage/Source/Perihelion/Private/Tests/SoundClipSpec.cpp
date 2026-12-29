#include "Misc/AutomationTest.h"

#include "Audio.h"
#include "Memory/SharedBuffer.h"
#include "Sound/SoundWave.h"
#include "UObject/Package.h"

#include "HallSound/SoundClip.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The clips the stage's sound is laid out of, from a file's bytes and at another rate.
 */
BEGIN_DEFINE_SPEC(FSoundClipSpec, "Perihelion.SoundClip", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The rate the Launcher's voice speaks at, Hz.
 */
static constexpr int32 VoiceRate = 24000;

/**
 * The samples of a tone of 440 Hz at half of full scale.
 */
static TArray<int16> Tone(const double Seconds, const int32 SampleRate)
{
	TArray<int16> Samples;

	for (int32 Frame = 0; Frame < FMath::RoundToInt32(Seconds * SampleRate); ++Frame)
	{
		Samples.Add(static_cast<int16>(16384.0 * FMath::Sin(UE_DOUBLE_TWO_PI * 440.0 * Frame / SampleRate)));
	}

	return Samples;
}

/**
 * A WAV file of 16-bit samples.
 */
static TArray<uint8> Wav(const TArray<int16>& Samples, const int32 Channels, const int32 SampleRate)
{
	TArray<uint8> File;
	SerializeWaveFile(File, reinterpret_cast<const uint8*>(Samples.GetData()), static_cast<int32>(Samples.NumBytes()), Channels, SampleRate);

	return File;
}

#if WITH_EDITORONLY_DATA
/**
 * A sound asset as the Generator writes them, uncompressed and whole in memory, that says to hold so many frames.
 */
static USoundWave& Asset(const TArray<int16>& Samples, const int32 SampleRate, const int32 Frames)
{
	const TArray<uint8> File = Wav(Samples, 1, SampleRate);
	USoundWave& Wave = *NewObject<USoundWave>(GetTransientPackage());
	Wave.RawData.UpdatePayload(FSharedBuffer::Clone(File.GetData(), File.Num()), &Wave);
	Wave.SetImportedSampleRate(SampleRate);
	Wave.SetSampleRate(SampleRate);
	Wave.NumChannels = 1;
	Wave.TotalSamples = static_cast<float>(Frames);
	Wave.Duration = static_cast<float>(static_cast<double>(Frames) / SampleRate);
	Wave.LoadingBehavior = ESoundWaveLoadingBehavior::ForceInline;
	Wave.SetSoundAssetCompressionType(ESoundAssetCompressionType::PCM);

	return Wave;
}
#endif

END_DEFINE_SPEC(FSoundClipSpec)

void FSoundClipSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("from a WAV file"), [this]() {
		It(TEXT("holds every sample of the voice's kind of file, -1 to 1"), [this]() {
			const TArray<int16> Samples = Tone(0.5, VoiceRate);
			const TValueOrError<FSoundClip, FString> Clip = SoundClips::OfWav(Wav(Samples, 1, VoiceRate));

			if (TestTrue(TEXT("It is read"), Clip.HasValue()))
			{
				TestTrue(TEXT("It has one channel"), Clip.GetValue().Channels == ESoundChannels::Mono);
				TestEqual(TEXT("Its rate"), Clip.GetValue().SampleRate, VoiceRate);
				TestEqual(TEXT("Its length, seconds"), Clip.GetValue().Seconds(), 0.5, 1e-9);
				TestEqual(TEXT("A sample of it"), Clip.GetValue().Samples[1234], static_cast<float>(Samples[1234]) / 32768.0f, 1e-6f);
			}
		});

		It(TEXT("refuses what is no sound of that kind"), [this]() {
			const TArray<uint8> Whole = Wav(Tone(0.1, VoiceRate), 1, VoiceRate);
			const TArray<uint8> Page = {'<', 'h', 't', 'm', 'l', '>'};

			TestTrue(TEXT("Nothing"), SoundClips::OfWav({}).HasError());
			TestTrue(TEXT("A page"), SoundClips::OfWav(Page).HasError());
			TestTrue(TEXT("A header without its samples"), SoundClips::OfWav(MakeArrayView(Whole).Left(44)).HasError());
			TestTrue(TEXT("Four channels"), SoundClips::OfWav(Wav(Tone(0.1, VoiceRate), 4, VoiceRate)).HasError());
			TestTrue(TEXT("A sound longer than any announcement"), SoundClips::OfWav(Wav(Tone(SoundClips::LongestSeconds + 0.1, 8000), 1, 8000)).HasError());
		});

		It(TEXT("holds the left and the right of a file of two channels"), [this]() {
			const TValueOrError<FSoundClip, FString> Clip = SoundClips::OfWav(Wav({16384, -16384, 8192, -8192}, 2, VoiceRate));

			if (TestTrue(TEXT("It is read"), Clip.HasValue()))
			{
				TestTrue(TEXT("It has two channels"), Clip.GetValue().Channels == ESoundChannels::Stereo);
				TestEqual(TEXT("Its frames"), Clip.GetValue().Frames(), 2);
				TestEqual(TEXT("The right of its second frame"), Clip.GetValue().Samples[3], -0.25f, 1e-6f);
			}
		});

		It(TEXT("refuses a file that is cut off, wherever, and leaves its bytes as they are"), [this]() {
			const TArray<uint8> Whole = Wav(Tone(0.1, VoiceRate), 1, VoiceRate);

			// Inside the twelve bytes a file begins with, inside its format, at the samples' own header, and inside
			// the samples, whose chunk then names more than the file holds.
			for (const int32 Length : {1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 16, 20, 30, 36, 40, 43, 45, Whole.Num() / 2, Whole.Num() - 1})
			{
				// A copy of its own length, so that a byte read past it is one past what the system gave.
				const TArray<uint8> Cut(MakeArrayView(Whole).Left(Length));
				TestTrue(FString::Printf(TEXT("%d bytes of %d are refused"), Length, Whole.Num()), SoundClips::OfWav(Cut).HasError());
				TestTrue(FString::Printf(TEXT("%d bytes stay as they were"), Length), FMemory::Memcmp(Cut.GetData(), Whole.GetData(), Length) == 0);
			}
		});

		It(TEXT("finds the samples behind a chunk it does not know, of an odd length too"), [this]() {
			const TArray<int16> Samples = Tone(0.1, VoiceRate);
			TArray<uint8> File = Wav(Samples, 1, VoiceRate);
			// Three bytes of a note and the byte that fills them up, between the format and the samples.
			File.Insert({'n', 'o', 't', 'e', 3, 0, 0, 0, 'a', 'b', 'c', 0}, 36);
			const TValueOrError<FSoundClip, FString> Clip = SoundClips::OfWav(File);

			if (TestTrue(TEXT("It is read"), Clip.HasValue()))
			{
				TestEqual(TEXT("Its frames"), Clip.GetValue().Frames(), Samples.Num());
				TestEqual(TEXT("A sample of it"), Clip.GetValue().Samples[1234], static_cast<float>(Samples[1234]) / 32768.0f, 1e-6f);
			}
		});

		It(TEXT("refuses samples that are not 16-bit whole numbers, whatever else the header says"), [this]() {
			const TArray<uint8> Whole = Wav(Tone(0.1, VoiceRate), 1, VoiceRate);

			/**
			 * The file with one byte of its header changed: the kind of the samples stands in the format's first two
			 * bytes, behind the twenty the file begins with, and their bits in its last two.
			 */
			const auto Patched = [&Whole](const int32 At, const uint8 Value) {
				TArray<uint8> File = Whole;
				File[At] = Value;

				return File;
			};

			TestTrue(TEXT("The file as it was is read"), SoundClips::OfWav(Whole).HasValue());
			TestTrue(TEXT("8 bits"), SoundClips::OfWav(Patched(34, 8)).HasError());
			TestTrue(TEXT("24 bits"), SoundClips::OfWav(Patched(34, 24)).HasError());
			TestTrue(TEXT("Floating point"), SoundClips::OfWav(Patched(20, 3)).HasError());
		});

		It(TEXT("reads the names of a file's parts to the letter"), [this]() {
			const TArray<uint8> Whole = Wav(Tone(0.1, VoiceRate), 1, VoiceRate);

			/**
			 * The file with four letters of its header written over.
			 */
			const auto Renamed = [&Whole](const int32 At, const FAnsiStringView Name) {
				TArray<uint8> File = Whole;
				FMemory::Memcpy(File.GetData() + At, Name.GetData(), Name.Len());

				return File;
			};

			TestTrue(TEXT("riff"), SoundClips::OfWav(Renamed(0, ANSITEXTVIEW("riff"))).HasError());
			TestTrue(TEXT("wave"), SoundClips::OfWav(Renamed(8, ANSITEXTVIEW("wave"))).HasError());
			TestTrue(TEXT("FMT"), SoundClips::OfWav(Renamed(12, ANSITEXTVIEW("FMT "))).HasError());
			TestTrue(TEXT("DATA"), SoundClips::OfWav(Renamed(36, ANSITEXTVIEW("DATA"))).HasError());
		});

		It(TEXT("refuses a file larger than the longest sound's"), [this]() {
			TArray<uint8> File = Wav(Tone(0.1, VoiceRate), 1, VoiceRate);
			File.AddZeroed(SoundClips::LongestWavBytes + 1 - File.Num());

			TestTrue(TEXT("It is refused"), SoundClips::OfWav(File).HasError());
		});
	});

#if WITH_EDITORONLY_DATA
	Describe(TEXT("from a sound asset"), [this]() {
		It(TEXT("holds every sample the asset was written with, -1 to 1"), [this]() {
			const TArray<int16> Samples = Tone(0.5, 48000);
			const TValueOrError<FSoundClip, FString> Clip = SoundClips::Of(Asset(Samples, 48000, Samples.Num()));

			if (!TestTrue(FString::Printf(TEXT("It is read: %s"), Clip.HasError() ? *Clip.GetError() : TEXT("yes")), Clip.HasValue()) || !TestEqual(TEXT("Its frames"), Clip.GetValue().Frames(), Samples.Num()))
			{
				return;
			}

			float Furthest = 0.0f;

			for (int32 Frame = 0; Frame < Samples.Num(); ++Frame)
			{
				Furthest = FMath::Max(Furthest, FMath::Abs(Clip.GetValue().Samples[Frame] - static_cast<float>(Samples[Frame]) / 32768.0f));
			}

			TestTrue(TEXT("It has one channel"), Clip.GetValue().Channels == ESoundChannels::Mono);
			TestEqual(TEXT("Its rate"), Clip.GetValue().SampleRate, 48000);
			TestEqual(TEXT("How far its samples are off, at most"), Furthest, 0.0f, 1e-6f);
		});

		It(TEXT("holds the last frame of a length the engine counts one short"), [this]() {
			// 24014 frames at 48 kHz last a time whose single precision times the rate is a hair under 24014.
			const TArray<int16> Samples = Tone(24014.0 / 48000.0, 48000);
			const TValueOrError<FSoundClip, FString> Clip = SoundClips::Of(Asset(Samples, 48000, Samples.Num()));

			if (TestEqual(TEXT("The frames of the tone"), Samples.Num(), 24014) && TestTrue(TEXT("It is read"), Clip.HasValue()) && TestEqual(TEXT("Its frames"), Clip.GetValue().Frames(), Samples.Num()))
			{
				TestEqual(TEXT("Its last sample"), Clip.GetValue().Samples.Last(), static_cast<float>(Samples.Last()) / 32768.0f, 1e-6f);
			}
		});

		It(TEXT("refuses an asset that holds fewer samples than it says"), [this]() {
			const TArray<int16> Samples = Tone(0.5, 48000);

			TestTrue(TEXT("It is refused"), SoundClips::Of(Asset(Samples, 48000, 2 * Samples.Num())).HasError());
		});
	});
#endif

	It(TEXT("lasts as long and is as loud at the rate of the device"), [this]() {
		const TValueOrError<FSoundClip, FString> Voice = SoundClips::OfWav(Wav(Tone(0.5, VoiceRate), 1, VoiceRate));
		const TSharedRef<const FSoundClip> Clip = MakeShared<const FSoundClip>(Voice.GetValue());
		const TSharedRef<const FSoundClip> Played = SoundClips::AtRate(Clip, 48000);
		double Power = 0.0;

		for (const float Sample : Played->Samples)
		{
			Power += FMath::Square(Sample);
		}

		TestEqual(TEXT("Its rate"), Played->SampleRate, 48000);
		TestEqual(TEXT("Its length, seconds"), Played->Seconds(), 0.5, 0.002);
		TestEqual(TEXT("Its mean level, that of a tone at half of full scale"), FMath::Sqrt(Power / Played->Samples.Num()), 0.5 / UE_DOUBLE_SQRT_2, 0.005);
		TestTrue(TEXT("At its own rate it stays the same"), &SoundClips::AtRate(Clip, VoiceRate).Get() == &Clip.Get());
	});
}

#endif
