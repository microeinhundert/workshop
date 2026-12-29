#pragma once

#include "CoreMinimal.h"

#include "Svg/SvgMatrix.h"

/**
 * An SVG as its text says it: its shapes with their curves, colours and pens, each
 * in the space it is written in. What draws it is made from this (`SvgBuild.h`).
 */
namespace Perihelion
{
	/**
	 * A stretch of a path: a cubic curve from where the last one ended.
	 */
	struct FSvgCurve
	{
		/**
		 * The point it leaves toward.
		 */
		FVector2D First = FVector2D(0.0, 0.0);

		/**
		 * The point it arrives from.
		 */
		FVector2D Second = FVector2D(0.0, 0.0);

		/**
		 * Where it ends.
		 */
		FVector2D End = FVector2D(0.0, 0.0);

		/**
		 * Whether it is a straight line.
		 */
		bool bIsStraight = false;
	};

	/**
	 * A path drawn without lifting the pen.
	 */
	struct FSvgContour
	{
		/**
		 * Where it begins.
		 */
		FVector2D Start = FVector2D(0.0, 0.0);

		/**
		 * Its stretches.
		 */
		TArray<FSvgCurve> Curves;

		/**
		 * Whether its end is joined to its start.
		 */
		bool bIsClosed = false;
	};

	/**
	 * What a surface or a line is painted with.
	 */
	enum class ESvgPaint : uint8
	{
		/**
		 * Nothing: it is not there.
		 */
		None,

		/**
		 * One colour.
		 */
		Flat,

		/**
		 * Colours along a line.
		 */
		Linear,

		/**
		 * Colours out from a point.
		 */
		Radial
	};

	/**
	 * What a gradient does past its ends.
	 */
	enum class ESvgSpread : uint8
	{
		/**
		 * Its last colour goes on.
		 */
		Pad,

		/**
		 * It runs back and forth.
		 */
		Reflect,

		/**
		 * It begins again.
		 */
		Repeat
	};

	/**
	 * A colour in sRGB's own steps, each 0 to 1.
	 */
	struct FSvgColor
	{
		/**
		 * Red.
		 */
		double Red = 0.0;

		/**
		 * Green.
		 */
		double Green = 0.0;

		/**
		 * Blue.
		 */
		double Blue = 0.0;

		/**
		 * How much it covers.
		 */
		double Opacity = 1.0;
	};

	/**
	 * One colour of a gradient.
	 */
	struct FSvgStop
	{
		/**
		 * Where along it, 0 to 1.
		 */
		double Offset = 0.0;

		/**
		 * The colour.
		 */
		FSvgColor Color;
	};

	/**
	 * What a surface or a line is painted with, and where.
	 */
	struct FSvgPaint
	{
		/**
		 * Which kind.
		 */
		ESvgPaint Kind = ESvgPaint::None;

		/**
		 * The one colour; of a gradient only its opacity counts.
		 */
		FSvgColor Color;

		/**
		 * What a gradient does past its ends.
		 */
		ESvgSpread Spread = ESvgSpread::Pad;

		/**
		 * A gradient's colours, by their places.
		 */
		TArray<FSvgStop> Stops;

		/**
		 * What takes a gradient's own space to the shape's: in its own
		 * it runs across from 0 to 1, or out from the origin to 1.
		 */
		FSvgMatrix Gradient;

		/**
		 * The point a radial one runs out from, in its own space.
		 */
		FVector2D Focus = FVector2D(0.0, 0.0);

		/**
		 * Whether a gradient's space is stretched over the shape's box: 0 to 1 across it and down it.
		 */
		bool bIsBoxed = false;
	};

	/**
	 * How a line ends.
	 */
	enum class ESvgCap : uint8
	{
		/**
		 * Square, at its end.
		 */
		Butt,

		/**
		 * In a half circle.
		 */
		Round,

		/**
		 * Square, half its width past its end.
		 */
		Square
	};

	/**
	 * How a line turns a corner.
	 */
	enum class ESvgJoin : uint8
	{
		/**
		 * In a point.
		 */
		Miter,

		/**
		 * In an arc.
		 */
		Round,

		/**
		 * With the point cut off.
		 */
		Bevel
	};

	/**
	 * What a shape's line is drawn with.
	 */
	struct FSvgPen
	{
		/**
		 * Its width.
		 */
		double Width = 1.0;

		/**
		 * How it ends.
		 */
		ESvgCap Cap = ESvgCap::Butt;

		/**
		 * How it turns a corner.
		 */
		ESvgJoin Join = ESvgJoin::Miter;

		/**
		 * How many times the width a point may reach before it is cut off.
		 */
		double MiterLimit = 4.0;

		/**
		 * The lengths of its dashes and of the gaps between them in turn, empty for a whole line.
		 */
		TArray<double> Dashes;

		/**
		 * How far into its dashes it begins.
		 */
		double DashOffset = 0.0;

		/**
		 * How long its path counts as for the dashes, unset for as long as it is.
		 */
		TOptional<double> PathLength;
	};

	/**
	 * Where in the text a shape comes from.
	 */
	struct FSvgSource
	{
		/**
		 * The element.
		 */
		FString Element;

		/**
		 * Its `id`, empty where it has none.
		 */
		FString Id;

		/**
		 * Its line, counted from 1.
		 */
		int32 Line = 1;
	};

	/**
	 * One shape: a surface, the line round it, or both.
	 */
	struct FSvgShape
	{
		/**
		 * Its paths.
		 */
		TArray<FSvgContour> Contours;

		/**
		 * What takes the space it is written in to the drawing's.
		 */
		FSvgMatrix Matrix;

		/**
		 * What its surface is painted with.
		 */
		FSvgPaint Fill;

		/**
		 * Whether only what its paths wind round an odd number of times is its surface.
		 */
		bool bIsEvenOdd = false;

		/**
		 * What its line is painted with.
		 */
		FSvgPaint Stroke;

		/**
		 * What its line is drawn with.
		 */
		FSvgPen Pen;

		/**
		 * The innermost group round it that fades as one, -1 for none.
		 */
		int32 Group = -1;

		/**
		 * Where it comes from.
		 */
		FSvgSource Source;
	};

	/**
	 * A group whose shapes are laid over each other first and then fade as one.
	 */
	struct FSvgGroup
	{
		/**
		 * How much of it shows, 0 to 1.
		 */
		double Opacity = 1.0;

		/**
		 * The group round it, -1 for none.
		 */
		int32 Parent = -1;

		/**
		 * How many groups are round it.
		 */
		int32 Depth = 0;
	};

	/**
	 * What a name in the drawing stands for: an element with all that lies in it, which follow each other.
	 */
	struct FSvgName
	{
		/**
		 * The element's `id`.
		 */
		FString Id;

		/**
		 * The first of its shapes; of a finished drawing, of its parts.
		 */
		int32 First = 0;

		/**
		 * How many it has.
		 */
		int32 Count = 0;

		/**
		 * Whether a layer that fades it as one has it drawn by itself for that: of a finished drawing, one of several
		 * parts that no group of the SVG has drawn by themselves already.
		 */
		bool bTakesSurface = false;
	};

	/**
	 * A whole drawing. The space its shapes lie in has its origin
	 * in the middle of the view box, which is 2 high, and up is up.
	 */
	struct FSvgPicture
	{
		/**
		 * Half the view box's width.
		 */
		double HalfWidth = 1.0;

		/**
		 * Where in the text it begins.
		 */
		FSvgSource Source;

		/**
		 * Its shapes, in the order they are painted.
		 */
		TArray<FSvgShape> Shapes;

		/**
		 * Its groups that fade as one.
		 */
		TArray<FSvgGroup> Groups;

		/**
		 * Its names, an element before those within it.
		 */
		TArray<FSvgName> Names;
	};
}
