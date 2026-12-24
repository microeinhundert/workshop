#include "Light/SmokeLobes.h"

#include "Async/ParallelFor.h"

namespace Perihelion::SmokeLobes
{
	namespace
	{
		/**
		 * How many sizes of dome there are, each half as large as the one before.
		 */
		constexpr int32 Sizes = 3;

		/**
		 * The share of the height each size holds.
		 */
		constexpr double Shares[Sizes] = {0.58, 0.28, 0.14};

		/**
		 * The seed that picks this block's domes among all of their kind.
		 */
		constexpr uint32 Seed = 2750;

		/**
		 * The lattice's cell a cell stands for, where the lattice repeats every `Period` cells.
		 */
		int32 Wrapped(const int32 Cell, const int32 Period)
		{
			return (Cell % Period + Period) % Period;
		}

		/**
		 * Where in its cell the middle of a cell's dome lies, 0 to 1 along each axis.
		 */
		FVector MiddleIn(const FIntVector& Cell, const int32 Period, const uint32 Size)
		{
			const FIntVector Within(Wrapped(Cell.X, Period), Wrapped(Cell.Y, Period), Wrapped(Cell.Z, Period));
			uint32 Mixed = HashCombine(HashCombine(HashCombine(Seed + Size, static_cast<uint32>(Within.X)), static_cast<uint32>(Within.Y)), static_cast<uint32>(Within.Z));
			FVector Middle;

			for (int32 Axis = 0; Axis < 3; ++Axis)
			{
				Mixed = HashCombine(Mixed, static_cast<uint32>(Axis) + 17U);
				Middle[Axis] = (Mixed >> 8U) / static_cast<double>(1 << 24);
			}

			return Middle;
		}

		/**
		 * The height of one size of dome at a point of the unit cube, `Period` cells along each side: highest over a
		 * dome's middle, lowest where the nearest is far.
		 */
		double DomesAt(const FVector& Point, const int32 Period, const uint32 Size)
		{
			const FVector Scaled = Point * Period;
			const FIntVector Cell(FMath::FloorToInt32(Scaled.X), FMath::FloorToInt32(Scaled.Y), FMath::FloorToInt32(Scaled.Z));
			double Nearest = 4.0;

			for (int32 Beside = 0; Beside < 27; ++Beside)
			{
				const FIntVector Other = Cell + FIntVector(Beside % 3 - 1, Beside / 3 % 3 - 1, Beside / 9 - 1);
				Nearest = FMath::Min(Nearest, FVector::DistSquared(FVector(Other) + MiddleIn(Other, Period, Size), Scaled));
			}

			return FMath::Clamp(1.25 - 1.35 * FMath::Sqrt(Nearest), 0.0, 1.0);
		}
	}

	TArray<float> Build(const int32 Size)
	{
		TArray<float> Heights;
		Heights.SetNumUninitialized(Size * Size * Size);

		// Each slice writes only its own voxels, so the block does not depend on the order they run in.
		ParallelFor(Size, [&Heights, Size](const int32 Z) {
			for (int32 Y = 0; Y < Size; ++Y)
			{
				for (int32 X = 0; X < Size; ++X)
				{
					const FVector Point = (FVector(X, Y, Z) + FVector(0.5)) / Size;
					double Height = 0.0;

					for (int32 Octave = 0; Octave < Sizes; ++Octave)
					{
						Height += Shares[Octave] * DomesAt(Point, Domes << Octave, Octave);
					}

					Heights[(Z * Size + Y) * Size + X] = static_cast<float>(Height);
				}
			}
		});

		return Heights;
	}
}
