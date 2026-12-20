#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

class UTexture2D;

namespace Perihelion
{
	class FGeneratorContext;

	/** What a baked texture holds, which decides how the engine stores and filters it. */
	enum class ETextureContent : uint8
	{
		/** Up to four independent masks in its channels, stored linear. */
		Masks,

		/** A surface's relief, given as heights in millimetres in the red channel and stored as a tangent-space normal map. */
		Relief,
	};

	/** A tiling pattern the Generator bakes into a texture: its size, what it holds and the function that gives its value at each point of one tile. */
	struct FTexturePattern
	{
		/** The texture's name, as `StageAssets::TexturePath` places it. */
		const TCHAR* Name = nullptr;

		/** Its width in texels, a power of two. */
		int32 Width = 256;

		/** Its height in texels, a power of two. */
		int32 Height = 256;

		/** What it holds. */
		ETextureContent Content = ETextureContent::Masks;

		/** The tile's size in millimetres, which turns a relief's heights into slopes; unused by masks. */
		FVector2D TileMillimetres = FVector2D(1000.0, 1000.0);

		/** The value at a point of the tile, from (0, 0) at its top left to (1, 1) at its bottom right, each channel 0 to 1 for masks and the height in millimetres in red for a relief. */
		TFunction<FLinearColor(FVector2D Point)> Value;
	};

	namespace TextureBaker
	{
		/**
		 * Bakes a pattern into a wrapping texture with the engine's mips at `StageAssets::TexturePath(Pattern.Name)`. Each texel averages sixteen points of the pattern, so a sharp edge (a hole,
		 * a joint) is antialiased at the largest size, and the mips average it further down. Fails, saying why, at a size that is not a power of two.
		 */
		TValueOrError<UTexture2D*, FString> Bake(FGeneratorContext& Context, const FTexturePattern& Pattern);
	}
}
