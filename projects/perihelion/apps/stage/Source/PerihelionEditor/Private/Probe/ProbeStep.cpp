#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Materials/Material.h"

#include "Finish.h"
#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Kernel/MeshAssetWriter.h"
#include "Kernel/TransientDynamicMesh.h"
#include "Probe/ProbeMap.h"
#include "Probe/ProbeModel.h"
#include "StageAssets.h"

namespace Perihelion::Probe
{
	namespace
	{
		/** A material instance of the probe: its name, its parent's and its values. */
		struct FProbeInstance
		{
			const TCHAR* Name;
			const TCHAR* Parent;
			FMaterialInstanceSpec Spec;
		};

		/** A mesh of the probe: its name, how it is modelled and whether its fallback keeps every triangle. */
		struct FProbeMesh
		{
			const TCHAR* Name;
			void (*Model)(const FTransientDynamicMesh& Mesh);
			bool bKeepsEveryTriangle = false;
		};

		/** The finishes' slots, each drawn with the probe's material for it, so the probe needs no finish materials of its own. */
		TArray<FMeshSlot> Slots()
		{
			const TPair<EFinish, const TCHAR*> ProbeMaterials[] = {
				{EFinish::BrushedAluminium, TEXT("MI_ProbeSteel")},
				{EFinish::CoatedBody, TEXT("MI_ProbeCabinet")},
				{EFinish::Matte, TEXT("MI_ProbeFloor")},
				{EFinish::PerforatedGrille, TEXT("MI_ProbeGrille")},
				{EFinish::WaveformScreen, TEXT("MI_ProbeLedWall")},
			};

			TArray<FMeshSlot> Slots = MeshAssetWriter::FinishSlots();

			for (const TPair<EFinish, const TCHAR*>& Material : ProbeMaterials)
			{
				Slots[FinishMaterialId(Material.Key)].Material = Material.Value;
			}

			return Slots;
		}

		/** The probe's surface: a lit surface whose instances set its colour, metal and roughness. */
		FMaterialSpec SurfaceSpec()
		{
			return {
				.Usages = {MATUSAGE_Nanite},
				.Inputs =
					{
						MaterialInputs::VectorParameter(TEXT("BaseColor"), FLinearColor(0.5f, 0.5f, 0.5f)),
						MaterialInputs::ScalarParameter(TEXT("Metallic"), 0.0f),
						MaterialInputs::ScalarParameter(TEXT("Roughness"), 0.5f),
					},
				.Outputs =
					{
						{MP_BaseColor, TEXT("return BaseColor.rgb;")},
						{MP_Metallic, TEXT("return Metallic;")},
						{MP_Roughness, TEXT("return Roughness;")},
					},
			};
		}

		/** The probe's LED wall: round pixels that pulse on the show's kick. */
		FMaterialSpec LedWallSpec()
		{
			return {
				.Usages = {MATUSAGE_Nanite},
				.Include = {TEXT("ProbeLedWall.ush")},
				.Inputs =
					{
						MaterialInputs::TextureCoordinate(TEXT("Coordinates"), 0),
						MaterialInputs::VectorParameter(TEXT("Colour"), FLinearColor(1.0f, 2.0f, 4.0f)),
					},
				.Outputs =
					{
						{MP_BaseColor, TEXT("return float3(0.01, 0.01, 0.01);")},
						{MP_EmissiveColor, TEXT("return PerihelionProbeLedWallEmission(Coordinates, Colour.rgb, Show);")},
					},
			};
		}
	}
}

// The probe scene: a deck, an LED wall, pillars, loudspeakers and a truss modelled with Geometry Script, lit by five spots, which proves the Generator, Nanite and the capture end to end until
// the stage's own map replaces it.
PERIHELION_GENERATOR_STEP(Probe, Perihelion::StepOrder::Map)
{
	using namespace Perihelion;

	for (const TPair<const TCHAR*, FMaterialSpec>& Material : {TPair<const TCHAR*, FMaterialSpec>(TEXT("M_ProbeSurface"), Probe::SurfaceSpec()), TPair<const TCHAR*, FMaterialSpec>(TEXT("M_ProbeLedWall"), Probe::LedWallSpec())})
	{
		const TValueOrError<UMaterial*, FString> Written = MaterialAssetWriter::WriteMaterial(Context, Material.Key, Material.Value);

		if (Written.HasError())
		{
			return MakeError(Written.GetError());
		}
	}

	const Probe::FProbeInstance Instances[] = {
		{TEXT("MI_ProbeFloor"), TEXT("M_ProbeSurface"), {.Scalars = {{TEXT("Roughness"), 0.12f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.02f, 0.02f, 0.022f)}}}},
		{TEXT("MI_ProbeSteel"), TEXT("M_ProbeSurface"), {.Scalars = {{TEXT("Metallic"), 1.0f}, {TEXT("Roughness"), 0.35f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.56f, 0.57f, 0.58f)}}}},
		{TEXT("MI_ProbeCabinet"), TEXT("M_ProbeSurface"), {.Scalars = {{TEXT("Roughness"), 0.7f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.03f, 0.03f, 0.03f)}}}},
		{TEXT("MI_ProbeGrille"), TEXT("M_ProbeSurface"), {.Scalars = {{TEXT("Metallic"), 1.0f}, {TEXT("Roughness"), 0.6f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.05f, 0.05f, 0.05f)}}}},
		{TEXT("MI_ProbeLedWall"), TEXT("M_ProbeLedWall"), {.Vectors = {{TEXT("Colour"), FLinearColor(1.0f, 2.0f, 4.0f)}}}},
	};

	for (const Probe::FProbeInstance& Instance : Instances)
	{
		const TValueOrError<UMaterialInstanceConstant*, FString> Written = MaterialAssetWriter::WriteMaterialInstance(Context, Instance.Name, Instance.Parent, Instance.Spec);

		if (Written.HasError())
		{
			return MakeError(Written.GetError());
		}
	}

	const Probe::FProbeMesh Models[] = {
		{TEXT("SM_ProbeFloor"), &ProbeModel::Deck},
		{TEXT("SM_ProbeLedWall"), &ProbeModel::LedWall},
		{TEXT("SM_ProbePillar"), &ProbeModel::Pillar},
		{TEXT("SM_ProbeSpeaker"), &ProbeModel::Speaker},
		{TEXT("SM_ProbeTruss"), &ProbeModel::Truss, true},
	};

	const TArray<FMeshSlot> Slots = Probe::Slots();
	TArray<UStaticMesh*> Meshes;

	for (const Probe::FProbeMesh& Model : Models)
	{
		const FTransientDynamicMesh Mesh;
		Model.Model(Mesh);

		const TValueOrError<UStaticMesh*, FString> Written = DynamicMeshAssetWriter::WriteStaticMesh(Context, Model.Name, Mesh, Slots, {.bKeepsEveryTriangle = Model.bKeepsEveryTriangle});

		if (Written.HasError())
		{
			return MakeError(Written.GetError());
		}

		Meshes.Add(Written.GetValue());
	}

	ProbeMap::Populate(Context.NewMap(StageAssets::MapPath), {*Meshes[0], *Meshes[1], *Meshes[2], *Meshes[3], *Meshes[4]});

	return MakeValue();
}
