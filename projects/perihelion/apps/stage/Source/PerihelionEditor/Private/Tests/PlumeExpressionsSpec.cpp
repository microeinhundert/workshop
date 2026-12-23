#include "Misc/AutomationTest.h"

#include "Materials/Material.h"
#include "Materials/MaterialParameterCollection.h"
#include "UObject/Package.h"

#include "Effects/PlumeExpressions.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Kernel/MaterialGraph.h"
#include "PlumeBlock.h"
#include "StageAssets.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The plumes' block as a material reads it: the collection `npm run unreal:generate` saved under `Content/`, wired into
 * HLSL that includes `Shaders/StagePlumes.ush`.
 */
BEGIN_DEFINE_SPEC(FPlumeExpressionsSpec, "Perihelion.PlumeExpressions", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A collection the Generator saved, null where it has not.
 */
static UMaterialParameterCollection* Load(const TCHAR* const Name)
{
	return LoadObject<UMaterialParameterCollection>(nullptr, *Perihelion::StageAssets::ObjectPath(Perihelion::StageAssets::MaterialPath(Name)), nullptr, LOAD_NoWarn | LOAD_Quiet);
}

END_DEFINE_SPEC(FPlumeExpressionsSpec)

void FPlumeExpressionsSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("holds a count and four vectors for each of the six CO2 jets"), [this]() {
		const UMaterialParameterCollection* const Plumes = Load(PlumeBlock::Collection);

		if (!TestNotNull(TEXT("the plumes' collection"), Plumes))
		{
			return;
		}

		TestEqual(TEXT("scalars"), Plumes->ScalarParameters.Num(), 1);
		TestEqual(TEXT("the first scalar"), Plumes->ScalarParameters[0].ParameterName, FName(TEXT("Count")));
		TestEqual(TEXT("vectors"), Plumes->VectorParameters.Num(), 24);
		TestEqual(TEXT("the first vector"), Plumes->VectorParameters[0].ParameterName, FName(TEXT("Plume0_0")));
		TestEqual(TEXT("the last vector"), Plumes->VectorParameters.Last().ParameterName, FName(TEXT("Plume5_3")));
	});

	It(TEXT("compiles in a material that sums what every plume scatters at a point through the plumes in front of it"), [this]() {
		UMaterialParameterCollection* const Show = Load(StageAssets::ShowCollection);
		UMaterialParameterCollection* const Plumes = Load(PlumeBlock::Collection);

		if (!TestNotNull(TEXT("the show's collection"), Show) || !TestNotNull(TEXT("the plumes' collection"), Plumes))
		{
			return;
		}

		UMaterial* const Material = NewObject<UMaterial>(GetTransientPackage(), NAME_None, RF_Transient);
		FMaterialGraph Graph(*Material, *Show);
		PlumeExpressions::FReader Reader = PlumeExpressions::Read(Graph, *Plumes);
		Reader.Inputs.Emplace(TEXT("Point"), Graph.WorldPosition());
		const TCHAR* const Body = TEXT(R"hlsl(
			const float3 Here = StageHazePlanFromWorld(Point);
			float Scattering = 0.0;
			float Depth = 0.0;

			for (int Plume = 0; Plume < Plumes.Count; ++Plume)
			{
				Scattering += StagePlumeAt(Plumes, Plume, Here).Scattering;
				Depth += StagePlumeDepth(Plumes, Plume, float3(0.0, 2.0, 20.0), Here);
			}

			return Scattering * exp(-Depth);
		)hlsl");
		Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("Probe"), CMOT_Float1, Reader.Prologue + Body, Reader.Inputs, {TEXT("StageHaze.ush"), TEXT("StagePlumes.ush")}));
		Material->UpdateCachedExpressionData();

		const TValueOrError<void, FString> Compiled = MaterialAssetWriter::Compile(TArray<UMaterialInterface*>{Material});
		TestFalse(*FString::Printf(TEXT("fails to compile: %s"), Compiled.HasError() ? *Compiled.GetError() : TEXT("")), Compiled.HasError());
	});
}

#endif
