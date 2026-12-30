#include "Misc/AutomationTest.h"

#include "Sound/SoundWave.h"

#include "HallSound/HeartSynth.h"
#include "HallSound/OpeningBedSynth.h"
#include "HallSound/SoundWriter.h"
#include "HallSound/SynthParts.h"
#include "Kernel/GeneratorContext.h"
#include "OpeningSound.h"
#include "StageAssets.h"
#include "Tests/TwoRuns.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The sounds the Generator computes and writes.
 */
BEGIN_DEFINE_SPEC(FSoundWriterSpec, "Perihelion.SoundWriter", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The loudest of some samples.
 */
static float Loudest(const TConstArrayView<float> Samples)
{
	float Most = 0.0f;

	for (const float Sample : Samples)
	{
		Most = FMath::Max(Most, FMath::Abs(Sample));
	}

	return Most;
}

END_DEFINE_SPEC(FSoundWriterSpec)

void FSoundWriterSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("saves a sound byte for byte the same in two runs"), [this]() {
		const FString Package = TEXT("/Game/SoundWriterSpec/S_Twice");
		const TArray<FString> Files = {TwoRuns::FileOf(Package)};

		/**
		 * Writes a heart's beat in a run.
		 */
		const auto Write = [&Package](FGeneratorContext& Run) {
			WriteSound(Run, Package, HeartSynth::Samples(), 1, HeartSynth::SampleRate);
		};

		const TArray<TArray<uint8>> First = TwoRuns::SavedBytes(*this, Files, Write);
		const TArray<TArray<uint8>> Second = TwoRuns::SavedBytes(*this, Files, Write);

		TwoRuns::TestSameBytes(*this, TEXT("The sound"), First[0], Second[0]);
	});

	It(TEXT("gives a sound of other samples another identity, so no old one plays from the engine's cache"), [this]() {
		const FString Package = TEXT("/Game/SoundWriterSpec/S_Louder");

		/**
		 * What the engine knows the compressed form of a run's sound by, whose samples hold one level.
		 */
		const auto IdentityOf = [this, &Package](const float Level) {
			TArray<float> Samples;
			Samples.Init(Level, HeartSynth::SampleRate / 10);
			TwoRuns::SavedBytes(*this, {TwoRuns::FileOf(Package)}, [&Package, &Samples](FGeneratorContext& Run) {
				WriteSound(Run, Package, Samples, 1, HeartSynth::SampleRate);
			});
			const USoundWave* const Wave = FindObject<USoundWave>(nullptr, *StageAssets::ObjectPath(Package));
			TestNotNull(TEXT("The sound that was written"), Wave);

			return Wave ? Wave->CompressedDataGuid : FGuid();
		};

		const FGuid Soft = IdentityOf(0.2f);
		const FGuid Loud = IdentityOf(0.4f);
		TestTrue(TEXT("They differ"), Soft.IsValid() && Loud.IsValid() && Soft != Loud);
	});

	It(TEXT("computes a heart's beat that starts and ends in silence, at its level, low in tone"), [this]() {
		const TArray<float> Samples = HeartSynth::Samples();
		float Loudest = 0.0f;
		int32 Crossings = 0;

		for (int32 Frame = 1; Frame < Samples.Num(); ++Frame)
		{
			Loudest = FMath::Max(Loudest, FMath::Abs(Samples[Frame]));
			Crossings += (Samples[Frame - 1] < 0.0f) != (Samples[Frame] < 0.0f) ? 1 : 0;
		}

		TestEqual(TEXT("Its first sample"), Samples[0], 0.0f, 1e-6f);
		TestEqual(TEXT("Its last sample"), Samples.Last(), 0.0f, 1e-6f);
		TestEqual(TEXT("Its loudest sample"), Loudest, static_cast<float>(HeartSynth::Peak), 1e-4f);
		TestTrue(TEXT("Its mean tone, Hz"), FMath::IsWithin(Crossings / 2.0 / HeartSynth::Seconds, 40.0, 60.0));
	});

	It(TEXT("computes a bed that is barely there under the heart, rises as the skin catches and with the sun, falls nearly silent for the ring, strikes with the name, climbs under it and is silent in the dark"), [this]() {
		const OpeningSound::FMarks Marks = OpeningSound::Marks();
		const TArray<float> Bed = OpeningBedSynth::Bed(Marks);
		constexpr int32 Second = SynthParts::SampleRate * SynthParts::Channels;

		/**
		 * The mean level of a channel, or of both, between two moments of it, seconds, dB of full scale.
		 */
		const auto Level = [&Bed](const double From, const double To, const TOptional<int32> Channel = {}) {
			double Power = 0.0;
			int32 Count = 0;

			for (int32 Sample = FMath::RoundToInt32(From * SynthParts::SampleRate) * SynthParts::Channels; Sample < FMath::RoundToInt32(To * SynthParts::SampleRate) * SynthParts::Channels; ++Sample)
			{
				if (Channel.Get(Sample % SynthParts::Channels) == Sample % SynthParts::Channels)
				{
					Power += FMath::Square(static_cast<double>(Bed[Sample]));
					++Count;
				}
			}

			return 10.0 * FMath::LogX(10.0, FMath::Max(Power / Count, 1e-20));
		};

		const double Still = Level(0.0, Marks.Skin - 1.5);
		const double Rising = Level(Marks.Skin - 1.0, Marks.Skin - 0.5);
		const double Skin = Level(Marks.Skin, Marks.Skin + 0.5);
		const double Roar = Level(Marks.Glitch[0].From - 0.4, Marks.Glitch[0].From);
		const double Struck = Level(Marks.Crossing, Marks.Crossing + 0.2);
		const double Sun = Level(Marks.Crossing + 0.5, Marks.Crossing + 1.0);
		const double Ring = Level(Marks.Covered + 2.2, Marks.Name - 0.6);
		const double Name = Level(Marks.Name, Marks.Name + 0.5);
		const double Spoken = Level(Marks.Spoken - Marks.Beat, Marks.Spoken);
		const double Last = Level(Marks.Black - 2.0 * Marks.Beat, Marks.Black);
		const double OnLeft = Level(Marks.Crossing + 1.0, Marks.Crossing + 1.5, 0);
		const double OnRight = Level(Marks.Crossing + 1.0, Marks.Crossing + 1.5, 1);
		AddInfo(FString::Printf(TEXT("Mean levels, dB of full scale: under the heart %.1f, as the skin catches %.1f and by its first beat %.1f, its roar %.1f, as the sun is whole %.1f and once its brass has swelled %.1f, the ring %.1f, the name %.1f, as the "
									 "voice ends %.1f, the last two beats before the dark %.1f; "
									 "as the Earth comes %.1f on the left and %.1f on the right"),
			Still, Rising, Skin, Roar, Struck, Sun, Ring, Name, Spoken, Last, OnLeft, OnRight));

		TestEqual(TEXT("How long it lasts, seconds"), static_cast<double>(Bed.Num()) / Second, Marks.Hit, 1e-4);
		TestEqual(TEXT("Its first sample"), Bed[0], 0.0f);
		TestTrue(TEXT("Its loudest sample leaves the heart and the voice room"), Loudest(Bed) > 0.25f && Loudest(Bed) < 0.45f);
		TestTrue(TEXT("It is barely there under the heart"), Still < -30.0 && Still > -60.0);
		TestTrue(TEXT("It rises for a second before the skin's first beat"), Rising > Still + 6.0 && Skin > Rising + 6.0);
		TestTrue(TEXT("The sun is louder than the skin's roar, and its brass swells"), Sun > Roar + 6.0 && Sun > Struck + 2.0);
		TestTrue(TEXT("The Earth comes from the left"), OnLeft > OnRight + 0.5);
		TestTrue(TEXT("The ring is nearly silent"), Ring < Sun - 20.0);
		TestTrue(TEXT("The name strikes out of it"), Name > Ring + 15.0);
		TestTrue(TEXT("It climbs from where the voice ends"), Last > Spoken);

		const int32 Dark = FMath::RoundToInt32(Marks.Black * SynthParts::SampleRate) * SynthParts::Channels;
		TestEqual(TEXT("The dark lasts a beat, seconds"), static_cast<double>(Bed.Num() - Dark) / Second, Marks.Beat, 1e-4);
		TestEqual(TEXT("The loudest sample in the dark"), Loudest(MakeArrayView(Bed).RightChop(Dark)), 0.0f);
		TestTrue(TEXT("It is still heard a hundredth of a second before the dark"), Loudest(MakeArrayView(Bed).Slice(Dark - Second / 50, Second / 100)) > 0.0f);
		TestTrue(TEXT("The same moments give the same samples"), OpeningBedSynth::Bed(Marks) == Bed);
	});

	It(TEXT("stutters on the steps of the glitch that are torn"), [this]() {
		const OpeningSound::FMarks Marks = OpeningSound::Marks();
		const TArray<float> Bed = OpeningBedSynth::Bed(Marks);
		OpeningSound::FMarks Whole = Marks;

		for (OpeningSound::FGlitchStep& Step : Whole.Glitch)
		{
			Step.bIsTorn = false;
		}

		const TArray<float> Unbroken = OpeningBedSynth::Bed(Whole);

		for (const OpeningSound::FGlitchStep& Step : Marks.Glitch)
		{
			const int32 First = FMath::RoundToInt32((Step.From + 0.25 * Step.Seconds) * SynthParts::SampleRate) * SynthParts::Channels;
			const int32 Count = FMath::RoundToInt32(0.5 * Step.Seconds * SynthParts::SampleRate) * SynthParts::Channels;
			float Changed = 0.0f;

			for (int32 Sample = First; Sample < First + Count; ++Sample)
			{
				Changed = FMath::Max(Changed, FMath::Abs(Bed[Sample] - Unbroken[Sample]));
			}

			TestTrue(FString::Printf(TEXT("The step at %.3f s: %.4f of full scale is other than it would be"), Step.From, Changed), Changed > 0.01f || !Step.bIsTorn);
		}
	});

	It(TEXT("computes a brass that swells for more than a second and dies away"), [this]() {
		const TArray<float> Answer = OpeningBedSynth::Answer();

		/**
		 * The loudest sample between two moments of it, seconds.
		 */
		const auto Peak = [&Answer](const double From, const double To) {
			const int32 First = FMath::RoundToInt32(From * SynthParts::SampleRate) * SynthParts::Channels;

			return Loudest(MakeArrayView(Answer).Slice(First, FMath::RoundToInt32(To * SynthParts::SampleRate) * SynthParts::Channels - First));
		};

		TestEqual(TEXT("How long it lasts, seconds"), static_cast<double>(Answer.Num()) / SynthParts::Channels / SynthParts::SampleRate, OpeningSound::AnswerSeconds, 1e-4);
		TestEqual(TEXT("Its first sample"), Answer[0], 0.0f);
		TestEqual(TEXT("Its last sample"), Answer.Last(), 0.0f, 1e-3f);
		TestTrue(TEXT("Soft in its first tenth"), Peak(0.0, 0.1) < 0.3f * Peak(1.0, 1.6));
		TestTrue(TEXT("Still swelling at half a second"), Peak(0.4, 0.5) < 0.8f * Peak(1.0, 1.6));
	});

	It(TEXT("computes a hit that strikes at once, is the loudest sound of the opening, and has rung out before the show is on its own"), [this]() {
		const OpeningSound::FMarks Marks = OpeningSound::Marks();
		const TArray<float> Hit = OpeningBedSynth::Hit(Marks);
		const float Peak = Loudest(Hit);
		const int32 Loud = Hit.IndexOfByPredicate([Peak](const float Sample) {
			return FMath::Abs(Sample) > 0.5f * Peak;
		});

		TestEqual(TEXT("Its first sample"), Hit[0], 0.0f);
		TestEqual(TEXT("Its last sample"), Hit.Last(), 0.0f, 1e-3f);
		TestTrue(TEXT("It is louder than the bed and the heart"), Peak > 2.0f * Loudest(OpeningBedSynth::Bed(Marks)) && Peak > HeartSynth::Peak * OpeningSound::HeartBeats()[0].Gain);
		TestTrue(TEXT("It is at half its loudest within two hundredths of a second"), Loud >= 0 && Loud < SynthParts::Channels * SynthParts::SampleRate / 50);
		TestTrue(TEXT("It is no longer than it rings on in the show"), static_cast<double>(Hit.Num()) / SynthParts::Channels / SynthParts::SampleRate <= Marks.Ring);
		TestTrue(TEXT("The same moments give the same samples"), OpeningBedSynth::Hit(Marks) == Hit);
	});

	It(TEXT("wrote the bed, the brass and the hit the stage loads, as long as they were computed"), [this]() {
		const OpeningSound::FMarks Marks = OpeningSound::Marks();

		for (const TPair<const TCHAR*, int32>& Sound : {MakeTuple(StageAssets::OpeningBedSound, OpeningBedSynth::Bed(Marks).Num() / SynthParts::Channels), MakeTuple(StageAssets::OpeningAnswerSound, OpeningBedSynth::Answer().Num() / SynthParts::Channels),
				 MakeTuple(StageAssets::OpeningHitSound, OpeningBedSynth::Hit(Marks).Num() / SynthParts::Channels)})
		{
			const USoundWave* const Wave = LoadObject<USoundWave>(nullptr, *StageAssets::ObjectPath(StageAssets::SoundPath(Sound.Key)), nullptr, LOAD_NoWarn | LOAD_Quiet);

			if (TestNotNull(FString::Printf(TEXT("%s, which the Generator wrote"), Sound.Key), Wave))
			{
				TestEqual(FString::Printf(TEXT("%s: its length, seconds"), Sound.Key), Wave->Duration, static_cast<float>(Sound.Value) / SynthParts::SampleRate, 1e-4f);
				TestTrue(FString::Printf(TEXT("%s is not compressed"), Sound.Key), Wave->GetSoundAssetCompressionType() == ESoundAssetCompressionType::PCM);
				TestTrue(FString::Printf(TEXT("%s is not streamed"), Sound.Key), Wave->LoadingBehavior == ESoundWaveLoadingBehavior::ForceInline);
			}
		}
	});

	It(TEXT("wrote the beat the stage loads, uncompressed and whole in memory"), [this]() {
		const USoundWave* const Heart = LoadObject<USoundWave>(nullptr, *StageAssets::ObjectPath(StageAssets::SoundPath(StageAssets::HeartSound)), nullptr, LOAD_NoWarn | LOAD_Quiet);

		if (TestNotNull(TEXT("The sound the Generator wrote"), Heart))
		{
			TestEqual(TEXT("Its length, seconds"), Heart->Duration, static_cast<float>(HeartSynth::Seconds), 1e-4f);
			TestTrue(TEXT("It is not compressed"), Heart->GetSoundAssetCompressionType() == ESoundAssetCompressionType::PCM);
			TestTrue(TEXT("It is not streamed"), Heart->LoadingBehavior == ESoundWaveLoadingBehavior::ForceInline);
		}
	});
}

#endif
