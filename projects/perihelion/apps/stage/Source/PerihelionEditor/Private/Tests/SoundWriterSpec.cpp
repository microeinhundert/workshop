#include "Misc/AutomationTest.h"

#include "Sound/SoundWave.h"

#include "HallSound/HeartSynth.h"
#include "HallSound/SoundWriter.h"
#include "Kernel/GeneratorContext.h"
#include "StageAssets.h"
#include "Tests/TwoRuns.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The sounds the Generator computes and writes.
 */
BEGIN_DEFINE_SPEC(FSoundWriterSpec, "Perihelion.SoundWriter", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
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
