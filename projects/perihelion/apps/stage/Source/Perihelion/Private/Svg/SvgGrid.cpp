#include "Svg/SvgGrid.h"

#include "Svg/SvgCost.h"
#include "Svg/SvgLimits.h"
#include "Svg/SvgWinding.h"

namespace Perihelion::SvgGrid
{
	namespace
	{
		using namespace ScreenText;

		/**
		 * How many cells the grids have over the view box's height, the coarsest first. In any finer one a texel would
		 * have to look in several cells.
		 */
		constexpr int32 Finenesses[] = {32, 48, 64, 96, 128};

		/**
		 * The most cells a grid has.
		 */
		constexpr int32 MostCells = 160 * 1024;

		/**
		 * The most pieces all cells of a grid find together, near and far: what bounds the time a drawing takes to be
		 * sorted, whatever its text asks for.
		 */
		constexpr int32 MostFound = 2 * 1024 * 1024;

		/**
		 * The most parts all cells of a grid hold together: with `MostFound` what bounds the memory a drawing keeps.
		 */
		constexpr int32 MostEntries = 1024 * 1024;

		/**
		 * How far past its edges a cell holds every segment, in sides of it.
		 */
		constexpr double NearShare = 0.25;

		/**
		 * How many places across and up a cell are tried for one clear of the edges.
		 */
		constexpr int32 Tries = 5;

		/**
		 * How many columns beside such a place are tried for one clear of the edges' ends.
		 */
		constexpr int32 ColumnTries = 8;

		/**
		 * A piece of a part in one cell.
		 */
		struct FFound
		{
			/**
			 * The cell.
			 */
			int32 Cell = 0;

			/**
			 * The piece, by its place among the part's.
			 */
			int32 Piece = 0;

			/**
			 * Whether every point of the cell may read it, not just one that asks for an edge farther off.
			 */
			bool bIsNear = false;

			/**
			 * How far it is from the cell.
			 */
			double Distance = 0.0;
		};

		/**
		 * A part in one cell, before the cells are put in order.
		 */
		struct FPlaced
		{
			/**
			 * The cell.
			 */
			int32 Cell = 0;

			/**
			 * What the cell gets.
			 */
			FStageDrawingEntry Entry{};

			/**
			 * Whether the part covers the cell's middle, so that it is seen there without any edge.
			 */
			bool bIsWithin = false;
		};

		/**
		 * A segment that a cell holds for an outline and the glow alone.
		 */
		struct FFar
		{
			/**
			 * The cell.
			 */
			int32 Cell = 0;

			/**
			 * The part in the cell that has it, by its place among all.
			 */
			int32 Placed = 0;

			/**
			 * How far its ink is from the cell.
			 */
			double Distance = 0.0;
		};

		/**
		 * How far a point lies outside a square.
		 */
		double DistanceTo(const FVector2D& Low, const double Size, const FVector2D& Point)
		{
			return FVector2D(FMath::Max3(Low.X - Point.X, 0.0, Point.X - Low.X - Size), FMath::Max3(Low.Y - Point.Y, 0.0, Point.Y - Low.Y - Size)).Size();
		}

		/**
		 * How far a segment lies outside a square.
		 */
		double DistanceTo(const FVector2D& Low, const double Size, const FVector2D& From, const FVector2D& To)
		{
			const FVector2D Corners[] = {Low, Low + FVector2D(Size, 0.0), Low + FVector2D(0.0, Size), Low + FVector2D(Size, Size)};
			const FVector2D Way = To - From;
			double Nearest = FMath::Min(DistanceTo(Low, Size, From), DistanceTo(Low, Size, To));
			int32 OnLeft = 0;

			for (const FVector2D& Corner : Corners)
			{
				Nearest = FMath::Min(Nearest, FSvgNearest(Corner, From, To).Distance);
				OnLeft += LeftOf(Way, Corner - From) > 0.0 ? 1 : 0;
			}

			// A segment passes through the square where its line parts the corners and it reaches over the square both
			// ways.
			const bool bIsParted = OnLeft != 0 && OnLeft != 4;
			const bool bIsOver = FMath::Max(From.X, To.X) >= Low.X && FMath::Min(From.X, To.X) <= Low.X + Size && FMath::Max(From.Y, To.Y) >= Low.Y && FMath::Min(From.Y, To.Y) <= Low.Y + Size;

			return bIsParted && bIsOver ? 0.0 : Nearest;
		}

		/**
		 * A grid of so many cells over the view box's height.
		 */
		FSvgRaster RasterOf(const double HalfWidth, const int32 Fineness)
		{
			FSvgRaster Raster{.Size = 2.0 / Fineness};
			Raster.Across = FMath::CeilToInt32(2.0 * (HalfWidth + Reach) / Raster.Size);
			Raster.Up = FMath::CeilToInt32(2.0 * (1.0 + Reach) / Raster.Size);
			Raster.Corner = FVector2D(-0.5 * Raster.Across * Raster.Size, -0.5 * Raster.Up * Raster.Size);

			return Raster;
		}

		/**
		 * The column or row a place lies in, given in sides of a cell from the grid's edge. One outside the grid gives
		 * the first beyond it, however far off it is.
		 */
		int32 CellAt(const double Place, const int32 Count)
		{
			return FMath::FloorToInt32(FMath::Clamp(Place, -1.0, static_cast<double>(Count)));
		}

		/**
		 * The columns of a row that a segment comes within a distance of: the first and the last.
		 */
		TPair<int32, int32> ColumnsOf(const FSvgRaster& Raster, const int32 Row, const FVector2D& From, const FVector2D& To, const double Far)
		{
			const double Low = Raster.Corner.Y + Row * Raster.Size - Far;
			const double High = Low + Raster.Size + 2.0 * Far;
			const double Rise = To.Y - From.Y;
			// The stretch of the segment that runs within the distance of the row.
			double Start = 0.0;
			double End = 1.0;

			if (Rise != 0.0)
			{
				const double AtLow = FMath::Clamp((Low - From.Y) / Rise, 0.0, 1.0);
				const double AtHigh = FMath::Clamp((High - From.Y) / Rise, 0.0, 1.0);
				Start = FMath::Min(AtLow, AtHigh);
				End = FMath::Max(AtLow, AtHigh);
			}

			const double First = FMath::Lerp(From.X, To.X, Start);
			const double Last = FMath::Lerp(From.X, To.X, End);

			return {FMath::Max(CellAt((FMath::Min(First, Last) - Far - Raster.Corner.X) / Raster.Size, Raster.Across), 0), FMath::Min(CellAt((FMath::Max(First, Last) + Far - Raster.Corner.X) / Raster.Size, Raster.Across), Raster.Across - 1)};
		}

		/**
		 * How many steps a piece of a part takes.
		 */
		int32 StepsOf(const FSvgPart& Part)
		{
			return Part.Part.Kind == StageDrawingStroke ? SvgCost::LineSteps : SvgCost::EdgeSteps;
		}

		/**
		 * Whether one piece in a cell comes before another: by the cells, the near ones first, those farther off by how
		 * far they are.
		 */
		bool IsBefore(const FFound& First, const FFound& Second)
		{
			if (First.Cell != Second.Cell)
			{
				return First.Cell < Second.Cell;
			}

			if (First.bIsNear != Second.bIsNear)
			{
				return First.bIsNear;
			}

			return First.bIsNear || First.Distance == Second.Distance ? First.Piece < Second.Piece : First.Distance < Second.Distance;
		}

		/**
		 * How many rounds it takes to put so many things in order.
		 */
		int64 SortingOf(const int32 Count)
		{
			return static_cast<int64>(Count) * FMath::CeilLogTwo(FMath::Max(Count, 1));
		}

		/**
		 * How far from a cell a piece is still held by it.
		 */
		struct FReaches
		{
			/**
			 * By every point of it.
			 */
			double Near = 0.0;

			/**
			 * At all.
			 */
			double Far = 0.0;
		};

		/**
		 * How far from a cell a piece of a part is still held by it, where a texel sees so far past the cell's edges.
		 */
		FReaches ReachesOf(const FSvgPart& Part, const FSvgPiece& Piece, const double Near)
		{
			const bool bIsStroke = Part.Part.Kind == StageDrawingStroke;
			// A line is drawn at least a texel wide, which is less than twice as far as a texel sees.
			const double NearReach = bIsStroke ? Piece.Reach + 2.0 * Near : Near;

			return {.Near = NearReach, .Far = FMath::Max(NearReach, (bIsStroke ? Part.Wide : 0.0) + Reach)};
		}

		/**
		 * The cells a part's pieces come near, in the order of the cells, the near pieces of each first.
		 * Unset as soon as a cell would take more than the limits, of which `StepsIn` is what it takes already, all
		 * together find more than `Most`, or the work is spent.
		 */
		TOptional<TArray<FFound>> FoundOf(const FSvgPart& Part, const FSvgRaster& Raster, TArray<int32> StepsIn, const int32 Most, FSvgWork& Work)
		{
			const double Near = NearShare * Raster.Size;
			const int32 MostSteps = SvgCost::MostIn(Near);
			TArray<FFound> Found;

			for (int32 Index = 0; Index < Part.Pieces.Num(); ++Index)
			{
				const FVector2D From = PointOf(Part.Pieces[Index].Segment.From);
				const FVector2D To = PointOf(Part.Pieces[Index].Segment.To);
				const auto [NearReach, Far] = ReachesOf(Part, Part.Pieces[Index], Near);
				const int32 FirstRow = FMath::Max(CellAt((FMath::Min(From.Y, To.Y) - Far - Raster.Corner.Y) / Raster.Size, Raster.Up), 0);
				const int32 LastRow = FMath::Min(CellAt((FMath::Max(From.Y, To.Y) + Far - Raster.Corner.Y) / Raster.Size, Raster.Up), Raster.Up - 1);

				for (int32 Row = FirstRow; Row <= LastRow; ++Row)
				{
					const auto [FirstColumn, LastColumn] = ColumnsOf(Raster, Row, From, To, Far);

					if (!Work.Take(1 + FMath::Max(LastColumn - FirstColumn + 1, 0)))
					{
						return {};
					}

					for (int32 Column = FirstColumn; Column <= LastColumn; ++Column)
					{
						const int32 Cell = Row * Raster.Across + Column;
						const double Distance = DistanceTo(Raster.LowOf(Cell), Raster.Size, From, To);

						if (Distance > Far)
						{
							continue;
						}

						const bool bIsNear = Distance <= NearReach;
						StepsIn[Cell] += bIsNear ? StepsOf(Part) : 0;
						Found.Add({.Cell = Cell, .Piece = Index, .bIsNear = bIsNear, .Distance = Distance});

						if (StepsIn[Cell] > MostSteps || Found.Num() > Most)
						{
							return {};
						}
					}
				}
			}

			if (!Work.Take(SortingOf(Found.Num())))
			{
				return {};
			}

			Found.Sort(IsBefore);

			return Found;
		}

		/**
		 * A place beside another, at most so far across from it, whose column is clear of the ends of a part's pieces:
		 * a texel counts the edges it crosses along that column and tells by it which side of an end it passes on.
		 */
		FVector2D ClearOfEnds(const FVector2D& Place, const double Most, const FSvgPart& Part, const TConstArrayView<FFound> Near)
		{
			FVector2D Clearest = Place;
			double Best = -1.0;

			for (int32 Try = 0; Try < ColumnTries; ++Try)
			{
				const FVector2D Moved = FVector2D(FVector2f(Place + FVector2D(Most * Try / ColumnTries, 0.0)));
				double Distance = UE_DOUBLE_BIG_NUMBER;

				for (const FFound& Found : Near)
				{
					const FStageDrawingSegment& Segment = Part.Pieces[Found.Piece].Segment;
					Distance = FMath::Min3(Distance, FMath::Abs(Segment.From.x - Moved.X), FMath::Abs(Segment.To.x - Moved.X));
				}

				if (Distance > Best)
				{
					Best = Distance;
					Clearest = Moved;
				}
			}

			return Clearest;
		}

		/**
		 * Gives an entry its reference: the place of its cell that is farthest from the edges, with the winding round
		 * it. It comes with the winding round the cell's middle.
		 */
		void Refer(FStageDrawingEntry& Entry, const FVector2D& Low, const FVector2D& Middle, const double Size, const FSvgPart& Part, const TConstArrayView<FFound> Near)
		{
			FVector2D Clearest = Middle;
			double Most = -1.0;

			for (int32 Try = 0; Try < Tries * Tries && !Near.IsEmpty(); ++Try)
			{
				const int32 Row = Try / Tries;
				const FVector2D Place = FVector2D(FVector2f(Low + Size / Tries * FVector2D(Try % Tries + 0.5, Row + 0.5)));
				double Distance = UE_DOUBLE_BIG_NUMBER;

				for (const FFound& Found : Near)
				{
					const FStageDrawingSegment& Segment = Part.Pieces[Found.Piece].Segment;
					Distance = FMath::Min(Distance, FSvgNearest(Place, PointOf(Segment.From), PointOf(Segment.To)).Distance);
				}

				if (Distance > Most)
				{
					Most = Distance;
					Clearest = Place;
				}
			}

			if (!Near.IsEmpty())
			{
				Clearest = ClearOfEnds(Clearest, FMath::Min(0.5 * Most, 0.5 * Size / Tries), Part, Near);
			}

			for (const FFound& Found : Near)
			{
				Entry.Winding += TurnBetween(Middle, Clearest, Part.Pieces[Found.Piece]);
			}

			Entry.Reference = TextOf(Clearest);
		}

		/**
		 * What the cells of one grid hold, part after part.
		 */
		struct FHeld
		{
			/**
			 * The parts in the cells.
			 */
			TArray<FPlaced> Entries;

			/**
			 * The segments of each, by their places in the drawing.
			 */
			TArray<int32> Segments;

			/**
			 * The segments that only an outline and the glow read.
			 */
			TArray<FFar> Fars;

			/**
			 * How many of those each cell has found.
			 */
			TArray<int32> FarIn;

			/**
			 * How many steps each cell takes.
			 */
			TArray<int32> StepsIn;

			/**
			 * The innermost group round the last part of each cell, none where that stands in none.
			 */
			TArray<int32> GroupIn;

			/**
			 * How many pieces all cells have found.
			 */
			int32 Found = 0;
		};

		/**
		 * The pieces of a part that one cell found.
		 */
		struct FRun
		{
			/**
			 * How many they are.
			 */
			int32 Count = 0;

			/**
			 * How many of them are near.
			 */
			int32 NearCount = 0;

			/**
			 * How far the nearest is, at most as far as the cells reach.
			 */
			double Distance = Reach;
		};

		/**
		 * The pieces of a cell, which stand together from a place on.
		 */
		FRun RunOf(const TArray<FFound>& Found, const int32 First, const int32 Cell)
		{
			FRun Run;

			for (int32 Place = First; Place < Found.Num() && Found[Place].Cell == Cell; ++Place)
			{
				++Run.Count;
				Run.NearCount += Found[Place].bIsNear ? 1 : 0;
				Run.Distance = FMath::Min(Run.Distance, Found[Place].Distance);
			}

			return Run;
		}

		/**
		 * Gives the part that is placed next the segments one cell found of it, those far off with what an outline and
		 * the glow choose among them by.
		 */
		void Hold(FHeld& Held, const FSvgPart& Part, const int32 FirstPiece, const TConstArrayView<FFound> Finds)
		{
			const double Wide = Part.Part.Kind == StageDrawingStroke ? Part.Wide : 0.0;

			for (const FFound& Found : Finds)
			{
				Held.Segments.Add(FirstPiece + Found.Piece);

				if (!Found.bIsNear)
				{
					Held.Fars.Add({.Cell = Found.Cell, .Placed = Held.Entries.Num(), .Distance = Found.Distance - Wide});
				}
			}
		}

		/**
		 * How many groups stand round one, itself included, and not round another. Either may be none.
		 */
		int32 GroupsBetween(const TConstArrayView<FStageDrawingGroup> Groups, const int32 Group, const int32 Other)
		{
			int32 Inner = Group;
			int32 Outer = Other;
			int32 Count = 0;

			while (Inner != Outer && Inner >= 0)
			{
				// The deeper of the two steps out, until they meet or the first stands in no more.
				if (Outer >= 0 && Groups[Outer].Depth > Groups[Inner].Depth)
				{
					Outer = Groups[Outer].Parent;
				}
				else
				{
					Inner = Groups[Inner].Parent;
					++Count;
				}
			}

			return Count;
		}

		/**
		 * Puts a part into the cells it is seen in. False where one comes to hold more than the limits, or the work is
		 * spent.
		 */
		bool Place(FHeld& Held, const FSvgRaster& Raster, const TConstArrayView<FStageDrawingGroup> Groups, const FSvgPart& Part, const int32 Index, const int32 FirstPiece, FSvgWork& Work)
		{
			const bool bIsStroke = Part.Part.Kind == StageDrawingStroke;
			const TOptional<TArray<FFound>> Finds = FoundOf(Part, Raster, Held.StepsIn, MostFound - Held.Found, Work);

			// Each cell is looked at, and each piece may wind round the cells of every row.
			if (!Finds.IsSet() || !Work.Take(Raster.Count() + static_cast<int64>(bIsStroke ? 0 : Part.Pieces.Num()) * Raster.Up))
			{
				return false;
			}

			const TArray<FFound>& Found = Finds.GetValue();
			Held.Found += Found.Num();
			const TArray<int32> Windings = bIsStroke ? TArray<int32>() : WindingsOf(Part, Raster);
			const int32 MostSteps = SvgCost::MostIn(NearShare * Raster.Size);
			int32 Next = 0;

			for (int32 Cell = 0; Cell < Raster.Count(); ++Cell)
			{
				const int32 First = Next;
				const FRun Run = RunOf(Found, First, Cell);
				const int32 NearCount = Run.NearCount;
				Next += Run.Count;
				const int32 Winding = bIsStroke ? 0 : Windings[Cell];
				const bool bIsWithin = !bIsStroke && IsWithin(Winding, Part.Part.Kind == StageDrawingFillEvenOdd);

				if (Run.Count == 0 && !bIsWithin)
				{
					continue;
				}

				FPlaced Placed{.Cell = Cell, .Entry = {.Part = Index, .FirstSegment = Held.Segments.Num(), .NearCount = NearCount, .ReachCount = Run.Count, .Winding = Winding, .Distance = static_cast<float>(Run.Distance)}, .bIsWithin = bIsWithin};

				if (!bIsStroke)
				{
					Refer(Placed.Entry, Raster.LowOf(Cell), Raster.MiddleOf(Cell), Raster.Size, Part, TConstArrayView<FFound>(Found).Mid(First, NearCount));
				}

				Hold(Held, Part, FirstPiece, TConstArrayView<FFound>(Found).Mid(First, Run.Count));
				Held.Entries.Add(Placed);
				Held.FarIn[Cell] += Run.Count - NearCount;
				Held.StepsIn[Cell] += StepsOf(Part) * NearCount + (NearCount > 0 || bIsWithin ? SvgCost::PartSteps : 0) + SvgCost::FadeSteps * GroupsBetween(Groups, Part.Part.Group, Held.GroupIn[Cell]);
				Held.GroupIn[Cell] = Part.Part.Group;

				// Each near edge is held against every place that is tried for the reference.
				const int32 Tried = bIsStroke ? 0 : (Tries * Tries + ColumnTries) * NearCount;

				if (!Work.Take(Tried) || Held.StepsIn[Cell] > MostSteps || Held.Entries.Num() > MostEntries)
				{
					return false;
				}
			}

			return true;
		}

		/**
		 * Leaves every cell that has found more segments for an outline and the glow than it may hold the nearest of
		 * them, whichever parts they belong to: a dense part does not take the place of another's nearer edge.
		 */
		void Deal(FHeld& Held)
		{
			TArray<FFar> Crowded;

			for (const FFar& Far : Held.Fars)
			{
				if (Held.FarIn[Far.Cell] > SvgLimits::FarSegmentsInCell)
				{
					Crowded.Add(Far);
				}
			}

			Crowded.Sort([](const FFar& First, const FFar& Second) {
				if (First.Cell != Second.Cell)
				{
					return First.Cell < Second.Cell;
				}

				return First.Distance == Second.Distance ? First.Placed < Second.Placed : First.Distance < Second.Distance;
			});
			int32 First = 0;

			for (int32 Index = 0; Index < Crowded.Num(); ++Index)
			{
				First = Crowded[Index].Cell == Crowded[First].Cell ? First : Index;

				// Those of a part stand by their distance too, so the ones it loses are its last.
				Held.Entries[Crowded[Index].Placed].Entry.ReachCount -= Index - First >= SvgLimits::FarSegmentsInCell ? 1 : 0;
			}
		}

		/**
		 * The most elements with an `id` that one cell of a drawing shows and that a layer has drawn by themselves to
		 * fade them.
		 */
		int32 FadesInCellOf(const FSvgDrawing& Drawing)
		{
			// The first part of each such element round a part.
			TArray<TArray<int32>> Around;
			Around.SetNum(Drawing.Parts.Num());

			for (const FSvgName& Name : Drawing.Names)
			{
				for (int32 Part = Name.First; Name.bTakesSurface && Part < Name.First + Name.Count; ++Part)
				{
					Around[Part].Add(Name.First);
				}
			}

			int32 Most = 0;

			for (const FStageDrawingCell& Cell : Drawing.Cells)
			{
				int32 Count = 0;
				int32 Before = INDEX_NONE;

				// One that begins no later than the part before holds that part too, and is counted.
				for (const FStageDrawingEntry& Entry : TConstArrayView<FStageDrawingEntry>(Drawing.Entries).Mid(Cell.FirstEntry, Cell.EntryCount))
				{
					for (const int32 First : Around[Entry.Part])
					{
						Count += First > Before ? 1 : 0;
					}

					Before = Entry.Part;
				}

				Most = FMath::Max(Most, Count);
			}

			return Most;
		}

		/**
		 * Gives a drawing a grid with what its cells hold, in the order of the cells and in each as it is painted.
		 */
		void Take(FSvgDrawing& Drawing, const FSvgRaster& Raster, const FHeld& Held)
		{
			// Before the cells know where their parts begin, each counts them.
			Drawing.Cells.Init({.FirstEntry = 0, .EntryCount = 0}, Raster.Count());
			Drawing.CellSegments.Reset();
			TArray<int32> EdgesIn;
			TArray<int32> SegmentsIn;
			EdgesIn.Init(0, Raster.Count());
			SegmentsIn.Init(0, Raster.Count());
			int32 First = 0;

			/**
			 * Whether anything of a part is left in its cell.
			 */
			const auto IsHeld = [](const FPlaced& Placed) {
				return Placed.Entry.ReachCount > 0 || Placed.bIsWithin;
			};

			for (const FPlaced& Placed : Held.Entries)
			{
				Drawing.Cells[Placed.Cell].EntryCount += IsHeld(Placed) ? 1 : 0;
			}

			for (FStageDrawingCell& Cell : Drawing.Cells)
			{
				Cell.FirstEntry = First;
				First += Cell.EntryCount;
				Cell.EntryCount = 0;
			}

			Drawing.Entries.SetNum(First);

			for (const FPlaced& Placed : Held.Entries)
			{
				if (!IsHeld(Placed))
				{
					continue;
				}

				FStageDrawingCell& Cell = Drawing.Cells[Placed.Cell];
				FStageDrawingEntry& Entry = Drawing.Entries[Cell.FirstEntry + Cell.EntryCount];
				Entry = Placed.Entry;
				Entry.FirstSegment = Drawing.CellSegments.Num();
				++Cell.EntryCount;
				Drawing.CellSegments.Append(TConstArrayView<int32>(Held.Segments).Mid(Placed.Entry.FirstSegment, Entry.ReachCount));
				EdgesIn[Placed.Cell] += Drawing.Parts[Entry.Part].Kind == StageDrawingStroke ? 0 : Entry.ReachCount;
				SegmentsIn[Placed.Cell] += Entry.ReachCount;
			}

			// The desk keeps the drawing for as long as it is stored.
			Drawing.CellSegments.Shrink();

			Drawing.Whole.GridCorner = TextOf(Raster.Corner);
			Drawing.Whole.CellsAcross = Raster.Across;
			Drawing.Whole.CellsUp = Raster.Up;
			Drawing.Whole.CellSize = static_cast<float>(Raster.Size);
			Drawing.Whole.Near = static_cast<float>(NearShare * Raster.Size);
			Drawing.Whole.Reach = static_cast<float>(Reach);
			Drawing.Cost = {.Segments = Drawing.Segments.Num(), .StepsInCell = FMath::Max(Held.StepsIn), .EdgesInReach = FMath::Max(EdgesIn), .SegmentsInReach = FMath::Max(SegmentsIn), .FadesInCell = FadesInCellOf(Drawing)};
		}
	}

	TOptional<int32> Fill(FSvgDrawing& Drawing, const TConstArrayView<FSvgPart> Parts, FSvgWork& Work)
	{
		int32 TooMuch = 0;

		for (const int32 Fineness : Finenesses)
		{
			const FSvgRaster Raster = RasterOf(Drawing.Whole.HalfWidth, Fineness);

			if (Raster.Count() > MostCells)
			{
				break;
			}

			FHeld Held;
			Held.StepsIn.Init(0, Raster.Count());
			Held.FarIn.Init(0, Raster.Count());
			Held.GroupIn.Init(INDEX_NONE, Raster.Count());
			int32 Placed = 0;
			int32 First = 0;

			while (Placed < Parts.Num() && Place(Held, Raster, Drawing.Groups, Parts[Placed], Placed, First, Work))
			{
				First += Parts[Placed].Pieces.Num();
				++Placed;
			}

			if (Placed == Parts.Num() && Work.Take(SortingOf(Held.Fars.Num()) + Held.Found))
			{
				Deal(Held);
				Take(Drawing, Raster, Held);

				return {};
			}

			TooMuch = FMath::Min(Placed, Parts.Num() - 1);

			if (Work.IsSpent())
			{
				break;
			}
		}

		return TooMuch;
	}
}
