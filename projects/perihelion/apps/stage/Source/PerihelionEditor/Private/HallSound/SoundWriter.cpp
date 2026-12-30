#include "HallSound/SoundWriter.h"

#include "Audio.h"
#include "Memory/SharedBuffer.h"
#include "Sound/SoundWave.h"

#include "Kernel/GeneratorContext.h"

namespace Perihelion
{
	void WriteSound(FGeneratorContext& Context, const FString& Package, const TConstArrayView<float> Samples, const int32 Channels, const int32 SampleRate)
	{
		TArray<int16> Written;
		Written.Reserve(Samples.Num());

		for (const float Sample : Samples)
		{
			Written.Add(static_cast<int16>(FMath::RoundToInt32(FMath::Clamp(Sample, -1.0f, 1.0f) * MAX_int16)));
		}

		TArray<uint8> File;
		SerializeWaveFile(File, reinterpret_cast<const uint8*>(Written.GetData()), static_cast<int32>(Written.NumBytes()), Channels, SampleRate);

		const int32 Frames = Samples.Num() / Channels;
		USoundWave& Wave = Context.NewAsset<USoundWave>(Package);
		Wave.RawData.UpdatePayload(FSharedBuffer::Clone(File.GetData(), File.Num()), &Wave);
		Wave.SetImportedSampleRate(SampleRate);
		Wave.SetSampleRate(SampleRate);
		Wave.NumChannels = Channels;
		Wave.TotalSamples = static_cast<float>(Frames);
		Wave.Duration = static_cast<float>(static_cast<double>(Frames) / SampleRate);
		Wave.LoadingBehavior = ESoundWaveLoadingBehavior::ForceInline;
		Wave.SetSoundAssetCompressionType(ESoundAssetCompressionType::PCM);
	}
}
