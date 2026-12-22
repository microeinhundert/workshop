#include "Tests/DesignSample.h"

#include "Misc/FileHelper.h"
#include "Misc/Paths.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace Perihelion::DesignSample
{
	namespace
	{
		/**
		 * The cells of each record, its name included.
		 */
		int32 CellCount(const FString& Record)
		{
			static const TMap<FString, int32> Counts = {
				{TEXT("rig"), 11},
				{TEXT("time"), 3},
				{TEXT("state"), 26},
				{TEXT("fixture"), 5},
				{TEXT("projector"), 8},
				{TEXT("beam"), 5},
			};
			const int32* const Count = Counts.Find(Record);

			return Count ? *Count : INDEX_NONE;
		}

		/**
		 * Reads one record's cells in order, each call the next ones; the record's length is checked before
		 * (`CellCount`).
		 */
		class FCells
		{
		public:
			/**
			 * Starts at the cell after the record's name; the cells have to outlive it.
			 */
			explicit FCells(const TArray<FString>& InCells) : Cells(InCells)
			{
			}

			/**
			 * The next cell as a number.
			 */
			double Number()
			{
				return FCString::Atod(*Cells[Next++]);
			}

			/**
			 * The next cell as a whole number.
			 */
			int32 Integer()
			{
				return FCString::Atoi(*Cells[Next++]);
			}

			/**
			 * The next cell as a flag, 0 for false.
			 */
			bool Flag()
			{
				return Integer() != 0;
			}

			/**
			 * The next three cells as a point or direction.
			 */
			FVector Vector()
			{
				const double X = Number();
				const double Y = Number();

				return FVector(X, Y, Number());
			}

			/**
			 * The next three cells as a linear colour.
			 */
			FLinearColor Color()
			{
				const FVector Channels = Vector();

				return FLinearColor(static_cast<float>(Channels.X), static_cast<float>(Channels.Y), static_cast<float>(Channels.Z));
			}

		private:
			/**
			 * The record's cells, its name first.
			 */
			const TArray<FString>& Cells;

			/**
			 * The cell the next call reads.
			 */
			int32 Next = 1;
		};

		/**
		 * Reads a `state` record.
		 */
		FStateRow ReadState(FCells& Cells)
		{
			FStateRow State;
			State.Seconds = Cells.Number();
			State.Beat = Cells.Number();
			State.Act = Cells.Integer();
			State.Phrase = Cells.Integer();
			State.Bar = Cells.Integer();
			State.CueLevel = Cells.Number();
			State.CueBeat = Cells.Number();
			State.Focus = Cells.Integer();
			State.Motif = Cells.Integer();
			State.BackdropLevel = Cells.Number();
			State.LaserCue = Cells.Integer();
			State.Gel = Cells.Color();
			State.Primary = Cells.Color();
			State.Secondary = Cells.Color();
			State.bAreFlamesRunning = Cells.Flag();
			State.FlameLevel = Cells.Number();
			State.bAreSparksRunning = Cells.Flag();
			State.JetMask = Cells.Integer();
			State.bAreBafflesFlownIn = Cells.Flag();

			return State;
		}

		/**
		 * Reads the whole file, or says which line it cannot read.
		 */
		TValueOrError<FSample, FString> Read()
		{
			const FString Path = FPaths::Combine(FPaths::ProjectDir(), TEXT("Source/Perihelion/Private/Tests/DesignSample.tsv"));
			TArray<FString> Lines;

			if (!FFileHelper::LoadFileToStringArray(Lines, *Path))
			{
				return MakeError(FString::Printf(TEXT("Cannot read the design sample %s."), *Path));
			}

			FSample Sample;

			for (int32 LineIndex = 0; LineIndex < Lines.Num(); ++LineIndex)
			{
				const FString& Line = Lines[LineIndex];

				if (Line.IsEmpty() || Line.StartsWith(TEXT("#")))
				{
					continue;
				}

				TArray<FString> Parts;
				Line.ParseIntoArray(Parts, TEXT("\t"), false);

				if (Parts.IsEmpty() || CellCount(Parts[0]) != Parts.Num() || (Parts[0] != TEXT("rig") && Parts[0] != TEXT("time") && Sample.Moments.IsEmpty()))
				{
					return MakeError(FString::Printf(TEXT("Cannot read line %d of the design sample %s: %s"), LineIndex + 1, *Path, *Line));
				}

				FCells Cells(Parts);
				const FString& Record = Parts[0];

				if (Record == TEXT("rig"))
				{
					FRigRow Row;
					Row.Index = Cells.Integer();
					Row.Group = Cells.Integer();
					Row.Cell = Cells.Number();
					Row.Position = Cells.Vector();
					Row.PlanX = Cells.Number();
					Row.Mounting = Cells.Integer();
					Row.Carrier = Cells.Integer();
					Row.CarrierIndex = Cells.Integer();
					Sample.Rig.Add(Row);
				}
				else if (Record == TEXT("time"))
				{
					FMoment& Moment = Sample.Moments.AddDefaulted_GetRef();
					Moment.Seconds = Cells.Number();
					Moment.bIsSolo = Cells.Flag();
				}
				else if (Record == TEXT("state"))
				{
					Sample.Moments.Last().State = ReadState(Cells);
				}
				else if (Record == TEXT("fixture"))
				{
					Cells.Integer();
					Sample.Moments.Last().HeadColors.Add(Cells.Color());
				}
				else if (Record == TEXT("projector"))
				{
					Cells.Integer();
					FProjectorRow Row;
					Row.Pair = Cells.Integer();
					Row.Side = Cells.Integer();
					Row.Level = Cells.Number();
					Row.Color = Cells.Color();
					Sample.Moments.Last().Projectors.Add(Row);
				}

				// The last record, a beam, is passed over: the stage's lasers draw figures of their own (`LaserBeams`).
			}

			return MakeValue(MoveTemp(Sample));
		}
	}

	const TValueOrError<FSample, FString>& Load()
	{
		static const TValueOrError<FSample, FString> Sample = Read();

		return Sample;
	}

	FDeviation::FDeviation(const TCHAR* InQuantity, const double InTolerance) : Quantity(InQuantity), Tolerance(InTolerance)
	{
	}

	void FDeviation::Add(const double Expected, const double Actual, const FString& Where)
	{
		const double Difference = FMath::Abs(Actual - Expected);
		++Comparisons;

		if (Difference > Largest || Comparisons == 1)
		{
			Largest = Difference;
			Worst = Where;
		}

		if (Difference > Tolerance || !FMath::IsFinite(Actual))
		{
			Failures.Add(FString::Printf(TEXT("%s: %s is %.6f, the design %.6f (off by %.6f)"), *Where, Quantity, Actual, Expected, Difference));
		}
	}

	void FDeviation::Add(const FLinearColor& Expected, const FLinearColor& Actual, const FString& Where)
	{
		Add(Expected.R, Actual.R, Where + TEXT(" red"));
		Add(Expected.G, Actual.G, Where + TEXT(" green"));
		Add(Expected.B, Actual.B, Where + TEXT(" blue"));
	}

	void FDeviation::Report(FAutomationTestBase& Test) const
	{
		for (int32 Index = 0; Index < FMath::Min(Failures.Num(), 5); ++Index)
		{
			Test.AddError(Failures[Index]);
		}

		if (Failures.Num() > 5)
		{
			Test.AddError(FString::Printf(TEXT("%s: %d more comparisons beyond %g."), Quantity, Failures.Num() - 5, Tolerance));
		}

		Test.AddInfo(FString::Printf(TEXT("%s: largest deviation %.6f of %d comparisons (tolerance %g), at %s."), Quantity, Largest, Comparisons, Tolerance, *Worst));
	}
}

#endif
