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
		 * A refusal of an element.
		 */
		FSvgRefusal Refused(const FSvgSource& Source, const TCHAR* const Reason)
		{
			return {.Element = Source.Element, .Id = Source.Id, .Line = Source.Line, .Reason = Reason};
		}

		/**
		 * A refusal of a shape.
		 */
		FSvgRefusal Refused(const FSvgShape& Shape, const TCHAR* const Reason)
		{
			return Refused(Shape.Source, Reason);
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

			if (Paint.bIsBoxed && Space.Area() == 0.0)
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
		 * What is wrong with a drawing that takes longer to be made than one may, at the shape that brings it past
		 * that.
		 */
		constexpr const TCHAR* TooMuchWork = TEXT("the drawing takes too long to be made ready up to here; simplify its paths or merge its shapes.");

		/**
		 * What is wrong with a drawing at a shape that has asked for too much: that its work is spent, or else what the
		 * step it was in says.
		 */
		const TCHAR* WhyAt(const FSvgWork& Work, const TCHAR* const Otherwise)
		{
			return Work.IsSpent() ? TooMuchWork : Otherwise;
		}

		/**
		 * How finely the paths of a shape are to be cut for its line and its surface to leave their curves by so much.
		 */
		FSvgFineness FinenessOf(const FSvgShape& Shape, const double Tolerance)
		{
			// The edge of a wide line leaves its curve by its own turn, not the middle's alone.
			const double Wide = Shape.Stroke.Kind == ESvgPaint::None ? 0.0 : 0.5 * Shape.Pen.Width * Shape.Matrix.Most();
			const double MostTurn = Wide > Tolerance ? 2.0 * FMath::Acos(FMath::Max(1.0 - Tolerance / Wide, 0.0)) : UE_DOUBLE_HALF_PI;

			return {.Tolerance = Tolerance, .MostTurn = MostTurn};
		}

		/**
		 * Whether a matrix leaves nothing of a surface: it draws it out to a line or a point, but for what the numbers
		 * are rounded by.
		 */
		bool IsFlat(const FSvgMatrix& Matrix)
		{
			return FMath::Abs(Matrix.Area()) <= 1e-14 * Matrix.Across.Size() * Matrix.Along.Size();
		}

		/**
		 * The paths of a shape as straight steps. Unset where a point lies too far out, or they take more than is left.
		 */
		TOptional<TArray<FSvgLine>> LinesOf(const FSvgShape& Shape, const double Tolerance, FSvgLineBudget& Left)
		{
			const FSvgFineness Fineness = FinenessOf(Shape, Tolerance);
			const FSvgFineness Coarsest = FinenessOf(Shape, Tolerances[UE_ARRAY_COUNT(Tolerances) - 1]);
			TArray<FSvgLine> Lines;

			for (const FSvgContour& Contour : Shape.Contours)
			{
				// A pen that is set down and lifted again leaves nothing.
				if (Contour.Curves.IsEmpty() && !Contour.bIsClosed)
				{
					continue;
				}

				TOptional<FSvgLine> Line = LineOf(Contour, Shape.Matrix, Fineness, Coarsest, Left);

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

			if (IsFlat(Shape.Matrix))
			{
				return {};
			}

			if (!Shape.Matrix.IsUsable())
			{
				const bool bIsSmall = FMath::Abs(Shape.Matrix.Area()) < 1.0;

				return Refused(Shape, bIsSmall ? TEXT("its transform makes it far too small to be drawn; give it a larger one, or remove the shape.") : TEXT("its transform makes it far too large or takes it far away; give it a smaller one."));
			}

			if (Shape.Stroke.Kind != ESvgPaint::None && !(0.5 * Shape.Pen.Width * Shape.Matrix.Most() <= SvgLimits::Farthest))
			{
				return Refused(Shape, TEXT("its line is far wider than the view box; give it a smaller stroke-width."));
			}

			const TOptional<TArray<FSvgLine>> Lines = LinesOf(Shape, Tolerance, Left);

			if (!Lines.IsSet())
			{
				return Refused(Shape, WhyAt(Left.Work, Left.IsSpent() ? TooManyPoints : TEXT("a point of it lies far outside the view box; cut it off near the view box.")));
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
					return Refused(Shape, WhyAt(Left.Work, TEXT("its paths have too many points or cross each other too often; simplify it.")));
				}

				if (!Pieces.GetValue().IsEmpty())
				{
					Fill.Pieces = MoveTemp(Pieces.GetValue());
					Parts.Parts.Add(MoveTemp(Fill));
					Parts.Shapes.Add(Index);
				}
			}

			if (Paint(Stroke.Part, Shape.Stroke, Shape, Lines.GetValue(), Parts.Stops))
			{
				TOptional<TArray<FSvgPiece>> Pieces = SvgStroke::PiecesOf(Lines.GetValue(), Shape.Matrix, Shape.Pen, SvgLimits::Segments, Left);

				if (!Pieces.IsSet())
				{
					return Refused(Shape, WhyAt(Left.Work, TEXT("its line has too many points or dashes; simplify it or make the dashes longer.")));
				}

				if (!Pieces.GetValue().IsEmpty())
				{
					const FSvgMatrix Pen = Shape.Matrix.Inverse();
					Stroke.Pieces = MoveTemp(Pieces.GetValue());
					Stroke.Wide = 0.5 * Shape.Pen.Width * FMath::Sqrt(FMath::Abs(Shape.Matrix.Area()));
					Stroke.Part.PenAcross = Perihelion::TextOf(Pen.Across);
					Stroke.Part.PenUp = Perihelion::TextOf(Pen.Along);
					Stroke.Part.HalfWidth = static_cast<float>(0.5 * Shape.Pen.Width);
					Stroke.Part.Cap = SvgStroke::JointOf(Shape.Pen.Cap);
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
		 * How many parts the groups that fade as one have, by the first part of each; of two that begin with one part
		 * both.
		 */
		TSet<TPair<int32, int32>> GroupedOf(const FSvgPicture& Picture, const TConstArrayView<int32> Shapes)
		{
			TArray<TPair<int32, int32>> Grouped;
			Grouped.Init({INDEX_NONE, 0}, Picture.Groups.Num());

			for (int32 Part = 0; Part < Shapes.Num(); ++Part)
			{
				for (int32 Group = Picture.Shapes[Shapes[Part]].Group; Group >= 0; Group = Picture.Groups[Group].Parent)
				{
					auto& [First, Count] = Grouped[Group];
					First = Count == 0 ? Part : First;
					++Count;
				}
			}

			return TSet<TPair<int32, int32>>(Grouped);
		}

		/**
		 * The names with the parts their elements have come to, in place of the shapes.
		 */
		TArray<FSvgName> NamesOf(const FSvgPicture& Picture, const TConstArrayView<int32> Shapes)
		{
			const TSet<TPair<int32, int32>> Grouped = GroupedOf(Picture, Shapes);
			TArray<FSvgName> Names;

			for (const FSvgName& Name : Picture.Names)
			{
				FSvgName Named{.Id = Name.Id};

				for (const int32 Shape : Shapes)
				{
					Named.First += Shape < Name.First ? 1 : 0;
					Named.Count += Shape >= Name.First && Shape < Name.First + Name.Count ? 1 : 0;
				}

				Named.bTakesSurface = Named.Count > 1 && !Grouped.Contains({Named.First, Named.Count});
				Names.Add(MoveTemp(Named));
			}

			return Names;
		}

		/**
		 * Makes a drawing of a picture, its curves cut so finely, out of what is left to its paths. Gives why not,
		 * where that is too much.
		 */
		TOptional<FSvgRefusal> Make(FSvgDrawing& Drawing, const FSvgPicture& Picture, const double Tolerance, FSvgLineBudget& Left)
		{
			FParts Parts;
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
				return Refused(Picture.Source, TEXT("nothing in it is painted; give a shape a fill or a stroke."));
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
				Drawing.Groups.Add({.Opacity = static_cast<float>(Group.Opacity), .Parent = Group.Parent, .Depth = Group.Depth, .Level = 1.0f});
			}

			if (Drawing.Groups.IsEmpty())
			{
				Drawing.Groups.Add({.Opacity = 1.0f, .Parent = -1, .Level = 1.0f});
			}

			if (Parts.Stops.IsEmpty())
			{
				Parts.Stops.AddDefaulted();
			}

			Drawing.Whole.HalfWidth = static_cast<float>(Picture.HalfWidth);
			Drawing.Stops = MoveTemp(Parts.Stops);
			Drawing.Names = NamesOf(Picture, Parts.Shapes);
			Drawing.bHasOneColor = HasOneColor(Drawing.Parts);
			const TOptional<int32> TooMuch = SvgGrid::Fill(Drawing, Parts.Parts, Left.Work);

			if (TooMuch.IsSet())
			{
				return Refused(Picture.Shapes[Parts.Shapes[TooMuch.GetValue()]], WhyAt(Left.Work, TEXT("too many edges or surfaces lie over each other here for the panels to draw; simplify it or merge what lies beneath it.")));
			}

			const TOptional<int32> TooLong = SvgField::Fill(Drawing, Parts.Parts, Left.Work);

			return TooLong.IsSet() ? Refused(Picture.Shapes[Parts.Shapes[TooLong.GetValue()]], TooMuchWork) : TOptional<FSvgRefusal>();
		}
	}

	TValueOrError<FSvgDrawing, FSvgRefusal> DrawingOf(const FSvgPicture& Picture)
	{
		FSvgWork Work;

		return DrawingOf(Picture, Work);
	}

	TValueOrError<FSvgDrawing, FSvgRefusal> DrawingOf(const FSvgPicture& Picture, FSvgWork& Work)
	{
		TOptional<FSvgRefusal> Refusal;

		for (const double Tolerance : Tolerances)
		{
			FSvgDrawing Drawing;
			FSvgLineBudget Left{.Work = Work};
			TOptional<FSvgRefusal> Theirs = Make(Drawing, Picture, Tolerance, Left);

			if (!Theirs.IsSet())
			{
				return MakeValue(MoveTemp(Drawing));
			}

			// A later try that the work does not last for has nothing to say that the first has not.
			if (!Refusal.IsSet() || !Work.IsSpent())
			{
				Refusal = MoveTemp(Theirs);
			}

			// What a coarser cut leaves as it is would be refused again.
			if (Left.Spare == 0 || Work.IsSpent())
			{
				break;
			}
		}

		return MakeError(MoveTemp(Refusal.GetValue()));
	}
}
