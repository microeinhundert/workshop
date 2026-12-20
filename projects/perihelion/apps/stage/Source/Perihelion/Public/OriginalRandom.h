#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * The original's random sequence (`rand`, line 15): a Park–Miller generator seeded with 8391, which the crowd, the dancers, the vapor texture and the dust draw from in one fixed order. Each
	 * consumer starts at its index of `RandomSchedule`, so it reproduces the original's values without waiting on the consumers before it.
	 */
	class PERIHELION_API FOriginalRandom
	{
	public:
		/** The original's seed. */
		static constexpr int64 Seed = 8391;

		/** The generator's multiplier, 7 to the 5th. */
		static constexpr int64 Multiplier = 16807;

		/** The generator's modulus, the Mersenne prime 2^31 - 1. */
		static constexpr int64 Modulus = 2147483647;

		/** A generator that has already made the given number of calls, as the original's has when its consumer starts. */
		explicit FOriginalRandom(int64 Calls = 0);

		/** The next value in (0, 1), as the original's `rand()` returns it. */
		double Next();

		/** Jumps over the given number of calls in logarithmic time, as if `Next` had been called that often. */
		void Skip(int64 Count);

		/** The number of calls made since the seed, skipped ones included. */
		int64 Calls() const;

	private:
		int64 State = Seed;

		int64 CallCount = 0;
	};

	/**
	 * Where each consumer of the original's random sequence starts and how many calls it makes, counted by running the original's scene in Node (the port plan's section 0): the crowd's layout,
	 * a deliberate skip that keeps the later seeds stable after rear rows were trimmed, the dancers' arms, the CO2 jets' vapor texture and the dust.
	 */
	namespace RandomSchedule
	{
		/** The crowd's layout (line 1077): 7 calls per dancer and 2 per slot skipped for the aisle. */
		inline constexpr int64 CrowdLayout = 0;

		/** The calls the crowd's layout makes: 7,198 dancers and 11 skipped slots. */
		inline constexpr int64 CrowdLayoutCalls = 7198 * 7 + 11 * 2;

		/** The calls the original skips after the layout (line 1087), 27 rows of 89 slots at 7 calls each. */
		inline constexpr int64 DeliberateSkipCalls = 27 * 89 * 7;

		/** The dancers' arms (line 1048), built after the skip. */
		inline constexpr int64 Dancers = CrowdLayout + CrowdLayoutCalls + DeliberateSkipCalls;

		/** The calls the 120 dancer variants make for their arms. */
		inline constexpr int64 DancerCalls = 880;

		/** The CO2 jets' 64^3 vapor texture (line 1228), one call per texel. */
		inline constexpr int64 Vapor = Dancers + DancerCalls;

		/** The calls the vapor texture makes. */
		inline constexpr int64 VaporCalls = 64 * 64 * 64;

		/** The dust (line 1725), three calls per mote. */
		inline constexpr int64 Dust = Vapor + VaporCalls;

		/** The calls the 79,000 dust motes make. */
		inline constexpr int64 DustCalls = 79000 * 3;

		static_assert(Dancers == 67229 && Vapor == 68109 && Dust == 330253, "The start indices counted in the original.");
	}
}
