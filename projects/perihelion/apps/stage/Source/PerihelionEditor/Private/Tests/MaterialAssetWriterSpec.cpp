#include "Misc/AutomationTest.h"

#include "MaterialEditingLibrary.h"
#include "MaterialShaderType.h"
#include "MaterialShared.h"
#include "MaterialStatsCommon.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionCustom.h"
#include "Materials/MaterialExpressionScalarParameter.h"
#include "Materials/MaterialInstanceConstant.h"
#include "Materials/MaterialParameterCollection.h"
#include "UObject/Package.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Kernel/MaterialGraph.h"
#include "StageAssets.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The material writer's compile: every material of a run is compiled for the stage's shader
 * platform, and one whose HLSL does not compile fails the run, naming it. The spec reads
 * the show's parameter collection that `npm run unreal:generate` saved under `Content/`.
 */
BEGIN_DEFINE_SPEC(FMaterialAssetWriterSpec, "Perihelion.MaterialAssetWriter", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The show's parameter collection the Generator saved, null where it has not.
 */
static UMaterialParameterCollection* LoadShowCollection()
{
	using namespace Perihelion;

	return LoadObject<UMaterialParameterCollection>(nullptr, *StageAssets::ObjectPath(StageAssets::MaterialPath(StageAssets::ShowCollection)), nullptr, LOAD_NoWarn | LOAD_Quiet);
}

/**
 * A material outside any package whose emission a custom expression of the given HLSL computes.
 */
static UMaterial* CustomMaterial(UMaterialParameterCollection& Collection, const FString& Body)
{
	UMaterial* const Material = NewObject<UMaterial>(GetTransientPackage(), NAME_None, RF_Transient);
	Perihelion::FMaterialGraph Graph(*Material, Collection);
	Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("Probe"), CMOT_Float3, Body, {}, {}));
	Material->UpdateCachedExpressionData();

	return Material;
}

/**
 * The name the state Specs write their material under; never saved.
 */
static constexpr const TCHAR* SpecParent = TEXT("M_MaterialAssetWriterSpec");

/**
 * The name they write its instance under; never saved.
 */
static constexpr const TCHAR* SpecInstance = TEXT("MI_MaterialAssetWriterSpec");

/**
 * A graph of one custom expression, scaled by a parameter `Gain`.
 */
struct FProbeGraph
{
	/**
	 * The expression's HLSL.
	 */
	FString Body = TEXT("return float3(0.25, 0.5, 0.75);");

	/**
	 * The stage's HLSL files it includes besides the shared ones.
	 */
	TArray<FString> Include;

	/**
	 * The material's property it is wired to.
	 */
	EMaterialProperty Output = MP_BaseColor;
};

/**
 * Writes a probe graph as `SpecParent` in a run; null, with the error added, where it cannot.
 */
UMaterial* WriteProbe(Perihelion::FGeneratorContext& Run, const FProbeGraph& Probe)
{
	using namespace Perihelion;

	const TValueOrError<UMaterial*, FString> Material = MaterialAssetWriter::WriteGraphMaterial(Run, SpecParent, {}, [&Probe](FMaterialGraph& Graph) -> TValueOrError<void, FString> {
		Graph.Connect(Probe.Output, Graph.Custom(TEXT("Probe"), CMOT_Float3, Probe.Body, {}, Probe.Include) * Graph.Scalar(TEXT("Gain"), 1.0f));

		return MakeValue();
	});

	if (Material.HasError())
	{
		AddError(Material.GetError());

		return nullptr;
	}

	return Material.GetValue();
}

/**
 * The key the engine finds a probe graph's translated HLSL under in the cache, which every checkout of the machine
 * shares: the shader map id of the material for the stage's platform, as the translator keys it.
 */
FString TranslationKeyOf(const FProbeGraph& Probe)
{
	using namespace Perihelion;

	FGeneratorContext Run;
	UMaterial* const Material = WriteProbe(Run, Probe);

	if (!Material)
	{
		return {};
	}

	FMaterialResourceStats* const Resource = new FMaterialResourceStats();
	Resource->SetMaterial(Material, nullptr, MaterialAssetWriter::ShaderPlatform);
	FMaterialShaderMapId Id;
	Resource->BuildShaderMapId(Id, nullptr);
	FString Key = GetMaterialShaderMapKeyString(Id, FConservativeShaderParameters(Resource), MaterialAssetWriter::ShaderPlatform, false);

	Resource->PrepareDestroy_GameThread();
	TArray<TRefCountPtr<FMaterial>> Released = {TRefCountPtr<FMaterial>(Resource)};
	FMaterial::DeleteMaterialsOnRenderThread(Released);

	return Key;
}

/**
 * Writes a probe graph as `SpecParent` in a run, and an instance of it as `SpecInstance` setting its gain, and gives
 * back the material's state and the instance's parameter state.
 */
TPair<FGuid, FGuid> StatesOf(const FProbeGraph& Probe, const float Gain)
{
	using namespace Perihelion;

	FGeneratorContext Run;
	UMaterial* const Material = WriteProbe(Run, Probe);

	if (!Material)
	{
		return {};
	}

	const TValueOrError<UMaterialInstanceConstant*, FString> Instance = MaterialAssetWriter::WriteMaterialInstance(Run, SpecInstance, SpecParent, {.Scalars = {{TEXT("Gain"), Gain}}});

	if (Instance.HasError())
	{
		AddError(Instance.GetError());

		return {};
	}

	return {Material->StateId, Instance.GetValue()->ParameterStateId};
}

/**
 * Makes what a run with another history makes before writing a material: expressions of
 * the probe's kinds, which take names and addresses the probe's would otherwise have.
 */
static void MakeOtherWork()
{
	UMaterial* const Other = NewObject<UMaterial>(GetTransientPackage(), NAME_None, RF_Transient);

	for (int32 Index = 0; Index < 40; ++Index)
	{
		UMaterialEditingLibrary::CreateMaterialExpression(Other, Index % 2 == 0 ? UMaterialExpressionCustom::StaticClass() : UMaterialExpressionScalarParameter::StaticClass());
	}
}

END_DEFINE_SPEC(FMaterialAssetWriterSpec)

void FMaterialAssetWriterSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("A material's state, by which the engine finds its shaders in the cache"), [this]() {
		It(TEXT("is the same for the same graph, whatever a run made before it"), [this]() {
			const FGuid First = StatesOf({}, 1.0f).Key;
			MakeOtherWork();
			const FGuid Second = StatesOf({}, 1.0f).Key;

			TestTrue(TEXT("The state is set"), First.IsValid());
			TestEqual(TEXT("The state"), Second, First);
		});

		It(TEXT("differs when an expression differs"), [this]() {
			TestNotEqual(TEXT("The state"), StatesOf({.Body = TEXT("return float3(0.25, 0.5, 0.76);")}, 1.0f).Key, StatesOf({}, 1.0f).Key);
		});

		It(TEXT("differs when an output is wired elsewhere"), [this]() {
			TestNotEqual(TEXT("The state"), StatesOf({.Output = MP_EmissiveColor}, 1.0f).Key, StatesOf({}, 1.0f).Key);
		});

		It(TEXT("differs when a custom expression includes another file"), [this]() {
			TestNotEqual(TEXT("The state"), StatesOf({.Include = {TEXT("StageHaze.ush")}}, 1.0f).Key, StatesOf({}, 1.0f).Key);
		});
	});

	Describe(TEXT("The engine's key for a material's translated HLSL, which every checkout of the machine finds in the shared cache"), [this]() {
		It(TEXT("is the same for the same graph, whatever a run made before it"), [this]() {
			const FString First = TranslationKeyOf({});
			MakeOtherWork();
			const FString Second = TranslationKeyOf({});

			TestFalse(TEXT("The key is built"), First.IsEmpty());
			TestEqual(TEXT("The key"), Second, First);
		});

		// The laser beam's case: a stale build of its graph at the same path, whose code included a file since removed,
		// translated to HLSL that includes it. The engine leaves an include it cannot find out of the include hash in
		// this key, so only the state tells that graph from today's.
		It(TEXT("differs from the key of an earlier graph at the same path whose code differs and whose include is gone"), [this]() {
			AddExpectedMessagePlain(TEXT("/Project/Perihelion/Gone.ush' is invalid"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 0);
			const FString Earlier = TranslationKeyOf({.Body = TEXT("return PerihelionGone();"), .Include = {TEXT("Gone.ush")}});
			const FString Today = TranslationKeyOf({});

			TestFalse(TEXT("The key is built"), Today.IsEmpty());
			TestNotEqual(TEXT("The key"), Today, Earlier);
		});
	});

	Describe(TEXT("An instance's parameter state"), [this]() {
		It(TEXT("is the same for the same parent and parameters, whatever a run made before it"), [this]() {
			const FGuid First = StatesOf({}, 0.5f).Value;
			MakeOtherWork();
			const FGuid Second = StatesOf({}, 0.5f).Value;

			TestTrue(TEXT("The state is set"), First.IsValid());
			TestEqual(TEXT("The state"), Second, First);
		});

		It(TEXT("differs when a parameter differs"), [this]() {
			TestNotEqual(TEXT("The state"), StatesOf({}, 0.75f).Value, StatesOf({}, 0.5f).Value);
		});

		It(TEXT("differs when the parent's graph differs"), [this]() {
			TestNotEqual(TEXT("The state"), StatesOf({.Body = TEXT("return float3(0.25, 0.5, 0.76);")}, 0.5f).Value, StatesOf({}, 0.5f).Value);
		});
	});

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
			TestTrue(TEXT("It names the platform"), Compiled.GetError().Contains(LexToString(MaterialAssetWriter::ShaderPlatform)));
		}
	});
}

#endif
