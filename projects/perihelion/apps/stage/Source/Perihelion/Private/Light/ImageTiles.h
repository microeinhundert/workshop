#pragma once

#include "CoreMinimal.h"

#include "FixtureOptics.h"

namespace Perihelion
{
	/**
	 * Which tile of the images' atlas each head shows (`FixtureOptics`). A tile holds one image and the blur its light
	 * function lands it with, so heads with one image share a tile where their blurs look alike (`FPoolBlur::IsLike`),
	 * blurred as the first of them.
	 *
	 * The heads ask, and `Share` then gives the tiles out over all of them at once: a tile for each image first and for
	 * its other blurs from what is left, where a blur without a tile of its own shows as the nearest that has one. So a
	 * head goes without only where the rig asks for more different images than there are tiles, never for a blur's sake
	 * nor for its place in the order. A tile is drawn again only where it takes another image: a focus pull or a frost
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
		 * Asks for a head's image and blur, from the next `Share` until it asks for another or lets go.
		 */
		void Ask(int32 Head, const FixtureOptics::FImageVectors& Vectors, const FixtureOptics::FPoolBlur& Blur);

		/**
		 * Takes back what a head asked for: the next `Share` leaves it without a tile.
		 */
		void Release(int32 Head);

		/**
		 * Gives the heads that ask their tiles, each the one it has wherever that still shows its image.
		 */
		void Share();

		/**
		 * The tile a head shows since the last `Share`; `INDEX_NONE` for one that did not ask or went without.
		 */
		int32 TileOf(int32 Head) const;

		/**
		 * How many heads asked for an image and went without at the last `Share`.
		 */
		int32 Without() const;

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
		 * An image: a head's, or the one drawn in a tile.
		 */
		struct FImage
		{
			/**
			 * Whether the two are the same image.
			 */
			bool IsSame(const FImage& Other) const;

			/**
			 * The image material's parameters.
			 */
			FixtureOptics::FImageVectors Vectors = FixtureOptics::FImageVectors(InPlace, FLinearColor::Transparent);

			/**
			 * Their checksum, which tells most other images apart without comparing them.
			 */
			uint32 Key = 0;
		};

		/**
		 * What a head asks for, and what it got.
		 */
		struct FHead
		{
			/**
			 * Its image.
			 */
			FImage Image;

			/**
			 * How its pool blurs the image.
			 */
			FixtureOptics::FPoolBlur Blur;

			/**
			 * Whether it asks for them.
			 */
			bool bIsAsking = false;

			/**
			 * The tile it shows, `INDEX_NONE` for none.
			 */
			int32 Tile = INDEX_NONE;

			/**
			 * The tile it showed before the last `Share`.
			 */
			int32 LastTile = INDEX_NONE;
		};

		/**
		 * One tile of the atlas.
		 */
		struct FTile
		{
			/**
			 * Whether the image drawn in it is the one a head asks for.
			 */
			bool Holds(const FHead& Head) const;

			/**
			 * The image drawn in it; none before the first.
			 */
			TOptional<FImage> Image;

			/**
			 * The blur its light function is set to.
			 */
			FixtureOptics::FPoolBlur Blur;

			/**
			 * Whether a head shows it.
			 */
			bool bIsShown = false;
		};

		/**
		 * The shown tile that holds a head's image with a blur like its own, the head's last before any other, or else
		 * with the nearest; none where no head shows the image.
		 */
		int32 NearestTo(const FHead& Head) const;

		/**
		 * The tile a head's image costs least in among those no head shows: one that holds the image, the head's last,
		 * one never drawn in, or any; none where all are shown.
		 */
		int32 FreeFor(const FHead& Head) const;

		/**
		 * Has a head be the first to show a tile, which takes its image and its blur to the last bit, so the focus pull
		 * of a head by itself runs without steps.
		 */
		void Lead(FHead& Head, int32 Index);

		/**
		 * The atlas's tiles, row by row from its first corner.
		 */
		TArray<FTile> Tiles;

		/**
		 * What each head asks for and shows.
		 */
		TArray<FHead> Heads;

		/**
		 * Whether a head asked for something else since the last `Share`.
		 */
		bool bIsStale = false;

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
