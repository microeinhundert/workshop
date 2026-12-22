#include "Light/ImageTiles.h"

#include "Algo/Count.h"
#include "Misc/Crc.h"

#include "ShowFrame.h"

namespace Perihelion
{
	namespace
	{
		/** How well a tile suits a head's image, the best first: what it costs to show the image from it. */
		enum class ESuits : uint8
		{
			/** Other heads show the image, blurred alike: nothing is set. */
			AsItIs,
			/** It holds the image and no head shows it: its blur is set. The head's own first, so a focus pull stays where it is. */
			OwnReblurred,
			Reblurred,
			/** No head shows it: the image is drawn into it. The head's own first, then one that keeps no image another head may come back to. */
			OwnRedrawn,
			Empty,
			Redrawn,
			/** Other heads show the image, blurred otherwise. */
			AsOthersHaveIt,
			/** Other heads show another image in it. */
			Not
		};
	}

	FImageTiles::FImageTiles()
	{
		Tiles.SetNum(FixtureOptics::ImageCount);
		HeadTiles.Init(INDEX_NONE, FixtureCount);
		bRedrawn.Init(false, FixtureOptics::ImageCount);
		bReblurred.Init(false, FixtureOptics::ImageCount);
	}

	int32 FImageTiles::Take(const int32 Head, const FixtureOptics::FImageVectors& Vectors, const FixtureOptics::FPoolBlur& Blur)
	{
		const uint32 Key = FCrc::MemCrc32(Vectors.GetData(), sizeof(Vectors));
		const int32 Own = HeadTiles[Head];
		const auto Holds = [&Vectors, Key](const FTile& Tile) {
			return Tile.bIsHeld && Tile.Key == Key && FMemory::Memcmp(Tile.Vectors.GetData(), Vectors.GetData(), sizeof(Vectors)) == 0;
		};

		Release(Head);

		// The head's own tile stays its own while others show it alike; alone in it, the head sets its blur to the last bit, so its focus pull runs without steps.
		if (Own != INDEX_NONE && Tiles[Own].Users > 0 && Tiles[Own].Blur.IsLike(Blur) && Holds(Tiles[Own]))
		{
			++Tiles[Own].Users;
			HeadTiles[Head] = Own;
			return Own;
		}

		const auto Suits = [this, Own, &Blur, &Holds](const int32 Index) {
			const FTile& Tile = Tiles[Index];
			const bool bIsOwn = Index == Own;

			if (Holds(Tile))
			{
				return Tile.Users == 0 ? (bIsOwn ? ESuits::OwnReblurred : ESuits::Reblurred) : (Tile.Blur.IsLike(Blur) ? ESuits::AsItIs : ESuits::AsOthersHaveIt);
			}

			return Tile.Users > 0 ? ESuits::Not : (bIsOwn ? ESuits::OwnRedrawn : (Tile.bIsHeld ? ESuits::Redrawn : ESuits::Empty));
		};

		int32 Best = INDEX_NONE;
		ESuits How = ESuits::Not;

		for (int32 Index = 0; Index < Tiles.Num() && How != ESuits::AsItIs; ++Index)
		{
			if (const ESuits Suit = Suits(Index); Suit < How)
			{
				Best = Index;
				How = Suit;
			}
		}

		if (Best == INDEX_NONE)
		{
			return INDEX_NONE;
		}

		FTile& Taken = Tiles[Best];

		if (How == ESuits::OwnRedrawn || How == ESuits::Empty || How == ESuits::Redrawn)
		{
			Taken.Vectors = Vectors;
			Taken.Key = Key;
			Taken.bIsHeld = true;
			bRedrawn[Best] = true;
		}

		if (Taken.Users == 0 && Taken.Blur != Blur)
		{
			Taken.Blur = Blur;
			bReblurred[Best] = true;
		}

		++Taken.Users;
		HeadTiles[Head] = Best;
		return Best;
	}

	void FImageTiles::Release(const int32 Head)
	{
		if (HeadTiles[Head] != INDEX_NONE)
		{
			--Tiles[HeadTiles[Head]].Users;
			HeadTiles[Head] = INDEX_NONE;
		}
	}

	int32 FImageTiles::InUse() const
	{
		return static_cast<int32>(Algo::CountIf(Tiles, [](const FTile& Tile) {
			return Tile.Users > 0;
		}));
	}

	const FixtureOptics::FImageVectors& FImageTiles::VectorsOf(const int32 Tile) const
	{
		return Tiles[Tile].Vectors;
	}

	const FixtureOptics::FPoolBlur& FImageTiles::BlurOf(const int32 Tile) const
	{
		return Tiles[Tile].Blur;
	}

	const TBitArray<>& FImageTiles::Redrawn() const
	{
		return bRedrawn;
	}

	const TBitArray<>& FImageTiles::Reblurred() const
	{
		return bReblurred;
	}

	void FImageTiles::Settle()
	{
		bRedrawn.SetRange(0, bRedrawn.Num(), false);
		bReblurred.SetRange(0, bReblurred.Num(), false);
	}
}
