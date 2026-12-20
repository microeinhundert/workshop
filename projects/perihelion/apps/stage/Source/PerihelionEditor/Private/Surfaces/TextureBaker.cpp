#include "Surfaces/TextureBaker.h"

#include "Engine/Texture2D.h"

#include "Kernel/GeneratorContext.h"
#include "StageAssets.h"

namespace Perihelion
{
	namespace
	{
		/** The points per side of the grid each texel averages. */
		constexpr int32 Supersampling = 4;

		/** The pattern's value averaged over one texel. */
		FLinearColor TexelValue(const FTexturePattern& Pattern, const int32 X, const int32 Y)
		{
			FLinearColor Sum = FLinearColor::Transparent;

			for (int32 SubY = 0; SubY < Supersampling; ++SubY)
			{
				for (int32 SubX = 0; SubX < Supersampling; ++SubX)
				{
					const FVector2D Point((X + (SubX + 0.5) / Supersampling) / Pattern.Width, (Y + (SubY + 0.5) / Supersampling) / Pattern.Height);
					Sum += Pattern.Value(Point);
				}
			}

			return Sum / static_cast<float>(Supersampling * Supersampling);
		}

		/** A channel's value in eight bits. */
		uint8 Quantise(const float Value)
		{
			return static_cast<uint8>(FMath::RoundToInt(FMath::Clamp(Value, 0.0f, 1.0f) * 255.0f));
		}

		/** The texels of a pattern of masks, in the engine's BGRA order. */
		TArray<uint8> MaskTexels(const FTexturePattern& Pattern)
		{
			TArray<uint8> Texels;
			Texels.Reserve(Pattern.Width * Pattern.Height * 4);

			for (int32 Y = 0; Y < Pattern.Height; ++Y)
			{
				for (int32 X = 0; X < Pattern.Width; ++X)
				{
					const FLinearColor Value = TexelValue(Pattern, X, Y);
					Texels.Append({Quantise(Value.B), Quantise(Value.G), Quantise(Value.R), Quantise(Value.A)});
				}
			}

			return Texels;
		}

		/**
		 * The texels of a relief as a tangent-space normal map in the engine's convention: x along the texture's width, y down its height, each from the slope between a texel's neighbours, which
		 * wrap as the texture does.
		 */
		TArray<uint8> ReliefTexels(const FTexturePattern& Pattern)
		{
			TArray<float> Heights;
			Heights.Reserve(Pattern.Width * Pattern.Height);

			for (int32 Y = 0; Y < Pattern.Height; ++Y)
			{
				for (int32 X = 0; X < Pattern.Width; ++X)
				{
					Heights.Add(TexelValue(Pattern, X, Y).R);
				}
			}

			const auto Height = [&Pattern, &Heights](const int32 X, const int32 Y) {
				return Heights[(Y + Pattern.Height) % Pattern.Height * Pattern.Width + (X + Pattern.Width) % Pattern.Width];
			};

			const double TexelWidth = Pattern.TileMillimetres.X / Pattern.Width;
			const double TexelHeight = Pattern.TileMillimetres.Y / Pattern.Height;

			TArray<uint8> Texels;
			Texels.Reserve(Pattern.Width * Pattern.Height * 4);

			for (int32 Y = 0; Y < Pattern.Height; ++Y)
			{
				for (int32 X = 0; X < Pattern.Width; ++X)
				{
					const double SlopeAcross = (Height(X + 1, Y) - Height(X - 1, Y)) / (2.0 * TexelWidth);
					const double SlopeDown = (Height(X, Y + 1) - Height(X, Y - 1)) / (2.0 * TexelHeight);
					const FVector Normal = FVector(-SlopeAcross, -SlopeDown, 1.0).GetSafeNormal();
					const FVector Encoded = Normal * 0.5 + FVector(0.5);

					Texels.Append({Quantise(Encoded.Z), Quantise(Encoded.Y), Quantise(Encoded.X), 255});
				}
			}

			return Texels;
		}
	}

	namespace TextureBaker
	{
		TValueOrError<UTexture2D*, FString> Bake(FGeneratorContext& Context, const FTexturePattern& Pattern)
		{
			if (!FMath::IsPowerOfTwo(Pattern.Width) || !FMath::IsPowerOfTwo(Pattern.Height))
			{
				return MakeError(FString::Printf(TEXT("The texture %s is %d by %d texels; the engine makes mips only of powers of two."), Pattern.Name, Pattern.Width, Pattern.Height));
			}

			const FString PackageName = StageAssets::TexturePath(Pattern.Name);
			UTexture2D& Texture = Context.NewAsset<UTexture2D>(PackageName);
			const bool bIsRelief = Pattern.Content == ETextureContent::Relief;
			const TArray<uint8> Texels = bIsRelief ? ReliefTexels(Pattern) : MaskTexels(Pattern);

			Texture.Source.Init(Pattern.Width, Pattern.Height, 1, 1, TSF_BGRA8, Texels.GetData());
			Texture.SRGB = false;
			Texture.CompressionSettings = bIsRelief ? TC_Normalmap : TC_Masks;
			Texture.LODGroup = bIsRelief ? TEXTUREGROUP_WorldNormalMap : TEXTUREGROUP_World;
			Texture.MipGenSettings = TMGS_FromTextureGroup;
			Texture.AddressX = TA_Wrap;
			Texture.AddressY = TA_Wrap;
			Texture.PostEditChange();

			// Editing drew the texture's lighting key at random; the key follows its path so two runs write the same bytes.
			Texture.SetLightingGuid(FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/LightingGuid"), *PackageName)));

			return MakeValue(&Texture);
		}
	}
}
