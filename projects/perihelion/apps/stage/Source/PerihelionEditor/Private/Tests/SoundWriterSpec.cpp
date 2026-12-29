#include "Misc/AutomationTest.h"

#include "Sound/SoundWave.h"

#include "HallSound/HeartSynth.h"
#include "HallSound/OpeningBedSynth.h"
#include "HallSound/SoundWriter.h"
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

	It(TEXT("computes a bed that comes out of silence, is barely there under the heart, rises, thins for the voice, rises again and is silent in the dark"), [this]() {
		const OpeningSound::FMarks Marks = OpeningSound::Marks();
		const TArray<float> Bed = OpeningBedSynth::Bed(Marks);

		/**
		 * The mean level between two moments of it, seconds, dB of full scale.
		 */
		const auto Level = [&Bed](const double From, const double To) {
			double Power = 0.0;
			const int32 First = FMath::RoundToInt32(From * OpeningBedSynth::SampleRate);
			const int32 End = FMath::RoundToInt32(To * OpeningBedSynth::SampleRate);

			for (int32 Frame = First; Frame < End; ++Frame)
			{
				Power += FMath::Square(static_cast<double>(Bed[Frame]));
			}

			return 10.0 * FMath::LogX(10.0, FMath::Max(Power / (End - First), 1e-20));
		};

		const double Still = Level(0.0, Marks.Fall);
		const double Risen = Level(Marks.Disc - 4.0 * Marks.Beat, Marks.Disc);
		const double Thin = Level(Marks.Greeting, Marks.Spoken);
		const double Last = Level(Marks.Black - 4.0 * Marks.Beat, Marks.Black);
		AddInfo(FString::Printf(TEXT("Mean levels, dB of full scale: under the heart %.1f, the fall's last bar %.1f, under the voice %.1f, the last bar before the dark %.1f"), Still, Risen, Thin, Last));

		TestEqual(TEXT("How long it lasts, seconds"), static_cast<double>(Bed.Num()) / OpeningBedSynth::SampleRate, Marks.Hit, 1e-4);
		TestEqual(TEXT("Its first sample"), Bed[0], 0.0f);
		TestEqual(TEXT("Its loudest sample"), Loudest(Bed), static_cast<float>(OpeningBedSynth::BedPeak), 1e-4f);
		TestTrue(TEXT("It is barely there under the heart"), Still < -36.0 && Still > -60.0);
		TestTrue(TEXT("It rises with the fall"), Risen > Still + 12.0);
		TestTrue(TEXT("It thins for the voice"), Thin < Risen - 6.0);
		TestTrue(TEXT("It rises again to its loudest"), Last > Risen);

		const int32 Dark = FMath::RoundToInt32(Marks.Black * OpeningBedSynth::SampleRate);
		TestTrue(TEXT("The dark lasts a beat"), Bed.Num() - Dark == FMath::RoundToInt32(Marks.Beat * OpeningBedSynth::SampleRate));
		TestEqual(TEXT("The loudest sample in the dark"), Loudest(MakeArrayView(Bed).RightChop(Dark)), 0.0f);
		TestTrue(TEXT("It is still heard a hundredth of a second before the dark"), FMath::Abs(Bed[Dark - 480]) + FMath::Abs(Bed[Dark - 500]) > 0.0f);
		TestTrue(TEXT("The same moments give the same samples"), OpeningBedSynth::Bed(Marks) == Bed);
	});

	It(TEXT("computes a hit that strikes at once, is the loudest sound of the opening, and has rung out before the show is on its own"), [this]() {
		const OpeningSound::FMarks Marks = OpeningSound::Marks();
		const TArray<float> Hit = OpeningBedSynth::Hit(Marks);
		const int32 Loud = Hit.IndexOfByPredicate([](const float Sample) {
			return FMath::Abs(Sample) > 0.5f * static_cast<float>(OpeningBedSynth::HitPeak);
		});

		TestEqual(TEXT("Its first sample"), Hit[0], 0.0f);
		TestEqual(TEXT("Its last sample"), Hit.Last(), 0.0f, 1e-6f);
		TestEqual(TEXT("Its loudest sample"), Loudest(Hit), static_cast<float>(OpeningBedSynth::HitPeak), 1e-4f);
		TestTrue(TEXT("It is louder than the bed and the heart"), OpeningBedSynth::HitPeak > OpeningBedSynth::BedPeak && OpeningBedSynth::HitPeak > HeartSynth::Peak);
		TestTrue(TEXT("It is at half its loudest within a hundredth of a second"), Loud >= 0 && Loud < OpeningBedSynth::SampleRate / 100);
		TestTrue(TEXT("It is no longer than it rings on in the show"), static_cast<double>(Hit.Num()) / OpeningBedSynth::SampleRate <= Marks.Ring);
		TestTrue(TEXT("The same moments give the same samples"), OpeningBedSynth::Hit(Marks) == Hit);
	});

	It(TEXT("wrote the bed and the hit the stage loads, as long as they were computed"), [this]() {
		const OpeningSound::FMarks Marks = OpeningSound::Marks();

		for (const TPair<const TCHAR*, int32>& Sound : {MakeTuple(StageAssets::OpeningBedSound, OpeningBedSynth::Bed(Marks).Num()), MakeTuple(StageAssets::OpeningHitSound, OpeningBedSynth::Hit(Marks).Num())})
		{
			const USoundWave* const Wave = LoadObject<USoundWave>(nullptr, *StageAssets::ObjectPath(StageAssets::SoundPath(Sound.Key)), nullptr, LOAD_NoWarn | LOAD_Quiet);

			if (TestNotNull(FString::Printf(TEXT("%s, which the Generator wrote"), Sound.Key), Wave))
			{
				TestEqual(FString::Printf(TEXT("%s: its length, seconds"), Sound.Key), Wave->Duration, static_cast<float>(Sound.Value) / OpeningBedSynth::SampleRate, 1e-4f);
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
