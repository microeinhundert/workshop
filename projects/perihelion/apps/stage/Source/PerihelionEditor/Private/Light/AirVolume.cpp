#include "Light/AirVolume.h"

#include "Async/ParallelFor.h"

namespace Perihelion::AirVolume
{
	namespace
	{
		/**
		 * A size of swirl that folds the fog.
		 */
		struct FFold
		{
			/**
			 * How many of the swirls lie along the block.
			 */
			int32 Swirls = 2;

			/**
			 * How far a swirl carries the fog, as a share of the block.
			 */
			double Reach = 0.1;
		};

		/**
		 * The folds, from the widest to the finest. They, the clouds and the density's shape are estimates, judged on
		 * beams drawn through the block: the light in them strays from its trend, at each size of fold, about as far as
		 * in a photograph of a moving head in dense fog.
		 */
		constexpr FFold Folds[] = {{.Swirls = 2, .Reach = 0.3}, {.Swirls = 3, .Reach = 0.2}, {.Swirls = 6, .Reach = 0.07}};

		/**
		 * How many steps a point takes along each size of swirl.
		 */
		constexpr int32 FoldSteps = 12;

		/**
		 * How many of the clouds the folds carry lie along the block.
		 */
		constexpr int32 Clouds = 2;

		/**
		 * How many octaves the clouds have: the clouds themselves and the smaller ones in them.
		 */
		constexpr int32 CloudOctaves = 3;

		/**
		 * The noise's value at which a cloud is at its densest, and its emptiest at the same below 0.
		 */
		constexpr double CloudReach = 0.55;

		/**
		 * How much sharper than the noise the clouds stand out, as a power.
		 */
		constexpr double Sharpness = 2.4;

		/**
		 * The fog that is left in the hollows, over the densest.
		 */
		constexpr double Least = 0.04;

		/**
		 * The seed of the clouds' noise, which picks this block's clouds among all of their kind.
		 */
		constexpr int32 CloudSeed = 286;

		/**
		 * The seed of the swirls' noise, which picks how this block is folded.
		 */
		constexpr int32 SwirlSeed = 6;

		/**
		 * The swirl that is written beside the density: the second size, wide enough to carry the finer fog's sheets.
		 */
		constexpr int32 WrittenFold = 1;

		/**
		 * What a noise is at a point.
		 */
		struct FNoise
		{
			/**
			 * The noise's value, about -1 to 1.
			 */
			double Value = 0.0;

			/**
			 * How fast the value rises along each axis, over a cell of the noise's lattice.
			 */
			FVector Slope = FVector::ZeroVector;
		};

		/**
		 * The noise's blend from one lattice point to the next, 0 to 1 over a cell, with no kink at either end.
		 */
		double Eased(const double T)
		{
			return T * T * T * (T * (T * 6.0 - 15.0) + 10.0);
		}

		/**
		 * How fast that blend rises.
		 */
		double EasedSlope(const double T)
		{
			return 30.0 * T * T * (T - 1.0) * (T - 1.0);
		}

		/**
		 * The lattice's cell a cell stands for, where the lattice repeats every `Period` cells.
		 */
		int32 Wrapped(const int32 Cell, const int32 Period)
		{
			return (Cell % Period + Period) % Period;
		}

		/**
		 * What a corner of a cell weighs along an axis: the blend on the cell's far side, and the rest on its near one.
		 */
		double ShareOf(const int32 Side, const double Weight)
		{
			return Side == 1 ? Weight : 1.0 - Weight;
		}

		/**
		 * How fast that weight rises along the axis.
		 */
		double SlopeOf(const int32 Side, const double Slope)
		{
			return Side == 1 ? Slope : -Slope;
		}

		/**
		 * A hash of a lattice point and a seed.
		 */
		uint32 Hash(const FIntVector& Point, const int32 Seed)
		{
			uint32 Mixed = static_cast<uint32>(Point.X) * 374761393u + static_cast<uint32>(Point.Y) * 668265263u + static_cast<uint32>(Point.Z) * 1274126177u + static_cast<uint32>(Seed) * 974711u;
			Mixed = (Mixed ^ (Mixed >> 13u)) * 1103515245u;
			return Mixed ^ (Mixed >> 16u);
		}

		/**
		 * Gradient noise that repeats over the unit cube (Perlin, 2002), `Period` cells along each side.
		 */
		FNoise NoiseAt(const FVector& Point, const int32 Period, const int32 Seed)
		{
			static const FIntVector Gradients[] = {{1, 1, 0}, {-1, 1, 0}, {1, -1, 0}, {-1, -1, 0}, {1, 0, 1}, {-1, 0, 1}, {1, 0, -1}, {-1, 0, -1}, {0, 1, 1}, {0, -1, 1}, {0, 1, -1}, {0, -1, -1}, {1, 1, 0}, {-1, 1, 0}, {0, -1, 1}, {0, -1, -1}};

			const FVector Scaled = Point * Period;
			const FIntVector Cell(FMath::FloorToInt32(Scaled.X), FMath::FloorToInt32(Scaled.Y), FMath::FloorToInt32(Scaled.Z));
			const FVector Within = Scaled - FVector(Cell);
			const FVector Weight(Eased(Within.X), Eased(Within.Y), Eased(Within.Z));
			const FVector WeightSlope(EasedSlope(Within.X), EasedSlope(Within.Y), EasedSlope(Within.Z));
			FNoise Noise;

			for (int32 Corner = 0; Corner < 8; ++Corner)
			{
				const FIntVector Side(Corner % 2, Corner / 2 % 2, Corner / 4);
				const FVector Gradient(Gradients[Hash(FIntVector(Wrapped(Cell.X + Side.X, Period), Wrapped(Cell.Y + Side.Y, Period), Wrapped(Cell.Z + Side.Z, Period)), Seed) % UE_ARRAY_COUNT(Gradients)]);
				const double Ramp = Gradient | (Within - FVector(Side));
				const FVector Share(ShareOf(Side.X, Weight.X), ShareOf(Side.Y, Weight.Y), ShareOf(Side.Z, Weight.Z));
				const FVector ShareSlope(SlopeOf(Side.X, WeightSlope.X), SlopeOf(Side.Y, WeightSlope.Y), SlopeOf(Side.Z, WeightSlope.Z));
				const double All = Share.X * Share.Y * Share.Z;

				Noise.Value += Ramp * All;
				Noise.Slope += Gradient * All + Ramp * FVector(ShareSlope.X * Share.Y * Share.Z, Share.X * ShareSlope.Y * Share.Z, Share.X * Share.Y * ShareSlope.Z);
			}

			return Noise;
		}

		/**
		 * The way a size of swirl carries a point: the curl of three noises, which neither gathers nor thins what it
		 * carries, as air does not.
		 */
		FVector SwirlAt(const FVector& Point, const int32 Fold)
		{
			const int32 Seed = 7 * Fold + SwirlSeed;
			const FVector First = NoiseAt(Point, Folds[Fold].Swirls, Seed + 1).Slope;
			const FVector Second = NoiseAt(Point, Folds[Fold].Swirls, Seed + 2).Slope;
			const FVector Third = NoiseAt(Point, Folds[Fold].Swirls, Seed + 3).Slope;
			return FVector(Third.Y - Second.Z, First.Z - Third.X, Second.X - First.Y);
		}

		/**
		 * How dense the clouds are at a point, before the block's mean is taken out.
		 */
		double CloudAt(const FVector& Point)
		{
			double Sum = 0.0;
			double Weight = 1.0;
			int32 Period = Clouds;

			for (int32 Octave = 0; Octave < CloudOctaves; ++Octave)
			{
				Sum += Weight * NoiseAt(Point, Period, CloudSeed + Octave).Value;
				Weight *= 0.5;
				Period *= 2;
			}

			return Least + FMath::Pow(0.5 + 0.5 * FMath::Clamp(Sum / CloudReach, -1.0, 1.0), Sharpness);
		}

		/**
		 * The air at a point of the unit cube: the clouds where the folds bring the point from.
		 */
		FAir AirAt(const FVector& Point)
		{
			FVector From = Point;

			for (int32 Fold = 0; Fold < UE_ARRAY_COUNT(Folds); ++Fold)
			{
				for (int32 Step = 0; Step < FoldSteps; ++Step)
				{
					From += Folds[Fold].Reach / FoldSteps * SwirlAt(From, Fold);
				}
			}

			// A swirl's speed stays under 2 but for a few points, which the clamp holds.
			const FVector Swirl = 0.5 * SwirlAt(Point, WrittenFold);
			return {.Density = static_cast<float>(CloudAt(From)), .Swirl = FVector3f(Swirl.BoundToCube(1.0))};
		}
	}

	TArray<FAir> Build(const int32 Size)
	{
		TArray<FAir> Air;
		Air.SetNum(Size * Size * Size);

		// Each slice writes only its own voxels, so the block does not depend on the order they run in.
		ParallelFor(Size, [&Air, Size](const int32 Z) {
			for (int32 Y = 0; Y < Size; ++Y)
			{
				for (int32 X = 0; X < Size; ++X)
				{
					Air[(Z * Size + Y) * Size + X] = AirAt((FVector(X, Y, Z) + FVector(0.5)) / Size);
				}
			}
		});

		double Sum = 0.0;

		for (const FAir& Voxel : Air)
		{
			Sum += Voxel.Density;
		}

		const double Mean = Sum / Air.Num();

		for (FAir& Voxel : Air)
		{
			Voxel.Density = static_cast<float>(Voxel.Density / Mean);
		}

		return Air;
	}

	double Contrast(const TConstArrayView<FAir> Air)
	{
		double Squares = 0.0;

		for (const FAir& Voxel : Air)
		{
			Squares += FMath::Square(Voxel.Density - 1.0);
		}

		return FMath::Sqrt(Squares / Air.Num());
	}

	double Likeness(const TConstArrayView<FAir> Air, const int32 Size, const int32 Apart)
	{
		double Products = 0.0;
		double Squares = 0.0;

		for (int32 Index = 0; Index < Air.Num(); ++Index)
		{
			const int32 X = Index % Size;
			const double Here = Air[Index].Density - 1.0;
			Products += Here * (Air[Index - X + (X + Apart) % Size].Density - 1.0);
			Squares += Here * Here;
		}

		return Products / Squares;
	}
}
