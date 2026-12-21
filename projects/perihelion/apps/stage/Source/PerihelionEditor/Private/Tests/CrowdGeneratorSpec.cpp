#include "Misc/AutomationTest.h"

#include "Engine/SkeletalMesh.h"
#include "Materials/Material.h"
#include "UObject/Package.h"

#include "Crowd/CrowdAnimation.h"
#include "Crowd/CrowdMeshes.h"
#include "Crowd/CrowdReflection.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FCrowdGeneratorSpec, "Perihelion.CrowdGenerator", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** A mesh with one LOD, outside every package, built for instancing or not. */
static USkeletalMesh& TransientMesh(const TCHAR* Name, const bool bIsOptimizedForInstancing)
{
	USkeletalMesh* const Mesh = NewObject<USkeletalMesh>(GetTransientPackage(), Name);
	Mesh->AddLODInfo().BuildSettings.bOptimizeForInstancing = bIsOptimizedForInstancing;

	return *Mesh;
}

END_DEFINE_SPEC(FCrowdGeneratorSpec)

void FCrowdGeneratorSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("A crowd mesh"), [this]() {
		It(TEXT("fails without instancing, naming the mesh and the setting"), [this]() {
			const TOptional<FString> Error = CrowdMeshes::CheckInstancing(TransientMesh(TEXT("SKM_NotForInstancing"), false));

			if (TestTrue(TEXT("A failure"), Error.IsSet()))
			{
				TestTrue(*Error.GetValue(), Error->Contains(TEXT("SKM_NotForInstancing")) && Error->Contains(TEXT("bOptimizeForInstancing")));
			}
		});

		It(TEXT("fails without Nanite data, naming the mesh and the setting"), [this]() {
			const TOptional<FString> Error = CrowdMeshes::CheckInstancing(TransientMesh(TEXT("SKM_WithoutNanite"), true));

			if (TestTrue(TEXT("A failure"), Error.IsSet()))
			{
				TestTrue(*Error.GetValue(), Error->Contains(TEXT("SKM_WithoutNanite")) && Error->Contains(TEXT("NaniteSettings.bEnabled")));
			}
		});

		It(TEXT("marks each bone's vertices with the part of the person it moves"), [this]() {
			TestTrue(TEXT("The upper arm's twist"), CrowdMeshes::RegionOfBone(TEXT("upperarm_twist_01_l")) == CrowdMeshes::ERegion::UpperArm);
			TestTrue(TEXT("The forearm"), CrowdMeshes::RegionOfBone(TEXT("lowerarm_r")) == CrowdMeshes::ERegion::Forearm);
			TestTrue(TEXT("The thigh"), CrowdMeshes::RegionOfBone(TEXT("thigh_twist_01_r")) == CrowdMeshes::ERegion::Bottom);
			TestTrue(TEXT("The calf"), CrowdMeshes::RegionOfBone(TEXT("calf_l")) == CrowdMeshes::ERegion::Calf);
			TestTrue(TEXT("The toes"), CrowdMeshes::RegionOfBone(TEXT("ball_r")) == CrowdMeshes::ERegion::Shoes);
			TestTrue(TEXT("The chest"), CrowdMeshes::RegionOfBone(TEXT("spine_05")) == CrowdMeshes::ERegion::Top);
			TestTrue(TEXT("A finger"), CrowdMeshes::RegionOfBone(TEXT("index_02_l")) == CrowdMeshes::ERegion::Skin);
			TestTrue(TEXT("The neck"), CrowdMeshes::RegionOfBone(TEXT("neck_01")) == CrowdMeshes::ERegion::Skin);
		});

		It(TEXT("needs a material for instanced skinned meshes, which the engine otherwise swaps for its default"), [this]() {
			UMaterial* const Material = NewObject<UMaterial>(GetTransientPackage(), TEXT("M_NotForCrowds"));
			Material->bUsedWithSkeletalMesh = true;
			Material->bUsedWithNanite = true;

			TestEqual(TEXT("The usages it lacks"), CrowdMeshes::MissingUsages(*Material), FString(TEXT("bUsedWithInstancedSkinnedMesh")));

			Material->bUsedWithInstancedSkinnedMesh = true;
			Material->bUsedWithNanite = false;

			TestEqual(TEXT("The usages it lacks without Nanite"), CrowdMeshes::MissingUsages(*Material), FString(TEXT("bUsedWithNanite")));
		});
	});

	Describe(TEXT("A crowd mesh's animation"), [this]() {
		It(TEXT("weighs every layer fully in the asset, which the renderer multiplies into every track's weight"), [this]() {
			const TArray<FAnimSequenceTransformProviderLayer> Layers = CrowdAnimation::Layers(TEXT("Arms"));

			if (!TestEqual(TEXT("Layers"), Layers.Num(), CrowdAssets::LayerCount))
			{
				return;
			}

			for (int32 Layer = 0; Layer < Layers.Num(); ++Layer)
			{
				TestEqual(FString::Printf(TEXT("Layer %d's weight"), Layer), Layers[Layer].Weight, 1.0f);
			}
		});

		It(TEXT("masks the arm layers to the arms, and nothing else"), [this]() {
			const TArray<FAnimSequenceTransformProviderLayer> Layers = CrowdAnimation::Layers(TEXT("Arms"));

			for (int32 Layer = 0; Layer < Layers.Num(); ++Layer)
			{
				TestEqual(FString::Printf(TEXT("Layer %d's mask"), Layer), Layers[Layer].BoneMaskProfileName, CrowdAssets::IsArmsLayer(static_cast<CrowdAssets::ELayer>(Layer)) ? FName(TEXT("Arms")) : FName(NAME_None));
			}

			TestTrue(TEXT("The body layer is the engine's default override layer"), Layers[0].BlendMode == FAnimSequenceTransformProviderLayer().BlendMode);
		});

		It(TEXT("lists each motion plain and mirrored where a track looks it up"), [this]() {
			TArray<FPerihelionCrowdMotionClip> Repertoire;
			Repertoire.SetNum(PerihelionCrowdMotionCount);
			const TArray<FAnimSequenceTransformProviderSequence> Sequences = CrowdAnimation::Sequences(Repertoire);

			if (!TestEqual(TEXT("Sequences"), Sequences.Num(), 2 * PerihelionCrowdMotionCount))
			{
				return;
			}

			for (int32 Motion = 0; Motion < PerihelionCrowdMotionCount; ++Motion)
			{
				for (const bool bIsMirrored : {false, true})
				{
					TestEqual(FString::Printf(TEXT("Motion %d %s"), Motion, bIsMirrored ? TEXT("mirrored") : TEXT("plain")), Sequences[CrowdAssets::SequenceOf(static_cast<EPerihelionCrowdMotion>(Motion), bIsMirrored)].bMirrored, bIsMirrored);
				}
			}
		});
	});

	Describe(TEXT("An engine asset's hidden field"), [this]() {
		It(TEXT("fails when missing, naming the asset and the field"), [this]() {
			USkeletalMesh& Mesh = TransientMesh(TEXT("SKM_WithoutField"), true);
			TValueOrError<void, FString> Set = CrowdReflection::Set(Mesh, TEXT("NoSuchField"), 1.0f);

			if (TestTrue(TEXT("A failure"), Set.HasError()))
			{
				TestTrue(*Set.GetError(), Set.GetError().Contains(TEXT("SKM_WithoutField")) && Set.GetError().Contains(TEXT("NoSuchField")));
			}
		});

		It(TEXT("sets a field of its own type and refuses another type"), [this]() {
			USkeletalMesh& Mesh = TransientMesh(TEXT("SKM_WithField"), true);
			TestFalse(TEXT("A flag set"), CrowdReflection::Set(Mesh, TEXT("bHasVertexColors"), true).HasError());
			TestTrue(TEXT("A flag set as a vector"), CrowdReflection::Set(Mesh, TEXT("bHasVertexColors"), FVector::ZeroVector).HasError());
		});
	});
}

#endif
