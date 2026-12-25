#include "Misc/AutomationTest.h"

#include "Engine/SkeletalMesh.h"
#include "HAL/IConsoleManager.h"
#include "Rendering/SkeletalMeshModel.h"
#include "Rendering/SkeletalMeshRenderData.h"

#include "Crowd/People/PersonDesign.h"
#include "Crowd/People/PersonSkeleton.h"
#include "PerihelionCrowd.h"
#include "PerihelionPerformer.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The bodies `npm run unreal:generate` saved under `Content/`: the spec runs after a generate.
 */
BEGIN_DEFINE_SPEC(FCrowdBodiesSpec, "Perihelion.CrowdBodies", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The generated crowd.
 */
UPerihelionCrowd* Crowd = nullptr;

/**
 * Every mesh a person is drawn with near the lens, the performer's too.
 */
TArray<USkeletalMesh*> Near;

/**
 * Every mesh the crowd's instances are drawn with.
 */
TArray<USkeletalMesh*> Far;

/**
 * How many triangles a mesh has.
 */
static int32 TrianglesOf(const USkeletalMesh& Mesh)
{
	int32 Triangles = 0;

	for (const FSkelMeshSection& Section : Mesh.GetImportedModel()->LODModels[0].Sections)
	{
		Triangles += static_cast<int32>(Section.NumTriangles);
	}

	return Triangles;
}

/**
 * The slots of a mesh's sections that a condition on the section holds for, by name.
 */
static TArray<FString> SlotsWhere(const USkeletalMesh& Mesh, const TFunctionRef<bool(const FSkelMeshRenderSection& Section)>& Meets)
{
	TArray<FString> Slots;

	for (const FSkelMeshRenderSection& Section : Mesh.GetResourceForRendering()->LODRenderData[0].RenderSections)
	{
		if (Meets(Section))
		{
			Slots.Add(Mesh.GetMaterials()[Section.MaterialIndex].MaterialSlotName.ToString());
		}
	}

	return Slots;
}

END_DEFINE_SPEC(FCrowdBodiesSpec)

void FCrowdBodiesSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		Crowd = LoadObject<UPerihelionCrowd>(nullptr, *FString::Printf(TEXT("%s.%s"), *CrowdAssets::Path(CrowdAssets::Crowd), CrowdAssets::Crowd), nullptr, LOAD_NoWarn | LOAD_Quiet);
		const UPerihelionPerformer* const Performer = LoadObject<UPerihelionPerformer>(nullptr, *FString::Printf(TEXT("%s.%s"), *CrowdAssets::Path(PerformerAssets::Performer), PerformerAssets::Performer), nullptr, LOAD_NoWarn | LOAD_Quiet);
		Near.Reset();
		Far.Reset();

		if (!TestNotNull(TEXT("The crowd (run `npm run unreal:generate`)"), Crowd) || !TestNotNull(TEXT("The performer"), Performer))
		{
			return;
		}

		for (const FPerihelionCrowdBody& Body : Crowd->Bodies)
		{
			Near.Append({Body.ActorMesh, Body.ActorPhoneMesh});
			Far.Append({Body.Mesh, Body.PhoneMesh});
		}

		Near.Add(Performer->Mesh);
	});

	Describe(TEXT("The saved crowd"), [this]() {
		It(TEXT("has a body for every design, women shorter than men"), [this]() {
			if (!TestEqual(TEXT("Bodies"), Crowd->Bodies.Num(), CrowdDesigns().Num()))
			{
				return;
			}

			for (int32 Body = 0; Body < Crowd->Bodies.Num(); ++Body)
			{
				const bool bIsWoman = CrowdDesigns()[Body].Shape.Feminine > 0.5;
				TestTrue(FString::Printf(TEXT("%s's kind is %.2f m tall"), CrowdDesigns()[Body].Name, Crowd->Bodies[Body].TypicalHeightMetres), bIsWoman ? Crowd->Bodies[Body].TypicalHeightMetres < 1.72f : Crowd->Bodies[Body].TypicalHeightMetres > 1.74f);
			}
		});

		It(TEXT("gives everyone near the lens skin, eyes, hair and clothes of their own surface, and a face that can move"), [this]() {
			for (const USkeletalMesh* const Mesh : Near)
			{
				const TArray<FString> Slots = SlotsWhere(*Mesh, [](const FSkelMeshRenderSection& Section) {
					return Section.NumTriangles > 0;
				});

				for (const TCHAR* const Slot : {TEXT("Skin"), TEXT("Eyes"), TEXT("Hair"), TEXT("Clothes")})
				{
					TestTrue(FString::Printf(TEXT("%s has %s"), *Mesh->GetName(), Slot), Slots.Contains(Slot));
				}

				for (const TCHAR* const Bone : {PersonSkeleton::Jaw, PersonSkeleton::Eyes[0], PersonSkeleton::Eyes[1], PersonSkeleton::Lids[0], PersonSkeleton::Lids[1]})
				{
					TestTrue(FString::Printf(TEXT("%s has the bone %s"), *Mesh->GetName(), Bone), Mesh->GetRefSkeleton().FindBoneIndex(Bone) != INDEX_NONE);
				}
			}
		});

		// Light would end on a card of hair as on a board.
		It(TEXT("keeps hair and lenses out of ray tracing, on the performer, whom rays see, above all"), [this]() {
			for (const USkeletalMesh* const Mesh : Near)
			{
				const TArray<FString> Slots = SlotsWhere(*Mesh, [](const FSkelMeshRenderSection& Section) {
					return Section.bVisibleInRayTracing;
				});
				TestFalse(FString::Printf(TEXT("%s shows rays its hair"), *Mesh->GetName()), Slots.Contains(TEXT("Hair")) || Slots.Contains(TEXT("Lenses")) || Slots.Contains(TEXT("Locks")));
				TestTrue(FString::Printf(TEXT("%s shows rays its clothes"), *Mesh->GetName()), Slots.Contains(TEXT("Clothes")));
			}
		});

		It(TEXT("keeps the crowd out of ray tracing"), [this]() {
			const IConsoleVariable* const Switch = IConsoleManager::Get().FindConsoleVariable(TEXT("Perihelion.Crowd.RayTracing"));

			if (TestNotNull(TEXT("The switch"), Switch))
			{
				TestEqual(TEXT("Its value"), Switch->GetInt(), 0);
			}
		});

		// The design sheet's budget for the two tiers.
		It(TEXT("spends at most 230,000 triangles on a person near the lens and 26,000 on one of the crowd"), [this]() {
			for (const USkeletalMesh* const Mesh : Near)
			{
				TestTrue(FString::Printf(TEXT("%s has %d triangles"), *Mesh->GetName(), TrianglesOf(*Mesh)), TrianglesOf(*Mesh) <= 230000);
			}

			for (const USkeletalMesh* const Mesh : Far)
			{
				TestTrue(FString::Printf(TEXT("%s has %d triangles"), *Mesh->GetName(), TrianglesOf(*Mesh)), TrianglesOf(*Mesh) <= 26000);
			}
		});

		// Cut-out hair on every head cost 25 ms a frame at the Floor.
		It(TEXT("cuts nothing out of the crowd's meshes, whose hair is solid locks"), [this]() {
			for (const USkeletalMesh* const Mesh : Far)
			{
				const TArray<FString> Slots = SlotsWhere(*Mesh, [](const FSkelMeshRenderSection& Section) {
					return Section.NumTriangles > 0;
				});
				TestFalse(FString::Printf(TEXT("%s has cards"), *Mesh->GetName()), Slots.Contains(TEXT("Hair")));
				TestTrue(FString::Printf(TEXT("%s has locks or is shorn"), *Mesh->GetName()), Slots.Contains(TEXT("Locks")) || Mesh->GetName().Contains(TEXT("Marek")));
			}
		});
	});
}

#endif
