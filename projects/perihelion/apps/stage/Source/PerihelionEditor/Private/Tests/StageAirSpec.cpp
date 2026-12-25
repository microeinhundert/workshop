#include "Misc/AutomationTest.h"

#include "Algo/AnyOf.h"
#include "Materials/Material.h"
#include "Math/RandomStream.h"

#include "LaserBeams.h"
#include "Light/AirVolume.h"
#include "Motes.h"
#include "RigLights.h"
#include "StageAssets.h"
#include "StageHaze.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * One air for every light: what the Generator wrote for each light that shows in the haze reads the same block of
 * folded fog, and dims itself by the haze in front of it.
 */
BEGIN_DEFINE_SPEC(FStageAirSpec, "Perihelion.StageAir", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A material the Generator saved, null where it has not.
 */
static UMaterial* Load(const TCHAR* const Name)
{
	return LoadObject<UMaterial>(nullptr, *Perihelion::StageAssets::ObjectPath(Perihelion::StageAssets::MaterialPath(Name)), nullptr, LOAD_NoWarn | LOAD_Quiet);
}

/**
 * Whether a material reads the hall's air.
 */
static bool ReadsAir(const UMaterial& Material)
{
	// The textures of its graph: those of its shaders are known only where they are compiled to draw, which no test
	// does.
	return Algo::AnyOf(Material.GetReferencedTextures(), [](const UObject* const Texture) {
		return Texture && Texture->GetName() == Perihelion::StageHaze::AirTexture;
	});
}

/**
 * The block of fog the layers repeat, at half its size.
 */
static constexpr int32 Size = Perihelion::StageAirLayout::AirVoxels / 2;

/**
 * The block's fog at the voxel a point of the unit cube lies in, as the block repeats.
 */
static const Perihelion::AirVolume::FAir& VoxelAt(const TConstArrayView<Perihelion::AirVolume::FAir> Block, const FVector& Point)
{
	/**
	 * The voxel along one axis.
	 */
	const auto Place = [](const double Along) {
		return FMath::Min(FMath::FloorToInt32(FMath::Frac(Along) * Size), Size - 1);
	};

	return Block[(Place(Point.Z) * Size + Place(Point.Y)) * Size + Place(Point.X)];
}

/**
 * How dense the folds make the haze at a point of the stage plan and a time of the show, over the haze around it: every
 * layer as the layout lays, drifts, pushes and weighs it, one after another.
 */
static double FoldsAt(const TConstArrayView<Perihelion::AirVolume::FAir> Block, const FVector& Point, const double Seconds)
{
	using namespace Perihelion::StageAirLayout;

	const double Loops = Seconds / AirLoopSeconds;
	FVector Swirl = FVector::ZeroVector;
	double Folds = 1.0;

	for (int32 Layer = 0; Layer < AirLayers; ++Layer)
	{
		const FMatrix Axes(FVector(FVector3f(AirAxes[Layer][0][0], AirAxes[Layer][0][1], AirAxes[Layer][0][2])), FVector(FVector3f(AirAxes[Layer][1][0], AirAxes[Layer][1][1], AirAxes[Layer][1][2])),
			FVector(FVector3f(AirAxes[Layer][2][0], AirAxes[Layer][2][1], AirAxes[Layer][2][2])), FVector::ZeroVector);
		const double Turn = UE_DOUBLE_TWO_PI * AirTurns[Layer] * Loops;
		const FVector Pushed = Point + AirPushes[Layer] * (FMath::Cos(Turn) * Swirl + FMath::Sin(Turn) * FVector(Swirl.Y, Swirl.Z, Swirl.X));
		const FVector Drifted = FVector(AirDrifts[Layer][0], AirDrifts[Layer][1], AirDrifts[Layer][2]) * Loops;
		const Perihelion::AirVolume::FAir& Voxel = VoxelAt(Block, Axes.GetTransposed().TransformVector(Pushed) / AirSizes[Layer] - Drifted);

		Folds *= FMath::Lerp(1.0, static_cast<double>(Voxel.Density), static_cast<double>(AirContrasts[Layer]));
		Swirl = Axes.TransformVector(FVector(Voxel.Swirl));
	}

	return Folds;
}

END_DEFINE_SPEC(FStageAirSpec)

void FStageAirSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("folds the haze without adding any: the hall holds as much of it as its densities say, at every moment of the show"), [this]() {
		const TArray<AirVolume::FAir> Block = AirVolume::Build(Size);

		for (const double Seconds : {0.0, 7.8, 18.0, 47.5, 71.3})
		{
			const FRandomStream Places(2570);
			constexpr int32 Reads = 60000;
			double Sum = 0.0;
			double Squares = 0.0;

			for (int32 Read = 0; Read < Reads; ++Read)
			{
				const FVector Place(Places.FRand() - 0.5, Places.FRand() - 0.5, Places.FRand() - 0.5);
				const double Folds = FoldsAt(Block, StageHaze::BoxCentre + StageHaze::BoxSize * Place, Seconds);
				Sum += Folds;
				Squares += FMath::Square(Folds - 1.0);
			}

			TestEqual(FString::Printf(TEXT("The folds' mean at %.1f s"), Seconds), Sum / Reads, 1.0, 0.03);
			// The deviation of the smoke's density from its mean, as a thin slice of it shows.
			const double Contrast = FMath::Sqrt(Squares / Reads);
			TestTrue(FString::Printf(TEXT("The folds' contrast at %.1f s, %.2f of the mean, 1 to 1.8"), Seconds, Contrast), Contrast >= 1.0 && Contrast <= 1.8);
		}
	});

	It(TEXT("is read by the fog, the moving heads' shafts, the lasers and the dust alike, so a wisp goes on from one light into the next"), [this]() {
		for (const TCHAR* const Name : {StageHaze::HazeMaterial, RigLights::BeamMaterial, LaserBeams::BeamMaterial, Motes::Material})
		{
			const UMaterial* const Material = Load(Name);

			if (TestNotNull(Name, Material))
			{
				TestTrue(FString::Printf(TEXT("%s reads %s"), Name, StageHaze::AirTexture), ReadsAir(*Material));
			}
		}

		if (const UMaterial* const Wall = Load(StageAssets::LedMaterial); TestNotNull(TEXT("The LED wall's material"), Wall))
		{
			TestFalse(TEXT("The LED wall's picture reads the air"), ReadsAir(*Wall));
		}
	});

	It(TEXT("dims the shafts, the lasers and the dust where their light is, not by how far the shape they are drawn on stands"), [this]() {
		for (const TCHAR* const Name : {RigLights::BeamMaterial, LaserBeams::BeamMaterial, Motes::Material})
		{
			const UMaterial* const Material = Load(Name);

			if (TestNotNull(Name, Material))
			{
				TestFalse(FString::Printf(TEXT("The engine's fog on %s"), Name), Material->bUseTranslucencyVertexFog);
			}
		}
	});
}

#endif
