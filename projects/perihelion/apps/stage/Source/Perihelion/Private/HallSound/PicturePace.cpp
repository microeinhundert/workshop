#include "HallSound/PicturePace.h"

namespace Perihelion
{
	void FPicturePace::Take(const double At, const int32 Pictures)
	{
		if (LastAt)
		{
			const double Step = FMath::Min((At - *LastAt) / Pictures, LongestSeconds);

			for (int32 Picture = 0; Picture < FMath::Min(Pictures, Steps); ++Picture)
			{
				Last.Add(Step);
			}

			Last.RemoveAt(0, FMath::Max(Last.Num() - Steps, 0));
		}

		LastAt = At;
	}

	double FPicturePace::Seconds() const
	{
		if (Last.Num() < Steps)
		{
			return 0.0;
		}

		TArray<double, TInlineAllocator<Steps + 1>> Sorted = Last;
		Sorted.Sort();

		return Sorted[Steps / 2];
	}
}
