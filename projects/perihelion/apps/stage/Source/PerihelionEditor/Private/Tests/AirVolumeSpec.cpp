#include "Misc/AutomationTest.h"

#include "Light/AirVolume.h"
#include "StageHaze.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the block of folded fog must be for the hall's beams to read it: seamless, as dense as the haze on average, and
 * folded at every size a beam close by shows.
 */
BEGIN_DEFINE_SPEC(FAirVolumeSpec, "Perihelion.AirVolume", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The block at half its size, which holds the same folds at an eighth of the work.
 */
static constexpr int32 Size = Perihelion::StageAirLayout::AirVoxels / 2;

/**
 * The largest step in density between two neighbouring slices of the block across x, on average over the slice.
 */
static double StepBetween(const TConstArrayView<Perihelion::AirVolume::FAir> Air, const int32 First, const int32 Second)
{
	double Sum = 0.0;

	for (int32 Row = 0; Row < Size * Size; ++Row)
	{
		Sum += FMath::Abs(Air[Row * Size + First].Density - Air[Row * Size + Second].Density);
	}

	return Sum / (Size * Size);
}

END_DEFINE_SPEC(FAirVolumeSpec)

void FAirVolumeSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("folds the fog into threads and hollows that stand out as in a photographed beam, and keeps the haze's mean"), [this]() {
		const TArray<AirVolume::FAir> Air = AirVolume::Build(Size);
		double Sum = 0.0;
		float Densest = 0.0f;
		float Thinnest = 1.0f;

		for (const AirVolume::FAir& Voxel : Air)
		{
			Sum += Voxel.Density;
			Densest = FMath::Max(Densest, Voxel.Density);
			Thinnest = FMath::Min(Thinnest, Voxel.Density);
		}

		TestEqual(TEXT("The mean density"), Sum / Air.Num(), 1.0, 1e-3);
		// A beam looks through about its own width of air, a few folds deep, which leaves about a third of this.
		TestTrue(FString::Printf(TEXT("The contrast, %.2f of the mean"), AirVolume::Contrast(Air)), AirVolume::Contrast(Air) >= 0.7 && AirVolume::Contrast(Air) <= 1.0);
		TestTrue(FString::Printf(TEXT("The thinnest hollow, %.2f of the mean"), Thinnest), Thinnest < 0.2f);
		TestTrue(FString::Printf(TEXT("The densest thread, %.2f of the mean, over two and as much as a voxel holds"), Densest), Densest > 2.0f && Densest * StageAirLayout::AirMean <= 1.0f);
	});

	It(TEXT("holds threads a few hundredths of the block across and folds no wider than a third of it"), [this]() {
		const TArray<AirVolume::FAir> Air = AirVolume::Build(Size);

		TestTrue(TEXT("A thread is over a fiftieth of the block on"), AirVolume::Likeness(Air, Size, Size / 32) < 0.6);
		TestTrue(TEXT("A fold still holds a sixteenth on"), AirVolume::Likeness(Air, Size, Size / 16) > 0.1);
		TestTrue(TEXT("Nothing holds a third on"), FMath::Abs(AirVolume::Likeness(Air, Size, Size / 3)) < 0.1);
	});

	It(TEXT("repeats without a seam"), [this]() {
		const TArray<AirVolume::FAir> Air = AirVolume::Build(Size);
		const double Within = StepBetween(Air, Size / 2 - 1, Size / 2);

		TestTrue(TEXT("The step where the block meets itself is no larger than one inside it"), StepBetween(Air, Size - 1, 0) < 1.3 * Within);
	});
}

#endif
