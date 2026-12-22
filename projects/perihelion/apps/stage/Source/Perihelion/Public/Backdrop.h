#pragma once

#include "CoreMinimal.h"

#include "FixturePersonality.h"

/**
 * The backdrop: the LED wall, its wings and the gap columns of heads and laser projectors standing in the gaps between
 * them, in whole tiles and whole places, so the show model's counts follow from it at compile time. Metres in the stage
 * plan's frame (`RigLayout.h`). `VenueLayout` builds the screens from it and `RigLayout` the columns.
 */
namespace Perihelion::Backdrop
{
	/**
	 * The screens' tile: a 0.5 m square LED panel, of which every screen of the backdrop is a whole number across and
	 * up.
	 */
	inline constexpr double TileSize = 0.5;

	/**
	 * The LED wall's width in tiles, 26 m, centred on the centre line.
	 */
	inline constexpr int32 WallTilesAcross = 52;

	/**
	 * The LED wall's height in tiles, 17 m.
	 */
	inline constexpr int32 WallTilesHigh = 34;

	/**
	 * The depth of the LED wall's face.
	 */
	inline constexpr double WallZ = -16.9;

	/**
	 * The wings on each side of the wall.
	 */
	inline constexpr int32 WingsPerSide = 5;

	/**
	 * Every wing's width in tiles, 2.5 m.
	 */
	inline constexpr int32 WingTilesAcross = 5;

	/**
	 * Each wing's height in tiles, the innermost first: as tall as the wall there, and a metre shorter with every wing
	 * further out.
	 */
	inline constexpr int32 WingTilesHigh[WingsPerSide] = {34, 32, 30, 28, 26};

	/**
	 * The depth of the innermost wing's face, 20 cm in front of the wall's.
	 */
	inline constexpr double FirstWingZ = -16.7;

	/**
	 * How much further downstage each wing stands than the one inside it.
	 */
	inline constexpr double WingDepthStep = 2.35;

	/**
	 * The clear width of every gap, between the wall and the innermost wing and between two wings: the head's whole pan
	 * sweep (0.761 m) with more than a hand to each screen's edge.
	 */
	inline constexpr double GapWidth = 1.0;

	/**
	 * The gaps: five a side, one inside each wing.
	 */
	inline constexpr int32 GapCount = 2 * WingsPerSide;

	/**
	 * The LED wall's width, 26 m.
	 */
	inline constexpr double WallWidth = WallTilesAcross * TileSize;

	/**
	 * The LED wall's height, 17 m.
	 */
	inline constexpr double WallHeight = WallTilesHigh * TileSize;

	/**
	 * Every wing's width, 2.5 m.
	 */
	inline constexpr double WingWidth = WingTilesAcross * TileSize;

	/**
	 * From one wing's centre to the next one's out, across the gap between them.
	 */
	inline constexpr double WingPitch = WingWidth + GapWidth;

	/**
	 * A wing's height, `Out` 0 innermost.
	 */
	constexpr double WingHeight(const int32 Out)
	{
		return WingTilesHigh[Out] * TileSize;
	}

	/**
	 * A wing's centre's distance from the centre line.
	 */
	constexpr double WingOffset(const int32 Out)
	{
		return WallWidth / 2.0 + GapWidth + WingWidth / 2.0 + WingPitch * Out;
	}

	/**
	 * A wing's z.
	 */
	constexpr double WingZ(const int32 Out)
	{
		return FirstWingZ + WingDepthStep * Out;
	}

	/**
	 * The centre line of the gap inside wing `Out`, its distance from the stage's centre line: gap 0 lies between the
	 * wall and the innermost wing.
	 */
	constexpr double GapOffset(const int32 Out)
	{
		return WallWidth / 2.0 + GapWidth / 2.0 + WingPitch * Out;
	}

	/**
	 * The height of the shorter of the two screens either side of a gap.
	 */
	constexpr double GapScreenHeight(const int32 Out)
	{
		const double Inner = Out == 0 ? WallHeight : WingHeight(Out - 1);

		return Inner < WingHeight(Out) ? Inner : WingHeight(Out);
	}

	/**
	 * The pitch of hung heads up a vertical truss, the ladders' and the gap columns'.
	 */
	inline constexpr double HeadPitch = 1.067;

	/**
	 * How far above a hung head's pivot the middle of the shelf stands that holds the head on its vertical truss.
	 */
	inline constexpr double ShelfRise = 0.595;

	/**
	 * How thick that shelf is.
	 */
	inline constexpr double ShelfThickness = 0.094;

	/**
	 * A hand: the clearance a column keeps inside its screens' top and bottom edges and its heads' sweep keeps from
	 * their side edges.
	 */
	inline constexpr double Hand = 0.1;

	/**
	 * One place of a column, from a head's front with the head pointing straight down to the top of its shelf.
	 */
	inline constexpr double PlaceHeight = Personalities::Profile.FrontReach + ShelfRise + ShelfThickness / 2.0;

	/**
	 * The places of the column in gap `Out`: as many as fit at `HeadPitch` a hand inside the shorter neighbouring
	 * screen's top and bottom.
	 */
	constexpr int32 ColumnPlaces(const int32 Out)
	{
		return static_cast<int32>((GapScreenHeight(Out) - 2.0 * Hand - PlaceHeight) / HeadPitch) + 1;
	}

	/**
	 * The laser projectors of each column, each taking a head's place.
	 */
	inline constexpr int32 ColumnProjectors = 2;

	/**
	 * The place of a column's projector, 0 lower or 1 upper: the place nearest a third and two thirds of the way up.
	 */
	constexpr int32 ProjectorPlace(const int32 Out, const int32 Projector)
	{
		return ((ColumnPlaces(Out) - 1) * (Projector + 1) * 2 + 3) / 6;
	}

	/**
	 * The heads of every column, both sides.
	 */
	inline constexpr int32 ColumnHeadCount = [] {
		int32 Heads = 0;

		for (int32 Out = 0; Out < WingsPerSide; ++Out)
		{
			Heads += 2 * (ColumnPlaces(Out) - ColumnProjectors);
		}

		return Heads;
	}();

	/**
	 * The laser projectors of every column.
	 */
	inline constexpr int32 ColumnProjectorCount = GapCount * ColumnProjectors;
}
