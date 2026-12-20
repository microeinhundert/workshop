#include "Misc/AutomationTest.h"

#include "Materials/Material.h"
#include "Materials/MaterialParameterCollection.h"
#include "UObject/Package.h"

#include "Kernel/MaterialAssetWriter.h"
#include "Kernel/MaterialGraph.h"
#include "StageAssets.h"

#if WITH_DEV_AUTOMATION_TESTS

// The material writer's compile: every material of a run is compiled for the stage's shader platform, and one whose HLSL does not compile fails the run, naming it. The spec reads the show's
// parameter collection that `npm run unreal:generate` saved under `Content/`.
BEGIN_DEFINE_SPEC(FMaterialAssetWriterSpec, "Perihelion.MaterialAssetWriter", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** The show's parameter collection the Generator saved, null where it has not. */
static UMaterialParameterCollection* LoadShowCollection()
{
	using namespace Perihelion;

	return LoadObject<UMaterialParameterCollection>(nullptr, *StageAssets::ObjectPath(StageAssets::MaterialPath(StageAssets::ShowCollection)), nullptr, LOAD_NoWarn | LOAD_Quiet);
}

/** A material outside any package whose emission a custom expression of the given HLSL computes. */
static UMaterial* CustomMaterial(UMaterialParameterCollection& Collection, const FString& Body)
{
	UMaterial* const Material = NewObject<UMaterial>(GetTransientPackage(), NAME_None, RF_Transient);
	Perihelion::FMaterialGraph Graph(*Material, Collection);
	Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("Probe"), CMOT_Float3, Body, {}, {}));
	Material->UpdateCachedExpressionData();

	return Material;
}

END_DEFINE_SPEC(FMaterialAssetWriterSpec)

void FMaterialAssetWriterSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("compiles a material whose HLSL is sound"), [this]() {
		UMaterialParameterCollection* const Show = LoadShowCollection();

		if (!TestNotNull(TEXT("The show's collection"), Show))
		{
			return;
		}

		const TValueOrError<void, FString> Compiled = MaterialAssetWriter::Compile({CustomMaterial(*Show, TEXT("return float3(Show.Pulse, 0.0, 0.0);"))});
		TestFalse(Compiled.HasError() ? Compiled.GetError() : FString(TEXT("compiles")), Compiled.HasError());
	});

	It(TEXT("fails, naming the material and the platform, when a material's HLSL does not compile"), [this]() {
		UMaterialParameterCollection* const Show = LoadShowCollection();

		if (!TestNotNull(TEXT("The show's collection"), Show))
		{
			return;
		}

		AddExpectedErrorPlain(TEXT("Broken"), EAutomationExpectedErrorFlags::Contains, 0);
		UMaterial* const Broken = CustomMaterial(*Show, TEXT("return Broken;"));
		const TValueOrError<void, FString> Compiled = MaterialAssetWriter::Compile({Broken});

		if (TestTrue(TEXT("The compile fails"), Compiled.HasError()))
		{
			TestTrue(TEXT("It names the material"), Compiled.GetError().Contains(Broken->GetName()));
			TestTrue(TEXT("It names the platform"), Compiled.GetError().Contains(TEXT("METAL_SM6")));
		}
	});
}

#endif
