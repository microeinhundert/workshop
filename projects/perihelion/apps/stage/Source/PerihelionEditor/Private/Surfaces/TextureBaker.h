#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

class UTexture2D;

namespace Perihelion
{
	class FGeneratorContext;

	/**
	 * What a baked texture holds, which decides how the engine stores and filters it.
	 */
	enum class ETextureContent : uint8
	{
		/**
		 * One mask in red, stored as a single linear channel without block compression (G8), whose edges and gradients
		 * a block format would step.
		 */
		Mask,

		/**
		 * Up to four masks that share their edges (a panel's joints, bolts and wear), stored linear as BC7, which keeps
		 * each channel's own endpoints.
		 */
		Masks,

		/**
		 * Four independent fields that are raised to high powers where they are read (the screens' turbulence), stored
		 * as uncompressed linear BGRA8 so no block shares their levels.
		 */
		Fields,

		/**
		 * A surface's relief, given as heights in millimetres in red and stored as a tangent-space normal map (BC5).
		 */
		Relief,
	};

	/**
	 * A tiling pattern the Generator bakes into a texture: its size, what it holds and the function that gives its
	 * value at each point of one tile.
	 */
	struct FTexturePattern
	{
		/**
		 * The texture's name, as `StageAssets::TexturePath` places it.
		 */
		const TCHAR* Name = nullptr;

		/**
		 * Its width in texels, a power of two.
		 */
		int32 Width = 256;

		/**
		 * Its height in texels, a power of two.
		 */
		int32 Height = 256;

		/**
		 * What it holds.
		 */
		ETextureContent Content = ETextureContent::Masks;

		/**
		 * The points per side of the grid each texel averages: 4 for a pattern with sharp edges (a hole, a joint), 1
		 * for one already smooth at the texel's size (band-limited noise).
		 */
		int32 Supersampling = 4;

		/**
		 * The tile's size in millimetres, which turns a relief's heights into slopes; unused by masks.
		 */
		FVector2D TileMillimetres = FVector2D(1000.0, 1000.0);

		/**
		 * Whether every mip is in memory from the load on, never streamed. The engine's streamer brings a texture's
		 * fine mips in for the meshes in view that show it; one that only a canvas draw or a light function reads it
		 * does not know of, and leaves at the coarse mips it loaded with for seconds.
		 */
		bool bIsKeptWhole = false;

		/**
		 * The value at a point of the tile, from (0, 0) at its top left to (1, 1) at its bottom right, each channel 0
		 * to 1 for masks and the height in millimetres in red for a relief. It is called from many threads at once.
		 */
		TFunction<FLinearColor(FVector2D Point)> Value;
	};

	namespace TextureBaker
	{
		/**
		 * Bakes a pattern into a wrapping texture with the engine's mips at `StageAssets::TexturePath(Pattern.Name)`,
		 * the rows in parallel. Each texel averages its grid of the pattern's points, and the mips average it further
		 * down. Fails, saying why, at a size that is not a power of two.
		 */
		TValueOrError<UTexture2D*, FString> Bake(FGeneratorContext& Context, const FTexturePattern& Pattern);
	}
}
