#pragma once

#include "Misc/AutomationTest.h"
#include "Templates/ValueOrError.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The design sample: what the design has the rig and the score hold at given moments, in the show model's words, read
 * from `DesignSample.tsv` beside this file, whose first lines name its columns. It holds the plot, the clock, the cues,
 * the colours, the effects and the lasers; the levels, the aims, the zooms and the trusses are held by what a viewer
 * and a rig can take (`projects/perihelion/docs/rebuild-plan.md`, decision 15).
 */
namespace Perihelion::DesignSample
{
	/**
	 * One head of the plot.
	 */
	struct FRigRow
	{
		/**
		 * Its id.
		 */
		int32 Index = 0;

		/**
		 * Its group, as an `EFixtureGroup`.
		 */
		int32 Group = 0;

		/**
		 * Its place in its group's row (`FRigFixture::Cell`).
		 */
		double Cell = 0.0;

		/**
		 * Where it hangs in its carrier's frame, metres.
		 */
		FVector Position = FVector::ZeroVector;

		/**
		 * How far across the stage it hangs in the stage plan, metres.
		 */
		double PlanX = 0.0;

		/**
		 * How it is mounted, as an `EMounting`.
		 */
		int32 Mounting = 0;

		/**
		 * What carries it, as an `ECarrier`.
		 */
		int32 Carrier = 0;

		/**
		 * Which rail or flown batten carries it; 0 for a fixed head.
		 */
		int32 CarrierIndex = 0;
	};

	/**
	 * The show's state at one moment (`FShowState`).
	 */
	struct FStateRow
	{
		/**
		 * The show time, seconds.
		 */
		double Seconds = 0.0;

		/**
		 * The beat, with its fraction.
		 */
		double Beat = 0.0;

		/**
		 * The act, 0 to 5.
		 */
		int32 Act = 0;

		/**
		 * The phrase.
		 */
		int32 Phrase = 0;

		/**
		 * The bar.
		 */
		int32 Bar = 0;

		/**
		 * How far the answer cue has taken over, 0 to 1.
		 */
		double CueLevel = 0.0;

		/**
		 * The beats since the cue began, negative before it.
		 */
		double CueBeat = 0.0;

		/**
		 * How the cue refocuses the heads, as an `ECueFocus`.
		 */
		int32 Focus = 0;

		/**
		 * The cue's graphic on the LED wall, as an `EScreenMotif`.
		 */
		int32 Motif = 0;

		/**
		 * The level the wall's look falls to under the graphic, 0 to 1.
		 */
		double BackdropLevel = 0.0;

		/**
		 * The cue's laser look, as an `ELaserCue`.
		 */
		int32 LaserCue = 0;

		/**
		 * The gel the heads take on in the cue, linear.
		 */
		FLinearColor Gel;

		/**
		 * The act's key colour, linear.
		 */
		FLinearColor Primary;

		/**
		 * The act's accent colour, linear.
		 */
		FLinearColor Secondary;

		/**
		 * Whether the flames burn.
		 */
		bool bAreFlamesRunning = false;

		/**
		 * The fireballs' brightness, 0 to 1.
		 */
		double FlameLevel = 0.0;

		/**
		 * Whether the sparks fly.
		 */
		bool bAreSparksRunning = false;

		/**
		 * Which CO2 jets blast, bit j for jet j.
		 */
		int32 JetMask = 0;

		/**
		 * Whether the baffles close the space over the stage.
		 */
		bool bAreBafflesFlownIn = false;
	};

	/**
	 * A laser projector's look.
	 */
	struct FProjectorRow
	{
		/**
		 * The mirrored pair it is one of, as an `ELaserBank`.
		 */
		int32 Pair = 0;

		/**
		 * Its side: -1 left of the centre line, +1 right.
		 */
		int32 Side = 0;

		/**
		 * Its output, 0 to 1.
		 */
		double Level = 0.0;

		/**
		 * Its colour, linear.
		 */
		FLinearColor Color;
	};

	/**
	 * Everything the sample holds of one time; of a solo moment it holds the state alone.
	 */
	struct FMoment
	{
		/**
		 * The show time, seconds.
		 */
		double Seconds = 0.0;

		/**
		 * Whether the solo set shows.
		 */
		bool bIsSolo = false;

		/**
		 * The show's state.
		 */
		FStateRow State;

		/**
		 * Each head's colour, linear, by its id; the gap columns' heads are not in it.
		 */
		TArray<FLinearColor> HeadColors;

		/**
		 * Each laser projector's look, by its index; the gap columns' projectors are not in it.
		 */
		TArray<FProjectorRow> Projectors;
	};

	/**
	 * The whole sample.
	 */
	struct FSample
	{
		/**
		 * The plot's heads, by their id; the gap columns' are not in it.
		 */
		TArray<FRigRow> Rig;

		/**
		 * The moments, in the order of the file.
		 */
		TArray<FMoment> Moments;
	};

	/**
	 * The sample, read once; the error names the file and the line that could not be read.
	 */
	const TValueOrError<FSample, FString>& Load();

	/**
	 * The largest deviation of one quantity from the sample over a test, with the worst place, reported against a
	 * visible tolerance.
	 */
	class FDeviation
	{
	public:
		/**
		 * Starts with no comparison made, for a quantity named as the report names it and a tolerance in its unit.
		 */
		FDeviation(const TCHAR* InQuantity, double InTolerance);

		/**
		 * Records one comparison.
		 */
		void Add(double Expected, double Actual, const FString& Where);

		/**
		 * Records one colour comparison, channel by channel.
		 */
		void Add(const FLinearColor& Expected, const FLinearColor& Actual, const FString& Where);

		/**
		 * Adds an error for every comparison beyond the tolerance (the first five spelled out) and an info line with
		 * the largest deviation.
		 */
		void Report(FAutomationTestBase& Test) const;

	private:
		/**
		 * What is compared, as the report names it.
		 */
		const TCHAR* Quantity;

		/**
		 * The most a comparison may be off by, in the quantity's unit.
		 */
		double Tolerance;

		/**
		 * The most any comparison was off by.
		 */
		double Largest = 0.0;

		/**
		 * The place of that comparison.
		 */
		FString Worst;

		/**
		 * How many comparisons were made.
		 */
		int32 Comparisons = 0;

		/**
		 * The message of each comparison beyond the tolerance.
		 */
		TArray<FString> Failures;
	};
}

#endif
