#include "Misc/AutomationTest.h"

#include "Audio.h"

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
				TestEqual(TEXT("Its channels"), Clip.GetValue().Channels, 1);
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

		It(TEXT("reads no further than a file that is cut off reaches"), [this]() {
			const TArray<uint8> Whole = Wav(Tone(0.1, VoiceRate), 1, VoiceRate);
			const TValueOrError<FSoundClip, FString> Clip = SoundClips::OfWav(MakeArrayView(Whole).Left(Whole.Num() / 2));

			TestTrue(TEXT("It is refused or shorter"), Clip.HasError() || Clip.GetValue().Seconds() < 0.06);
		});
	});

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
