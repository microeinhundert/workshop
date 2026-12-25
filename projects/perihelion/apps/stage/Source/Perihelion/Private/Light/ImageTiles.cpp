#include "Light/ImageTiles.h"

#include "Algo/Count.h"
#include "Misc/Crc.h"

#include "ShowFrame.h"

namespace Perihelion
{
	FImageTiles::FImageTiles()
	{
		Tiles.SetNum(FixtureOptics::ImageCount);
		HeadTiles.Init(INDEX_NONE, FixtureCount);
		bRedrawn.Init(false, FixtureOptics::ImageCount);
		bReblurred.Init(false, FixtureOptics::ImageCount);
	}

	bool FImageTiles::FTile::Holds(const FImage& Image) const
	{
		return bIsHeld && Key == Image.Key && FMemory::Memcmp(Vectors.GetData(), Image.Vectors.GetData(), sizeof(Vectors)) == 0;
	}

	FImageTiles::ESuits FImageTiles::FTile::Suits(const FImage& Image, const bool bIsOwn) const
	{
		const bool bIsShown = Users > 0;

		if (Holds(Image))
		{
			if (bIsShown)
			{
				return Blur.IsLike(Image.Blur) ? ESuits::AsItIs : ESuits::AsOthersHaveIt;
			}

			return bIsOwn ? ESuits::OwnReblurred : ESuits::Reblurred;
		}

		if (bIsShown)
		{
			return ESuits::Not;
		}

		if (bIsOwn)
		{
			return ESuits::OwnRedrawn;
		}

		return bIsHeld ? ESuits::Redrawn : ESuits::Empty;
	}

	int32 FImageTiles::BestFor(const FImage& Image, const int32 Own) const
	{
		// The head's own tile stays its own while others show it alike.
		if (Own != INDEX_NONE && Tiles[Own].Suits(Image, true) == ESuits::AsItIs)
		{
			return Own;
		}

		int32 Best = INDEX_NONE;
		ESuits How = ESuits::Not;

		for (int32 Index = 0; Index < Tiles.Num() && How != ESuits::AsItIs; ++Index)
		{
			if (const ESuits Suit = Tiles[Index].Suits(Image, Index == Own); Suit < How)
			{
				Best = Index;
				How = Suit;
			}
		}

		return Best;
	}

	int32 FImageTiles::Take(const int32 Head, const FixtureOptics::FImageVectors& Vectors, const FixtureOptics::FPoolBlur& Blur)
	{
		const FImage Image{.Vectors = Vectors, .Key = FCrc::MemCrc32(Vectors.GetData(), sizeof(Vectors)), .Blur = Blur};
		const int32 Own = HeadTiles[Head];
		Release(Head);
		const int32 Best = BestFor(Image, Own);

		if (Best == INDEX_NONE)
		{
			return INDEX_NONE;
		}

		FTile& Taken = Tiles[Best];

		if (!Taken.Holds(Image))
		{
			Taken.Vectors = Vectors;
			Taken.Key = Image.Key;
			Taken.bIsHeld = true;
			bRedrawn[Best] = true;
		}

		// Alone in its tile, a head sets the blur to the last bit, so its focus pull runs without steps.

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
