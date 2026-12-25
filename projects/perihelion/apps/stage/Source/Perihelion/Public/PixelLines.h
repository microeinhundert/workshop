#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"

/**
 * How the lines' pixels lie in the texture their faces read: the shaders' own file, so C++ and HLSL read the same
 * numbers.
 */
namespace Perihelion::PixelLineLayout
{
#include "StagePixelLineLayout.ush"
}

/**
 * The pixel lines under the hall's roof (`projects/perihelion/docs/design-sheet.md`, decision 25): seven lines of LED
 * pixel tubes a metre long along the hall, midway between the spine LEDs, broken where a strobe shines down, and what
 * their light is. Positions are metres in the stage plan; a place along a line counts from its end over the stage, at
 * `FirstZ`.
 */
namespace Perihelion::PixelLines
{
	/**
	 * Where the lines begin over the stage, metres toward the audience.
	 */
	inline constexpr double FirstZ = -13.2;

	/**
	 * How long a line is, metres, with the tubes left out of it: a metre each.
	 */
	inline constexpr double LineLength = PixelTubesPerLine;

	/**
	 * How far apart the lines hang, metres: under the strobes' beams, the spine LEDs under the others.
	 */
	inline constexpr double LineSpacing = 12.0;

	/**
	 * The height of the middle of a tube's round diffuser, metres: under every roof truss and carrier beam.
	 */
	inline constexpr double Height = 22.26;

	/**
	 * How many pixels a tube has.
	 */
	inline constexpr int32 PixelsPerTube = PixelLineLayout::PixelLinePixels / PixelTubesPerLine;

	/**
	 * How far apart two pixels sit, metres.
	 */
	inline constexpr double PixelPitch = 1.0 / PixelsPerTube;

	/**
	 * The dark joint between two tubes, metres.
	 */
	inline constexpr double JointWidth = 0.006;

	/**
	 * How wide a tube's aluminium profile is, metres.
	 */
	inline constexpr double ProfileWidth = 0.027;

	/**
	 * How high it is, metres.
	 */
	inline constexpr double ProfileHeight = 0.028;

	/**
	 * How wide the round diffuser under it is, metres.
	 */
	inline constexpr double DiffuserWidth = 0.05;

	/**
	 * How high a tube is with its diffuser, metres.
	 */
	inline constexpr double TubeHeight = 0.074;

	/**
	 * How wide the batten the tubes are clipped under is, metres.
	 */
	inline constexpr double BattenWidth = 0.041;

	/**
	 * How high it is, metres.
	 */
	inline constexpr double BattenHeight = 0.021;

	/**
	 * How high its top lies over the middle of the tubes' diffusers, metres.
	 */
	inline constexpr double BattenTop = 0.082;

	/**
	 * The luminance of the diffuser at full white, nits.
	 */
	inline constexpr double FullNits = 2500.0;

	/**
	 * The light of a metre of tube at full white, lumens.
	 */
	inline constexpr double LumensPerMetre = 375.0;

	/**
	 * What a metre of it throws straight down, candela.
	 */
	inline constexpr double CandelasPerMetre = 125.0;

	/**
	 * How many of the engine's lights stand for each line.
	 */
	inline constexpr int32 LightsPerLine = 4;

	/**
	 * How many of the engine's lights stand for all lines.
	 */
	inline constexpr int32 LightCount = PixelLineCount * LightsPerLine;

	/**
	 * How far across the hall a line hangs, metres; the first is house left's.
	 */
	constexpr double AcrossOf(const int32 Line)
	{
		return (Line - (PixelLineCount - 1) / 2.0) * LineSpacing;
	}

	/**
	 * The place of a tube among all lines' (`FShowFrame::PixelTubes`), by its line and its place along it.
	 */
	constexpr int32 PlaceIn(const int32 Line, const int32 Tube)
	{
		return Line * PixelTubesPerLine + Tube;
	}

	/**
	 * Whether a line has a tube at a place along it: none under a strobe, where its light comes down, and none where a
	 * hoist's chain or a baffle's frame passes.
	 */
	PERIHELION_API bool HasTube(int32 Line, int32 Tube);

	/**
	 * How many tubes the lines have.
	 */
	PERIHELION_API int32 TubeCount();

	/**
	 * The middle of a tube's diffuser.
	 */
	PERIHELION_API FVector MiddleOf(int32 Line, int32 Tube);

	/**
	 * What a line shows at a place along it, metres, as a tube's state has it: linear colour, 1 a channel's full light.
	 * Where the tubes show the screens' picture it is black, since that is their material's to draw.
	 */
	PERIHELION_API FLinearColor ColorAt(const FPixelTubeState& State, double Along);

	/**
	 * What a tube shows on the mean, the screens' picture by its mean colour (`FShowFrame::Picture`).
	 */
	PERIHELION_API FLinearColor MeanOf(const FPixelTubeState& State, int32 Tube, const FLinearColor& Picture);

	/**
	 * The light one line is asked for, linear colour, 1 a channel's full light of all the lines.
	 */
	PERIHELION_API FLinearColor AskedOf(TConstArrayView<FPixelTubeState> Tubes, int32 Line, const FLinearColor& Picture);

	/**
	 * The share of all lines' full light that one line is asked for.
	 */
	PERIHELION_API double ShareOf(TConstArrayView<FPixelTubeState> Tubes, int32 Line, const FLinearColor& Picture);

	/**
	 * The light all lines show in a frame, lumens by colour.
	 */
	PERIHELION_API FLinearColor FluxOf(const FShowFrame& Frame);

	/**
	 * Where the lines' wires hang from the grid, clear of every carrier beam, roof truss and hoist they pass: one for
	 * every few metres of batten, and one near each end of every run of it.
	 */
	PERIHELION_API TConstArrayView<FVector> Wires();

	/**
	 * Where a lead for power and data comes down from the grid to a line: one for every run of tubes, and one more for
	 * every further twenty metres of it.
	 */
	PERIHELION_API TConstArrayView<FVector> Feeds();

	/**
	 * The texture the tubes' faces read, row by row (`StagePixelLineLayout.ush`): every line's pixels, then their means
	 * over as many pixels as `PixelLineMean`. Alpha is the level the tube shows the screens' picture at.
	 */
	PERIHELION_API TArray<FFloat16Color> TexelsOf(TConstArrayView<FPixelTubeState> Tubes);

	/**
	 * A stretch of a line that one of the engine's lights stands for.
	 */
	struct FStretch
	{
		/**
		 * The line.
		 */
		int32 Line = 0;

		/**
		 * Its first tube's place.
		 */
		int32 First = 0;

		/**
		 * The place past its last tube's.
		 */
		int32 End = 0;

		/**
		 * How many tubes hang in it.
		 */
		int32 Tubes = 0;

		/**
		 * Its middle.
		 */
		FVector Middle = FVector::ZeroVector;

		/**
		 * How long it is, metres.
		 */
		double Length = 0.0;
	};

	/**
	 * The lines parted into the lights' stretches, line by line from house left.
	 */
	PERIHELION_API TConstArrayView<FStretch> Stretches();

	/**
	 * The light a stretch throws straight down in a frame, linear colour times candela.
	 */
	PERIHELION_API FLinearColor CandelasOf(const FStretch& Stretch, const FShowFrame& Frame);
}
