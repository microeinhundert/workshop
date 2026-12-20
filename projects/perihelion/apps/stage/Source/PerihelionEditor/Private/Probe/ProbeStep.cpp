#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Materials/Material.h"

#include "Finish.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Kernel/MeshAssembly.h"
#include "Kernel/MeshAssetWriter.h"
#include "Kernel/ThreePrimitives.h"
#include "Kernel/TrussLattice.h"
#include "Probe/ProbeMap.h"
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

		/** Every finish's slot drawn with one material: the probe gives each of its meshes a single look. */
		TArray<FMeshSlot> SingleMaterial(const TCHAR* Material)
		{
			TArray<FMeshSlot> Slots;

			for (int32 Finish = 0; Finish < FinishCount; ++Finish)
			{
				Slots.Add({.Slot = FinishName(static_cast<EFinish>(Finish)), .Material = Material});
			}

			return Slots;
		}

		/** The probe's surface: a lit surface whose instances set its colour, metal, roughness and glow. */
		FMaterialSpec SurfaceSpec()
		{
			return {
				.Usages = {MATUSAGE_Nanite},
				.Inputs =
					{
						MaterialInputs::VectorParameter(TEXT("BaseColor"), FLinearColor(0.5f, 0.5f, 0.5f)),
						MaterialInputs::VectorParameter(TEXT("Emissive"), FLinearColor::Black),
						MaterialInputs::ScalarParameter(TEXT("Metallic"), 0.0f),
						MaterialInputs::ScalarParameter(TEXT("Roughness"), 0.5f),
					},
				.Outputs =
					{
						{MP_BaseColor, TEXT("return BaseColor.rgb;")},
						{MP_EmissiveColor, TEXT("return Emissive.rgb;")},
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

		/** Writes a mesh, passing on the writer's failure. */
		TValueOrError<UStaticMesh*, FString> WriteMesh(FGeneratorContext& Context, const TCHAR* Name, const FMeshAssembly& Assembly, const TCHAR* Material, const bool bKeepsEveryTriangle = false)
		{
			return MeshAssetWriter::WriteStaticMesh(Context, Name, Assembly.Done(), SingleMaterial(Material), {.bKeepsEveryTriangle = bKeepsEveryTriangle});
		}
	}
}

// The probe scene: a floor, an LED wall, pillars, speakers and a truss built through the kernel, lit by five spots, which proves the Generator, Nanite and the capture end to end until the
// stage's own map replaces it.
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

	const FTessellation Tessellation;

	FMeshAssembly Floor(Tessellation);
	Floor.Add(ThreePrimitives::Box(60.0, 0.2, 50.0), EFinish::Matte);

	FMeshAssembly LedWall(Tessellation);
	LedWall.Add(ThreePrimitives::Box(26.0, 17.0, 0.3), EFinish::WaveformScreen);

	FMeshAssembly Pillar(Tessellation);
	Pillar.Add(ThreePrimitives::Cylinder(0.4, 0.4, 6.0, Tessellation.Radial(32)), EFinish::BrushedAluminium, FVector(0.0, 3.0, 0.0));

	FMeshAssembly Speaker(Tessellation);
	Speaker.Pad(FVector(0.0, 1.5, 0.0), FVector(1.6, 3.0, 2.0), 0.04, EFinish::CoatedBody);

	FMeshAssembly Truss(Tessellation);
	TrussLattice::Append(Truss, 24.0);

	const TValueOrError<UStaticMesh*, FString> Meshes[] = {
		Probe::WriteMesh(Context, TEXT("SM_ProbeFloor"), Floor, TEXT("MI_ProbeFloor")),
		Probe::WriteMesh(Context, TEXT("SM_ProbeLedWall"), LedWall, TEXT("MI_ProbeLedWall")),
		Probe::WriteMesh(Context, TEXT("SM_ProbePillar"), Pillar, TEXT("MI_ProbeSteel")),
		Probe::WriteMesh(Context, TEXT("SM_ProbeSpeaker"), Speaker, TEXT("MI_ProbeCabinet")),
		Probe::WriteMesh(Context, TEXT("SM_ProbeTruss"), Truss, TEXT("MI_ProbeSteel"), true),
	};

	for (const TValueOrError<UStaticMesh*, FString>& Mesh : Meshes)
	{
		if (Mesh.HasError())
		{
			return MakeError(Mesh.GetError());
		}
	}

	ProbeMap::Populate(Context.NewMap(StageAssets::MapPath), {*Meshes[0].GetValue(), *Meshes[1].GetValue(), *Meshes[2].GetValue(), *Meshes[3].GetValue(), *Meshes[4].GetValue()});

	return MakeValue();
}
