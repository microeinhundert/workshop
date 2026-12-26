#include "Light/ImageTiles.h"

#include "Algo/Count.h"
#include "Misc/Crc.h"

#include "ShowFrame.h"

namespace Perihelion
{
	FImageTiles::FImageTiles()
	{
		Tiles.SetNum(FixtureOptics::ImageCount);
		Heads.SetNum(FixtureCount);
		bRedrawn.Init(false, FixtureOptics::ImageCount);
		bReblurred.Init(false, FixtureOptics::ImageCount);
	}

	bool FImageTiles::FImage::IsSame(const FImage& Other) const
	{
		return Key == Other.Key && FMemory::Memcmp(Vectors.GetData(), Other.Vectors.GetData(), sizeof(Vectors)) == 0;
	}

	bool FImageTiles::FTile::Holds(const FHead& Head) const
	{
		return Image && Image->IsSame(Head.Image);
	}

	void FImageTiles::Ask(const int32 Head, const FixtureOptics::FImageVectors& Vectors, const FixtureOptics::FPoolBlur& Blur)
	{
		FHead& Asking = Heads[Head];
		const FImage Image{.Vectors = Vectors, .Key = FCrc::MemCrc32(Vectors.GetData(), sizeof(Vectors))};

		if (!Asking.bIsAsking || !Asking.Image.IsSame(Image) || Asking.Blur != Blur)
		{
			Asking.bIsAsking = true;
			Asking.Image = Image;
			Asking.Blur = Blur;
			bIsStale = true;
		}
	}

	void FImageTiles::Release(const int32 Head)
	{
		bIsStale |= Heads[Head].bIsAsking;
		Heads[Head].bIsAsking = false;
	}

	void FImageTiles::Share()
	{
		if (!bIsStale)
		{
			return;
		}

		bIsStale = false;

		for (FTile& Tile : Tiles)
		{
			Tile.bIsShown = false;
		}

		for (FHead& Head : Heads)
		{
			Head.LastTile = Head.Tile;
			Head.Tile = INDEX_NONE;
		}

		// The images that stand in a tile stay there, before any other may take it.
		for (FHead& Head : Heads)
		{
			if (Head.bIsAsking && Head.LastTile != INDEX_NONE && Tiles[Head.LastTile].Holds(Head) && NearestTo(Head) == INDEX_NONE)
			{
				Lead(Head, Head.LastTile);
			}
		}

		for (FHead& Head : Heads)
		{
			if (const int32 Free = Head.bIsAsking && NearestTo(Head) == INDEX_NONE ? FreeFor(Head) : INDEX_NONE; Free != INDEX_NONE)
			{
				Lead(Head, Free);
			}
		}

		// Every image that finds a tile has one now, so the blurs take no image's.
		for (FHead& Head : Heads)
		{
			if (!Head.bIsAsking || Head.Tile != INDEX_NONE)
			{
				continue;
			}

			const int32 Nearest = NearestTo(Head);

			if (const int32 Free = Nearest != INDEX_NONE && !Tiles[Nearest].Blur.IsLike(Head.Blur) ? FreeFor(Head) : INDEX_NONE; Free != INDEX_NONE)
			{
				Lead(Head, Free);
			}
			else
			{
				Head.Tile = Nearest;
			}
		}
	}

	int32 FImageTiles::NearestTo(const FHead& Head) const
	{
		if (Head.LastTile != INDEX_NONE)
		{
			// The tile it has stays its own while others show it alike.
			if (const FTile& Last = Tiles[Head.LastTile]; Last.bIsShown && Last.Holds(Head) && Last.Blur.IsLike(Head.Blur))
			{
				return Head.LastTile;
			}
		}

		int32 Nearest = INDEX_NONE;
		float Least = TNumericLimits<float>::Max();

		for (int32 Index = 0; Index < Tiles.Num(); ++Index)
		{
			const FTile& Tile = Tiles[Index];

			if (!Tile.bIsShown || !Tile.Holds(Head))
			{
				continue;
			}

			if (Tile.Blur.IsLike(Head.Blur))
			{
				return Index;
			}

			if (const float Apart = Tile.Blur.Apart(Head.Blur); Apart < Least)
			{
				Nearest = Index;
				Least = Apart;
			}
		}

		return Nearest;
	}

	int32 FImageTiles::FreeFor(const FHead& Head) const
	{
		const int32 Last = Head.LastTile != INDEX_NONE && !Tiles[Head.LastTile].bIsShown ? Head.LastTile : INDEX_NONE;

		if (Last != INDEX_NONE && Tiles[Last].Holds(Head))
		{
			return Last;
		}

		if (const int32 Holding = Tiles.IndexOfByPredicate([&Head](const FTile& Tile) {
				return !Tile.bIsShown && Tile.Holds(Head);
			});
			Holding != INDEX_NONE)
		{
			return Holding;
		}

		if (Last != INDEX_NONE)
		{
			return Last;
		}

		if (const int32 Empty = Tiles.IndexOfByPredicate([](const FTile& Tile) {
				return !Tile.Image;
			});
			Empty != INDEX_NONE)
		{
			return Empty;
		}

		return Tiles.IndexOfByPredicate([](const FTile& Tile) {
			return !Tile.bIsShown;
		});
	}

	void FImageTiles::Lead(FHead& Head, const int32 Index)
	{
		FTile& Tile = Tiles[Index];

		if (!Tile.Holds(Head))
		{
			Tile.Image = Head.Image;
			bRedrawn[Index] = true;
		}

		if (Tile.Blur != Head.Blur)
		{
			Tile.Blur = Head.Blur;
			bReblurred[Index] = true;
		}

		Tile.bIsShown = true;
		Head.Tile = Index;
	}

	int32 FImageTiles::TileOf(const int32 Head) const
	{
		return Heads[Head].Tile;
	}

	int32 FImageTiles::Without() const
	{
		return static_cast<int32>(Algo::CountIf(Heads, [](const FHead& Head) {
			return Head.bIsAsking && Head.Tile == INDEX_NONE;
		}));
	}

	int32 FImageTiles::InUse() const
	{
		return static_cast<int32>(Algo::CountIf(Tiles, [](const FTile& Tile) {
			return Tile.bIsShown;
		}));
	}

	const FixtureOptics::FImageVectors& FImageTiles::VectorsOf(const int32 Tile) const
	{
		return Tiles[Tile].Image->Vectors;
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
