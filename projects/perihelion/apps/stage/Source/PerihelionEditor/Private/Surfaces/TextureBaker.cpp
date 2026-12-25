#include "Surfaces/TextureBaker.h"

#include "Async/ParallelFor.h"
#include "Engine/Texture2D.h"

#include "Kernel/GeneratorContext.h"
#include "StageAssets.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The pattern's value averaged over one texel.
		 */
		FLinearColor TexelValue(const FTexturePattern& Pattern, const int32 X, const int32 Y)
		{
			const int32 Grid = Pattern.Supersampling;
			FLinearColor Sum = FLinearColor::Transparent;

			for (int32 SubY = 0; SubY < Grid; ++SubY)
			{
				for (int32 SubX = 0; SubX < Grid; ++SubX)
				{
					const FVector2D Point((X + (SubX + 0.5) / Grid) / Pattern.Width, (Y + (SubY + 0.5) / Grid) / Pattern.Height);
					Sum += Pattern.Value(Point);
				}
			}

			return Sum / static_cast<float>(Grid * Grid);
		}

		/**
		 * Every texel's value, row by row, the rows computed in parallel: each writes only its own texels, so the
		 * result does not depend on the order they run in.
		 */
		TArray<FLinearColor> TexelValues(const FTexturePattern& Pattern)
		{
			TArray<FLinearColor> Values;
			Values.SetNumUninitialized(Pattern.Width * Pattern.Height);

			ParallelFor(Pattern.Height, [&Pattern, &Values](const int32 Y) {
				for (int32 X = 0; X < Pattern.Width; ++X)
				{
					Values[Y * Pattern.Width + X] = TexelValue(Pattern, X, Y);
				}
			});

			return Values;
		}

		/**
		 * A channel's value in eight bits.
		 */
		uint8 Quantise(const float Value)
		{
			return static_cast<uint8>(FMath::RoundToInt(FMath::Clamp(Value, 0.0f, 1.0f) * 255.0f));
		}

		/**
		 * The texels of one mask, its red channel, one byte each.
		 */
		TArray<uint8> MaskTexels(const TConstArrayView<FLinearColor> Values)
		{
			TArray<uint8> Texels;
			Texels.Reserve(Values.Num());

			for (const FLinearColor& Value : Values)
			{
				Texels.Add(Quantise(Value.R));
			}

			return Texels;
		}

		/**
		 * The texels of four channels, in the engine's BGRA order.
		 */
		TArray<uint8> ColourTexels(const TConstArrayView<FLinearColor> Values)
		{
			TArray<uint8> Texels;
			Texels.Reserve(Values.Num() * 4);

			for (const FLinearColor& Value : Values)
			{
				Texels.Append({Quantise(Value.B), Quantise(Value.G), Quantise(Value.R), Quantise(Value.A)});
			}

			return Texels;
		}

		/**
		 * The texels of a relief as a tangent-space normal map in the engine's convention: x along the texture's width,
		 * y down its height, each from the slope between a texel's neighbours, which wrap as the texture does.
		 */
		TArray<uint8> ReliefTexels(const FTexturePattern& Pattern, const TConstArrayView<FLinearColor> Heights)
		{
			/**
			 * The relief's height at a texel, millimetres, wrapped over the texture's edges.
			 */
			const auto Height = [&Pattern, Heights](const int32 X, const int32 Y) {
				return Heights[(Y + Pattern.Height) % Pattern.Height * Pattern.Width + (X + Pattern.Width) % Pattern.Width].R;
			};

			const double TexelWidth = Pattern.TileMillimetres.X / Pattern.Width;
			const double TexelHeight = Pattern.TileMillimetres.Y / Pattern.Height;

			TArray<uint8> Texels;
			Texels.Reserve(Heights.Num() * 4);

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

		/**
		 * A pattern's texels from its values, as its content is stored.
		 */
		TArray<uint8> TexelsOf(const FTexturePattern& Pattern, const TConstArrayView<FLinearColor> Values)
		{
			switch (Pattern.Content)
			{
				case ETextureContent::Relief:
					return ReliefTexels(Pattern, Values);
				case ETextureContent::Mask:
					return MaskTexels(Values);
				case ETextureContent::Masks:
				case ETextureContent::Fields:
					return ColourTexels(Values);
			}

			checkNoEntry();
			return {};
		}

		/**
		 * How the engine stores a content.
		 */
		struct FStorage
		{
			/**
			 * The format of the texels the asset keeps as its source.
			 */
			ETextureSourceFormat SourceFormat;

			/**
			 * How the texels are compressed for the GPU.
			 */
			TextureCompressionSettings Compression;

			/**
			 * The group whose filtering and mips the texture takes.
			 */
			TextureGroup Group;
		};

		/**
		 * Stores one channel uncompressed, masks in BC7, fields that would band under it uncompressed, and a relief as
		 * a normal map.
		 */
		FStorage StorageOf(const ETextureContent Content)
		{
			switch (Content)
			{
				case ETextureContent::Mask:
					return {TSF_G8, TC_Grayscale, TEXTUREGROUP_World};
				case ETextureContent::Masks:
					return {TSF_BGRA8, TC_BC7, TEXTUREGROUP_World};
				case ETextureContent::Fields:
					return {TSF_BGRA8, TC_VectorDisplacementmap, TEXTUREGROUP_World};
				case ETextureContent::Relief:
					return {TSF_BGRA8, TC_Normalmap, TEXTUREGROUP_WorldNormalMap};
			}

			checkNoEntry();
			return {};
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

			const FStorage Storage = StorageOf(Pattern.Content);
			const TArray<FLinearColor> Values = TexelValues(Pattern);
			const TArray<uint8> Texels = TexelsOf(Pattern, Values);

			UTexture2D& Texture = Context.NewAsset<UTexture2D>(StageAssets::TexturePath(Pattern.Name));
			Texture.Source.Init(Pattern.Width, Pattern.Height, 1, 1, Storage.SourceFormat, Texels.GetData());
			Texture.SRGB = false;
			Texture.CompressionSettings = Storage.Compression;
			Texture.LODGroup = Storage.Group;
			Texture.MipGenSettings = TMGS_FromTextureGroup;
			Texture.AddressX = TA_Wrap;
			Texture.AddressY = TA_Wrap;
			Texture.NeverStream = Pattern.bIsKeptWhole;
			Texture.PostEditChange();

			return MakeValue(&Texture);
		}
	}
}
