#include "Svg/SvgBuild.h"

#include "Svg/SvgField.h"
#include "Svg/SvgFill.h"
#include "Svg/SvgGrid.h"
#include "Svg/SvgLimits.h"
#include "Svg/SvgStroke.h"

namespace Perihelion::SvgBuild
{
	namespace
	{
		using namespace ScreenText;

		/**
		 * How far a segment may leave its curve, in the drawing's space, the finest first: a quarter of an LED at 20
		 * times the size, and coarser ones for a drawing that would be cut into too many.
		 */
		constexpr double Tolerances[] = {3.3e-5, 1e-4, 3e-4};

		/**
		 * The parts of a picture and what they come from.
		 */
		struct FParts
		{
			/**
			 * The parts, in the order they are painted.
			 */
			TArray<FSvgPart> Parts;

			/**
			 * The shape of each.
			 */
			TArray<int32> Shapes;

			/**
			 * The colours of their gradients.
			 */
			TArray<FStageDrawingStop> Stops;
		};

		/**
		 * A refusal of a shape.
		 */
		FSvgRefusal Refused(const FSvgShape& Shape, const TCHAR* const Reason)
		{
			return {.Element = Shape.Source.Element, .Id = Shape.Source.Id, .Line = Shape.Source.Line, .Reason = Reason};
		}

		/**
		 * A colour as the shaders read it.
		 */
		float4 TextOf(const FSvgColor& Color)
		{
			return {.x = static_cast<float>(Color.Red), .y = static_cast<float>(Color.Green), .z = static_cast<float>(Color.Blue), .w = static_cast<float>(Color.Opacity)};
		}

		/**
		 * The box round a shape's paths, as a matrix that takes 0 to 1 across and down it to the shape's space.
		 */
		FSvgMatrix BoxOf(const TConstArrayView<FSvgLine> Lines)
		{
			FVector2D Low(UE_DOUBLE_BIG_NUMBER, UE_DOUBLE_BIG_NUMBER);
			FVector2D High(-UE_DOUBLE_BIG_NUMBER, -UE_DOUBLE_BIG_NUMBER);

			for (const FSvgLine& Line : Lines)
			{
				for (const FSvgLinePoint& Point : Line.Points)
				{
					Low = FVector2D(FMath::Min(Low.X, Point.Place.X), FMath::Min(Low.Y, Point.Place.Y));
					High = FVector2D(FMath::Max(High.X, Point.Place.X), FMath::Max(High.Y, Point.Place.Y));
				}
			}

			return {.Across = FVector2D(High.X - Low.X, 0.0), .Along = FVector2D(0.0, High.Y - Low.Y), .Origin = Low};
		}

		/**
		 * What a gradient shows past its ends, as the shaders number it.
		 */
		int32 NumberOf(const ESvgSpread Spread)
		{
			switch (Spread)
			{
				case ESvgSpread::Pad:
					return StageDrawingSpreadPad;
				case ESvgSpread::Reflect:
					return StageDrawingSpreadReflect;
				case ESvgSpread::Repeat:
					return StageDrawingSpreadRepeat;
			}

			checkNoEntry();

			return StageDrawingSpreadPad;
		}

		/**
		 * How a line ends, as the shaders number it.
		 */
		int32 NumberOf(const ESvgCap Cap)
		{
			switch (Cap)
			{
				case ESvgCap::Butt:
					return StageDrawingJointButt;
				case ESvgCap::Round:
					return StageDrawingJointRound;
				case ESvgCap::Square:
					return StageDrawingJointSquare;
			}

			checkNoEntry();

			return StageDrawingJointButt;
		}

		/**
		 * Paints a part. False where the paint leaves nothing to see.
		 */
		bool Paint(FStageDrawingPart& Part, const FSvgPaint& Paint, const FSvgShape& Shape, const TConstArrayView<FSvgLine> Lines, TArray<FStageDrawingStop>& Stops)
		{
			Part.Colour = TextOf(Paint.Color);
			Part.Paint = StageDrawingPaintFlat;

			if (Paint.Color.Opacity <= 0.0)
			{
				return false;
			}

			if (Paint.Kind == ESvgPaint::Flat)
			{
				return true;
			}

			if (Paint.Kind == ESvgPaint::None || Paint.Stops.IsEmpty())
			{
				return false;
			}

			const FSvgMatrix Space = Paint.bIsBoxed ? BoxOf(Lines) : FSvgMatrix();
			const FSvgMatrix Placed = Shape.Matrix.After(Space.After(Paint.Gradient));

			if (Paint.bIsBoxed && !Space.IsUsable())
			{
				return false;
			}

			if (Paint.Stops.Num() == 1 || !Placed.IsUsable())
			{
				// A gradient without a length shows its last colour alone.
				const FSvgColor& Last = Paint.Stops.Last().Color;
				Part.Colour = TextOf({.Red = Last.Red, .Green = Last.Green, .Blue = Last.Blue, .Opacity = Last.Opacity * Paint.Color.Opacity});

				return Part.Colour.w > 0.0f;
			}

			const FSvgMatrix Back = Placed.Inverse();
			Part.Paint = Paint.Kind == ESvgPaint::Linear ? StageDrawingPaintLinear : StageDrawingPaintRadial;
			Part.Spread = NumberOf(Paint.Spread);
			Part.FirstStop = Stops.Num();
			Part.StopCount = Paint.Stops.Num();
			Part.GradientAcross = Perihelion::TextOf(Back.Across);
			Part.GradientUp = Perihelion::TextOf(Back.Along);
			Part.GradientMiddle = Perihelion::TextOf(Back.Origin);
			Part.GradientFocus = Perihelion::TextOf(Paint.Focus);

			for (const FSvgStop& Stop : Paint.Stops)
			{
				Stops.Add({.Colour = TextOf(Stop.Color), .Offset = static_cast<float>(Stop.Offset)});
			}

			return true;
		}

		/**
		 * What is wrong with a drawing that has more segments than one may, at the shape that brings it past them.
		 */
		constexpr const TCHAR* TooManyPoints = TEXT("the drawing has too many curves and points up to here; simplify its paths.");

		/**
		 * The paths of a shape as straight steps. Unset where a point lies too far out, or they take more than is left.
		 */
		TOptional<TArray<FSvgLine>> LinesOf(const FSvgShape& Shape, const double Tolerance, FSvgLineBudget& Left)
		{
			// The edge of a wide line leaves its curve by its own turn, not the middle's alone.
			const double Wide = Shape.Stroke.Kind == ESvgPaint::None ? 0.0 : 0.5 * Shape.Pen.Width * Shape.Matrix.Most();
			const double MostTurn = Wide > Tolerance ? 2.0 * FMath::Acos(FMath::Max(1.0 - Tolerance / Wide, 0.0)) : UE_DOUBLE_HALF_PI;
			TArray<FSvgLine> Lines;

			for (const FSvgContour& Contour : Shape.Contours)
			{
				// A pen that is set down and lifted again leaves nothing.
				if (Contour.Curves.IsEmpty() && !Contour.bIsClosed)
				{
					continue;
				}

				TOptional<FSvgLine> Line = LineOf(Contour, Shape.Matrix, {.Tolerance = Tolerance, .MostTurn = MostTurn}, Left);

				if (!Line.IsSet())
				{
					return {};
				}

				Lines.Add(MoveTemp(Line.GetValue()));

				for (const FSvgLinePoint& Point : Lines.Last().Points)
				{
					const FVector2D Placed = Shape.Matrix.Placed(Point.Place);

					// A number that is none is not within it either.
					const bool bIsWithin = FMath::Abs(Placed.X) <= SvgLimits::Farthest && FMath::Abs(Placed.Y) <= SvgLimits::Farthest;

					if (!bIsWithin)
					{
						return {};
					}
				}
			}

			return Lines;
		}

		/**
		 * Adds a shape's surface and its line to the parts, its paths out of what is left to the drawing's. Gives why
		 * not, where they are too much.
		 */
		TOptional<FSvgRefusal> Add(FParts& Parts, const FSvgPicture& Picture, const int32 Index, const double Tolerance, FSvgLineBudget& Left)
		{
			const FSvgShape& Shape = Picture.Shapes[Index];

			if (!Shape.Matrix.IsUsable())
			{
				return {};
			}

			if (Shape.Stroke.Kind != ESvgPaint::None && !(0.5 * Shape.Pen.Width * Shape.Matrix.Most() <= SvgLimits::Farthest))
			{
				return Refused(Shape, TEXT("its line is far wider than the view box; give it a smaller stroke-width."));
			}

			const TOptional<TArray<FSvgLine>> Lines = LinesOf(Shape, Tolerance, Left);

			if (!Lines.IsSet())
			{
				return Refused(Shape, Left.IsSpent() ? TooManyPoints : TEXT("a point of it lies far outside the view box; cut it off near the view box."));
			}

			FSvgPart Fill;
			Fill.Part.Kind = Shape.bIsEvenOdd ? StageDrawingFillEvenOdd : StageDrawingFillNonZero;
			Fill.Part.Group = Shape.Group;
			Fill.Part.Order = Picture.Shapes.Num() > 1 ? static_cast<float>(Index) / static_cast<float>(Picture.Shapes.Num() - 1) : 1.0f;
			FSvgPart Stroke;
			Stroke.Part = Fill.Part;
			Stroke.Part.Kind = StageDrawingStroke;

			if (Paint(Fill.Part, Shape.Fill, Shape, Lines.GetValue(), Parts.Stops))
			{
				TOptional<TArray<FSvgPiece>> Pieces = SvgFill::PiecesOf(Lines.GetValue(), Shape.Matrix, Shape.bIsEvenOdd, SvgLimits::Segments, Left);

				if (!Pieces.IsSet())
				{
					return Refused(Shape, TEXT("its paths have too many points or cross each other too often; simplify it."));
				}

				if (!Pieces.GetValue().IsEmpty())
				{
					Fill.Pieces = MoveTemp(Pieces.GetValue());
					Parts.Parts.Add(MoveTemp(Fill));
					Parts.Shapes.Add(Index);
				}
			}

			if (Shape.Pen.Width > 0.0 && Paint(Stroke.Part, Shape.Stroke, Shape, Lines.GetValue(), Parts.Stops))
			{
				TOptional<TArray<FSvgPiece>> Pieces = SvgStroke::PiecesOf(Lines.GetValue(), Shape.Matrix, Shape.Pen, SvgLimits::Segments);

				if (!Pieces.IsSet())
				{
					return Refused(Shape, TEXT("its line has too many points or dashes; simplify it or make the dashes longer."));
				}

				if (!Pieces.GetValue().IsEmpty())
				{
					const FSvgMatrix Pen = Shape.Matrix.Inverse();
					Stroke.Pieces = MoveTemp(Pieces.GetValue());
					Stroke.Wide = 0.5 * Shape.Pen.Width * FMath::Sqrt(FMath::Abs(Shape.Matrix.Area()));
					Stroke.Part.PenAcross = Perihelion::TextOf(Pen.Across);
					Stroke.Part.PenUp = Perihelion::TextOf(Pen.Along);
					Stroke.Part.HalfWidth = static_cast<float>(0.5 * Shape.Pen.Width);
					Stroke.Part.Cap = NumberOf(Shape.Pen.Cap);
					Parts.Parts.Add(MoveTemp(Stroke));
					Parts.Shapes.Add(Index);
				}
			}

			return {};
		}

		/**
		 * Tells every piece where it lies along all of the drawing's paths, one after the other. A surface and the line
		 * round it share theirs.
		 */
		void Follow(FParts& Parts)
		{
			double Begins = 0.0;
			double Whole = 0.0;

			for (int32 Index = 0; Index < Parts.Parts.Num(); ++Index)
			{
				TArray<FSvgPiece>& Pieces = Parts.Parts[Index].Pieces;
				// How long each path is, and then where it begins.
				TArray<double> Starts;
				Starts.Init(0.0, 1);

				for (const FSvgPiece& Piece : Pieces)
				{
					while (Starts.Num() < Piece.Contour + 2)
					{
						Starts.Add(0.0);
					}

					Starts[Piece.Contour + 1] += (PointOf(Piece.Segment.To) - PointOf(Piece.Segment.From)).Size();
				}

				Begins = Index > 0 && Parts.Shapes[Index] == Parts.Shapes[Index - 1] ? Begins : Whole;
				Starts[0] = Begins;

				for (int32 Contour = 1; Contour < Starts.Num(); ++Contour)
				{
					Starts[Contour] += Starts[Contour - 1];
				}

				for (FSvgPiece& Piece : Pieces)
				{
					const double Start = Starts[Piece.Contour];
					const double Length = Starts[Piece.Contour + 1] - Start;
					Piece.Segment.WholeFrom = static_cast<float>(Start + Piece.Segment.RunFrom * Length);
					Piece.Segment.WholeTo = static_cast<float>(Start + Piece.Segment.RunTo * Length);
				}

				Whole = FMath::Max(Whole, Starts.Last());
			}

			for (FSvgPart& Part : Parts.Parts)
			{
				for (FSvgPiece& Piece : Part.Pieces)
				{
					Piece.Segment.WholeFrom = static_cast<float>(Piece.Segment.WholeFrom / FMath::Max(Whole, 1e-12));
					Piece.Segment.WholeTo = static_cast<float>(Piece.Segment.WholeTo / FMath::Max(Whole, 1e-12));
				}
			}
		}

		/**
		 * Whether every part has the same one colour.
		 */
		bool HasOneColor(const TConstArrayView<FStageDrawingPart> Parts)
		{
			const float4& First = Parts[0].Colour;

			for (const FStageDrawingPart& Part : Parts)
			{
				if (Part.Paint != StageDrawingPaintFlat || Part.Colour.x != First.x || Part.Colour.y != First.y || Part.Colour.z != First.z)
				{
					return false;
				}
			}

			return true;
		}

		/**
		 * The names with the parts their elements have come to, in place of the shapes.
		 */
		TArray<FSvgName> NamesOf(const FSvgPicture& Picture, const TConstArrayView<int32> Shapes)
		{
			TArray<FSvgName> Names;

			for (const FSvgName& Name : Picture.Names)
			{
				FSvgName Named{.Id = Name.Id};

				for (const int32 Shape : Shapes)
				{
					Named.First += Shape < Name.First ? 1 : 0;
					Named.Count += Shape >= Name.First && Shape < Name.First + Name.Count ? 1 : 0;
				}

				Names.Add(MoveTemp(Named));
			}

			return Names;
		}

		/**
		 * Makes a drawing of a picture, its curves cut so finely. Gives why not, where that is too much.
		 */
		TOptional<FSvgRefusal> Make(FSvgDrawing& Drawing, const FSvgPicture& Picture, const double Tolerance)
		{
			FParts Parts;
			FSvgLineBudget Left;
			int32 Pieces = 0;

			for (int32 Index = 0; Index < Picture.Shapes.Num(); ++Index)
			{
				const int32 Before = Parts.Parts.Num();
				TOptional<FSvgRefusal> Refusal = Add(Parts, Picture, Index, Tolerance, Left);

				if (Refusal.IsSet())
				{
					return Refusal;
				}

				for (int32 Part = Before; Part < Parts.Parts.Num(); ++Part)
				{
					Pieces += Parts.Parts[Part].Pieces.Num();
				}

				if (Pieces > SvgLimits::Segments)
				{
					return Refused(Picture.Shapes[Index], TooManyPoints);
				}
			}

			if (Parts.Parts.IsEmpty())
			{
				return FSvgRefusal{.Element = TEXT("svg"), .Reason = TEXT("nothing in it is painted; give a shape a fill or a stroke.")};
			}

			Follow(Parts);

			for (const FSvgPart& Part : Parts.Parts)
			{
				Drawing.Parts.Add(Part.Part);

				for (const FSvgPiece& Piece : Part.Pieces)
				{
					Drawing.Segments.Add(Piece.Segment);
				}
			}

			for (const FSvgGroup& Group : Picture.Groups)
			{
				Drawing.Groups.Add({.Opacity = static_cast<float>(Group.Opacity), .Parent = Group.Parent, .Depth = Group.Depth});
			}

			if (Drawing.Groups.IsEmpty())
			{
				Drawing.Groups.Add({.Opacity = 1.0f, .Parent = -1});
			}

			if (Parts.Stops.IsEmpty())
			{
				Parts.Stops.AddDefaulted();
			}

			Drawing.Whole.HalfWidth = static_cast<float>(Picture.HalfWidth);
			Drawing.Stops = MoveTemp(Parts.Stops);
			Drawing.Names = NamesOf(Picture, Parts.Shapes);
			Drawing.bHasOneColor = HasOneColor(Drawing.Parts);
			const TOptional<int32> TooMuch = SvgGrid::Fill(Drawing, Parts.Parts);

			if (TooMuch.IsSet())
			{
				return Refused(Picture.Shapes[Parts.Shapes[TooMuch.GetValue()]], TEXT("too many edges or surfaces lie over each other here for the panels to draw; simplify it or merge what lies beneath it."));
			}

			SvgField::Fill(Drawing, Parts.Parts);

			return {};
		}
	}

	TValueOrError<FSvgDrawing, FSvgRefusal> DrawingOf(const FSvgPicture& Picture)
	{
		TOptional<FSvgRefusal> Refusal;

		for (const double Tolerance : Tolerances)
		{
			FSvgDrawing Drawing;
			Refusal = Make(Drawing, Picture, Tolerance);

			if (!Refusal.IsSet())
			{
				return MakeValue(MoveTemp(Drawing));
			}
		}

		return MakeError(MoveTemp(Refusal.GetValue()));
	}
}
