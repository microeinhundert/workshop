#pragma once

#include "Misc/AutomationTest.h"
#include "Templates/ValueOrError.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The design sample: the reference study's show sampled at the score's reference times and converted to the show model's vocabulary, read from `DesignSample.tsv` beside this file. Its first lines
 * name its source and its columns.
 */
namespace Perihelion::DesignSample
{
	/** One head of the plot. */
	struct FRigRow
	{
		int32 Index = 0;
		int32 Group = 0;
		double Cell = 0.0;
		FVector Position = FVector::ZeroVector;
		double PlanX = 0.0;
		int32 Mounting = 0;
		int32 Carrier = 0;
		int32 CarrierIndex = 0;
	};

	/** The show's state at one moment. */
	struct FStateRow
	{
		double Seconds = 0.0;
		double Beat = 0.0;
		int32 Act = 0;
		int32 Phrase = 0;
		int32 Bar = 0;
		double Pulse = 0.0;
		double CueLevel = 0.0;
		double CueBeat = 0.0;
		int32 Focus = 0;
		int32 Motif = 0;
		double BackdropLevel = 0.0;
		int32 LaserCue = 0;
		FLinearColor Gel;
		FLinearColor Primary;
		FLinearColor Secondary;
		bool bAreFlamesRunning = false;
		double FlameLevel = 0.0;
		bool bAreSparksRunning = false;
		int32 JetMask = 0;
		bool bAreBafflesFlownIn = false;
	};

	/** A rail or a flown batten. */
	struct FTrussRow
	{
		double Height = 0.0;
		double Tilt = 0.0;
		double Travel = 0.0;
	};

	/** A head's channels. */
	struct FFixtureRow
	{
		double Pan = 0.0;
		double Tilt = 0.0;
		double Dimmer = 0.0;
		FLinearColor Color;
		double Zoom = 0.0;
		double Shutter = 0.0;
	};

	/** A laser projector's look. */
	struct FProjectorRow
	{
		int32 Pair = 0;
		int32 Side = 0;
		double Level = 0.0;
		FLinearColor Color;
	};

	/** A laser beam. */
	struct FBeamRow
	{
		double Pan = 0.0;
		double Tilt = 0.0;
		double Level = 0.0;
	};

	/** Everything sampled at one time; a solo moment holds its state only. */
	struct FMoment
	{
		double Seconds = 0.0;
		bool bIsSolo = false;
		FStateRow State;
		TArray<FTrussRow> Rails;
		TArray<FTrussRow> Flown;
		TArray<FFixtureRow> Fixtures;
		TArray<FProjectorRow> Projectors;
		TArray<FBeamRow> Beams;
	};

	/** The whole sample. */
	struct FSample
	{
		TArray<FRigRow> Rig;
		TArray<FMoment> Moments;
	};

	/** The sample, read once; the error names the file and the line that could not be read. */
	const TValueOrError<FSample, FString>& Load();

	/** The largest deviation of one quantity from the sample over a test, with the worst place, reported against a visible tolerance. */
	class FDeviation
	{
	public:
		FDeviation(const TCHAR* InQuantity, double InTolerance);

		/** Records one comparison. */
		void Add(double Expected, double Actual, const FString& Where);

		/** Records one colour comparison, channel by channel. */
		void Add(const FLinearColor& Expected, const FLinearColor& Actual, const FString& Where);

		/** Adds an error for every comparison beyond the tolerance (the first five spelled out) and an info line with the largest deviation. */
		void Report(FAutomationTestBase& Test) const;

	private:
		const TCHAR* Quantity;
		double Tolerance;
		double Largest = 0.0;
		FString Worst;
		int32 Comparisons = 0;
		TArray<FString> Failures;
	};
}

#endif
