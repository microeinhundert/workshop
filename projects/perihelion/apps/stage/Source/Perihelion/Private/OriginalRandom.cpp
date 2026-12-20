#include "OriginalRandom.h"

namespace Perihelion
{
	FOriginalRandom::FOriginalRandom(const int64 Calls)
	{
		Skip(Calls);
	}

	double FOriginalRandom::Next()
	{
		State = State * Multiplier % Modulus;
		++CallCount;

		return static_cast<double>(State) / static_cast<double>(Modulus);
	}

	void FOriginalRandom::Skip(const int64 Count)
	{
		// Skipping n calls multiplies the state by the multiplier to the n-th power, which squaring reaches in log n steps; every product stays below 2^62.
		int64 Factor = 1;
		int64 Power = Multiplier;

		for (int64 Remaining = Count; Remaining > 0; Remaining >>= 1)
		{
			if (Remaining & 1)
			{
				Factor = Factor * Power % Modulus;
			}

			Power = Power * Power % Modulus;
		}

		State = State * Factor % Modulus;
		CallCount += Count;
	}

	int64 FOriginalRandom::Calls() const
	{
		return CallCount;
	}
}
