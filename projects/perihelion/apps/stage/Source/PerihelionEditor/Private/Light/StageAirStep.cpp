#include "Engine/VolumeTexture.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Light/AirVolume.h"
#include "StageAssets.h"
#include "StageHaze.h"

namespace Perihelion::StageAirAssets
{
	namespace
	{
		/**
		 * A share of a channel's largest value in eight bits.
		 */
		uint8 Quantise(const float Share)
		{
			return static_cast<uint8>(FMath::RoundToInt32(FMath::Clamp(Share, 0.0f, 1.0f) * 255.0f));
		}

		/**
		 * The block's voxels in the engine's BGRA order: the density in red, and the swirl in green, blue and alpha.
		 */
		TArray<uint8> TexelsOf(const TConstArrayView<AirVolume::FAir> Air)
		{
			TArray<uint8> Texels;
			Texels.Reserve(Air.Num() * 4);

			for (const AirVolume::FAir& Voxel : Air)
			{
				const FVector3f Swirl = Voxel.Swirl * 0.5f + FVector3f(0.5f);
				Texels.Append({Quantise(Swirl.Y), Quantise(Swirl.X), Quantise(Voxel.Density * StageAirLayout::AirMean), Quantise(Swirl.Z)});
			}

			return Texels;
		}

		/**
		 * Writes the block of the hall's air, as `StageHaze::AirTexture` describes it: uncompressed, so no block of
		 * texels shares its levels, and kept whole in memory, since only beams and fog read it, which the engine's
		 * streamer does not count as meshes in view.
		 */
		TValueOrError<void, FString> Write(FGeneratorContext& Context)
		{
			constexpr int32 Size = StageAirLayout::AirVoxels;
			const TArray<uint8> Texels = TexelsOf(AirVolume::Build(Size));

			UVolumeTexture& Texture = Context.NewAsset<UVolumeTexture>(StageAssets::TexturePath(StageHaze::AirTexture));
			Texture.Source.Init(Size, Size, Size, 1, TSF_BGRA8, Texels.GetData());
			Texture.SRGB = false;
			Texture.CompressionSettings = TC_VectorDisplacementmap;
			Texture.LODGroup = TEXTUREGROUP_World;
			Texture.MipGenSettings = TMGS_SimpleAverage;
			Texture.AddressMode = TA_Wrap;
			Texture.NeverStream = true;
			Texture.PostEditChange();

			return MakeValue();
		}
	}
}

/**
 * The mist in the hall's air: the block of folded fog every light in it reads.
 */
PERIHELION_GENERATOR_STEP(StageAir, Perihelion::StepOrder::Textures)
{
	return Perihelion::StageAirAssets::Write(Context);
}
