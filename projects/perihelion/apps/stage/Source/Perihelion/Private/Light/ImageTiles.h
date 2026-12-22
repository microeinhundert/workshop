#pragma once

#include "CoreMinimal.h"

#include "FixtureOptics.h"

namespace Perihelion
{
	/**
	 * Which tile of the images' atlas each head shows (`FixtureOptics`). A tile holds one image and the blur its light
	 * function lands it with, so heads with one image share a tile where their blurs look alike (`FPoolBlur::IsLike`),
	 * blurred as the first of them. A tile is drawn again only where it takes another image: a focus pull or a frost
	 * sets the blur alone. An image stays in its tile after the last head lets it go, until the tile is needed. It
	 * allocates once, when it is made.
	 */
	class FImageTiles
	{
	public:
		/**
		 * The tiles of an atlas nothing is drawn in, no head showing one.
		 */
		FImageTiles();

		/**
		 * Gives a head the tile its image and blur take, and says which: the one it has where that still shows them.
		 * Where every tile is in use, a head whose image is among them shows it as blurred as the heads that have it,
		 * and any other gets none (`INDEX_NONE`).
		 */
		int32 Take(int32 Head, const FixtureOptics::FImageVectors& Vectors, const FixtureOptics::FPoolBlur& Blur);

		/**
		 * Takes a head's tile from it, if it has one.
		 */
		void Release(int32 Head);

		/**
		 * How many tiles a head shows: as many light functions as the lights project.
		 */
		int32 InUse() const;

		/**
		 * A tile's image, as the image material's parameters.
		 */
		const FixtureOptics::FImageVectors& VectorsOf(int32 Tile) const;

		/**
		 * How the light function blurs a tile where it lands.
		 */
		const FixtureOptics::FPoolBlur& BlurOf(int32 Tile) const;

		/**
		 * The tiles that took another image since the last `Settle`, a bit each: what the atlas is short of.
		 */
		const TBitArray<>& Redrawn() const;

		/**
		 * The tiles that took another blur since the last `Settle`, a bit each: what the light functions are short of.
		 */
		const TBitArray<>& Reblurred() const;

		/**
		 * Says that the atlas and the light functions hold what the tiles do.
		 */
		void Settle();

	private:
		/**
		 * How well a tile suits a head's image, the best first: what it costs to show the image from it.
		 */
		enum class ESuits : uint8
		{
			/**
			 * Other heads show the image, blurred alike: nothing is set.
			 */
			AsItIs,
			/**
			 * The head's own holds the image and no other shows it: its blur is set, so a focus pull stays where it is.
			 */
			OwnReblurred,
			/**
			 * Another holds the image and no head shows it: its blur is set.
			 */
			Reblurred,
			/**
			 * The head's own, which no other shows: the image is drawn into it.
			 */
			OwnRedrawn,
			/**
			 * No head shows it and it keeps no image another head may come back to: the image is drawn into it.
			 */
			Empty,
			/**
			 * No head shows it, but it keeps an image: the image asked for is drawn over that one.
			 */
			Redrawn,
			/**
			 * Other heads show the image, blurred otherwise.
			 */
			AsOthersHaveIt,
			/**
			 * Other heads show another image in it.
			 */
			Not
		};

		/**
		 * What a head asks a tile for, for as long as the call that asks lasts.
		 */
		struct FImage
		{
			/**
			 * Its image, as the image material's parameters.
			 */
			const FixtureOptics::FImageVectors& Vectors;

			/**
			 * The image's checksum, which tells most other images apart without comparing them.
			 */
			uint32 Key = 0;

			/**
			 * How its pool blurs the image.
			 */
			const FixtureOptics::FPoolBlur& Blur;
		};

		/**
		 * One tile of the atlas.
		 */
		struct FTile
		{
			/**
			 * Whether the image drawn in it is the one asked for.
			 */
			bool Holds(const FImage& Image) const;

			/**
			 * How well it suits the image, for the head that had it last or another.
			 */
			ESuits Suits(const FImage& Image, bool bIsOwn) const;

			/**
			 * The image drawn in it, as the image material's parameters.
			 */
			FixtureOptics::FImageVectors Vectors = FixtureOptics::FImageVectors(InPlace, FLinearColor::Transparent);

			/**
			 * That image's checksum.
			 */
			uint32 Key = 0;

			/**
			 * The blur its light function is set to.
			 */
			FixtureOptics::FPoolBlur Blur;

			/**
			 * How many heads show it.
			 */
			int32 Users = 0;

			/**
			 * Whether an image was ever drawn in it.
			 */
			bool bIsHeld = false;
		};

		/**
		 * The tile that suits an image best for a head whose tile was `Own` (`INDEX_NONE` for none); none where every
		 * tile shows another.
		 */
		int32 BestFor(const FImage& Image, int32 Own) const;

		/**
		 * The atlas's tiles, row by row from its first corner.
		 */
		TArray<FTile> Tiles;

		/**
		 * Each head's tile, `INDEX_NONE` for none.
		 */
		TArray<int32> HeadTiles;

		/**
		 * Which tiles took another image since the last `Settle`.
		 */
		TBitArray<> bRedrawn;

		/**
		 * Which tiles took another blur since the last `Settle`.
		 */
		TBitArray<> bReblurred;
	};
}
