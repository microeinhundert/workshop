#include "Engine/TextureLightProfile.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "StageAssets.h"
#include "StrobeField.h"

namespace Perihelion::StrobeFanAssets
{
	namespace
	{
		/**
		 * How many texels a profile has from straight ahead of the light to straight behind it, under a degree each.
		 */
		constexpr int32 TexelsOff = 256;

		/**
		 * How many it has round the light.
		 */
		constexpr int32 TexelsRound = 64;

		/**
		 * Writes a fan as the profile of a light whose intensity is the fan's on its axis.
		 */
		void Write(FGeneratorContext& Context, const TCHAR* const Name, const StrobeField::FFan& Fan)
		{
			TArray<FFloat16Color> Texels;
			Texels.Reserve(TexelsOff * TexelsRound);

			for (int32 Row = 0; Row < TexelsRound; ++Row)
			{
				for (int32 Column = 0; Column < TexelsOff; ++Column)
				{
					// The first and the last texel's middles are the ends of a clamped texture, which holds them.
					const FVector2D Point(static_cast<double>(Column) / (TexelsOff - 1), static_cast<double>(Row) / (TexelsRound - 1));
					const float Share = static_cast<float>(StrobeField::FanInProfile(Fan, Point));
					Texels.Emplace(FLinearColor(Share, Share, Share, 1.0f));
				}
			}

			UTextureLightProfile& Profile = Context.NewAsset<UTextureLightProfile>(StageAssets::TexturePath(Name));
			Profile.Source.Init(TexelsOff, TexelsRound, 1, 1, TSF_RGBA16F, reinterpret_cast<const uint8*>(Texels.GetData()));
			Profile.SRGB = false;
			Profile.CompressionSettings = TC_HDR;
			Profile.MipGenSettings = TMGS_NoMipmaps;
			Profile.LODGroup = TEXTUREGROUP_IESLightProfile;
			Profile.AddressX = TA_Clamp;
			Profile.AddressY = TA_Clamp;
			Profile.NeverStream = true;
			Profile.Brightness = 1.0f;
			Profile.TextureMultiplier = 1.0f;
			Profile.PostEditChange();
		}
	}
}

/**
 * How the strobes under the roof spread their light, as the profiles the engine's lights read.
 */
PERIHELION_GENERATOR_STEP(StrobeFans, Perihelion::StepOrder::Textures)
{
	using namespace Perihelion;

	StrobeFanAssets::Write(Context, StageAssets::StrobeBarProfile, StrobeField::BarFan);
	StrobeFanAssets::Write(Context, StageAssets::StrobePlateProfile, StrobeField::PlateFan);

	return MakeValue();
}
