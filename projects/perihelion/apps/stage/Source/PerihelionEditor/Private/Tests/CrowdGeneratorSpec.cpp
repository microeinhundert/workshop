#include "Misc/AutomationTest.h"

#include "Animation/Skeleton.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"
#include "DynamicMesh/DynamicVertexSkinWeightsAttribute.h"
#include "Engine/SkeletalMesh.h"
#include "HAL/FileManager.h"
#include "Materials/Material.h"
#include "UObject/Package.h"

#include "Crowd/CrowdAnimation.h"
#include "Crowd/CrowdCast.h"
#include "Crowd/CrowdMeshes.h"
#include "Crowd/CrowdReflection.h"
#include "Crowd/CrowdSkeleton.h"
#include "Crowd/People/FormMesher.h"
#include "Crowd/People/FormShapes.h"
#include "Crowd/People/PersonMesher.h"
#include "Crowd/StandInRig.h"
#include "Kernel/GeneratorContext.h"
#include "Tests/TwoRuns.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the `Crowd` step writes: the same bytes in every run, meshes the engine can draw instanced, and the GPU
 * animation the crowd's part drives. Its two-run cases read the crowd's material `npm run unreal:generate` saved under
 * `Content/`.
 */
BEGIN_DEFINE_SPEC(FCrowdGeneratorSpec, "Perihelion.CrowdGenerator", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A mesh with one LOD, outside every package, built for instancing or not.
 */
static USkeletalMesh& TransientMesh(const TCHAR* Name, const bool bIsOptimizedForInstancing)
{
	USkeletalMesh* const Mesh = NewObject<USkeletalMesh>(GetTransientPackage(), Name);
	Mesh->AddLODInfo().BuildSettings.bOptimizeForInstancing = bIsOptimizedForInstancing;

	return *Mesh;
}

/**
 * The name the two-run Specs write their assets under, in the crowd's folder, which the `Crowd` step's own never take.
 */
static constexpr const TCHAR* SpecName = TEXT("CrowdGeneratorSpec");

/**
 * The file of a crowd asset of a kind (`SK`, `MDT`, `SKM`, `A`) the Specs write.
 */
static FString SpecFile(const TCHAR* Kind)
{
	return Perihelion::TwoRuns::FileOf(Perihelion::CrowdAssets::Path(FString::Printf(TEXT("%s_%s"), Kind, SpecName)));
}

/**
 * The cast's skeleton, a failure being the test's error.
 */
FReferenceSkeleton CastBones()
{
	TValueOrError<FReferenceSkeleton, FString> Bones = Perihelion::CrowdCast::Bones();

	if (Bones.HasError())
	{
		AddError(Bones.GetError());

		return FReferenceSkeleton();
	}

	return Bones.StealValue();
}

/**
 * Writes the crowd's skeleton of the cast under the Specs' name, as the `Crowd` step writes its own; null where it
 * fails, the failure being the test's error.
 */
USkeleton* WriteSkeleton(Perihelion::FGeneratorContext& Run, const FReferenceSkeleton& Bones)
{
	const TValueOrError<Perihelion::CrowdSkeleton::FWritten, FString> Written = Perihelion::CrowdSkeleton::Write(Run, SpecName, Bones);

	if (Written.HasError())
	{
		AddError(Written.GetError());

		return nullptr;
	}

	return Written.GetValue().Skeleton;
}

/**
 * A ball of skin on the head, which the head bone alone holds.
 */
static UE::Geometry::FDynamicMesh3 HeldBall(const FReferenceSkeleton& Bones)
{
	UE::Geometry::FDynamicMesh3 Mesh = Perihelion::FormMesher::Closed([](const FVector& Point) {
		return Perihelion::FormShapes::Ball(Point, FVector(0.0, 0.0, 165.0), 10.0);
	}, FBox(FVector(-12.0, -12.0, 153.0), FVector(12.0, 12.0, 177.0)), 1.0, 2000);
	Mesh.Attributes()->SetNumUVLayers(2);
	Mesh.Attributes()->EnableMaterialID();
	UE::Geometry::FDynamicMeshVertexSkinWeightsAttribute* const Weights = new UE::Geometry::FDynamicMeshVertexSkinWeightsAttribute(&Mesh);
	Mesh.Attributes()->AttachSkinWeightsAttribute(TEXT("Default"), Weights);

	for (const int32 Vertex : Mesh.VertexIndicesItr())
	{
		Weights->SetValue(Vertex, UE::AnimationCore::FBoneWeights::Create({UE::AnimationCore::FBoneWeight(static_cast<FBoneIndexType>(Bones.FindBoneIndex(TEXT("head"))), 1.0f)}));
	}

	return Mesh;
}

END_DEFINE_SPEC(FCrowdGeneratorSpec)

void FCrowdGeneratorSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("A crowd asset saved in two runs"), [this]() {
		AfterEach([]() {
			for (const TCHAR* const Kind : {TEXT("SK"), TEXT("MDT"), TEXT("SKM"), TEXT("A")})
			{
				IFileManager::Get().Delete(*SpecFile(Kind), false, true, true);
			}
		});

		It(TEXT("is the same skeleton and mirror table byte for byte"), [this]() {
			const FReferenceSkeleton Bones = CastBones();
			const TArray<FString> Files = {SpecFile(TEXT("SK")), SpecFile(TEXT("MDT"))};

			/**
			 * Writes the skeleton and its mirror table in a run.
			 */
			const auto Write = [this, &Bones](FGeneratorContext& Run) {
				WriteSkeleton(Run, Bones);
			};

			const TArray<TArray<uint8>> First = TwoRuns::SavedBytes(*this, Files, Write);
			const TArray<TArray<uint8>> Second = TwoRuns::SavedBytes(*this, Files, Write);

			TwoRuns::TestSameBytes(*this, TEXT("The skeleton"), First[0], Second[0]);
			TwoRuns::TestSameBytes(*this, TEXT("The mirror table"), First[1], Second[1]);
		});

		It(TEXT("is the same crowd mesh byte for byte"), [this]() {
			const FReferenceSkeleton Bones = CastBones();
			const TArray<FString> Files = {SpecFile(TEXT("SKM"))};

			/**
			 * Writes a ball held by the head as a crowd mesh with a phone in a run, a failure being the test's error.
			 */
			const auto Write = [this, &Bones](FGeneratorContext& Run) {
				USkeleton* const Skeleton = WriteSkeleton(Run, Bones);
				UMaterialInterface* const Material = Run.FindMaterial(TEXT("M_CrowdClothes"));

				if (!TestNotNull(TEXT("The crowd's cloth"), Material) || !Skeleton)
				{
					return;
				}

				TArray<UMaterialInterface*> Materials;
				Materials.Init(Material, PersonSurfaceCount);
				const TValueOrError<USkeletalMesh*, FString> Mesh = CrowdMeshes::Write(Run, FString::Printf(TEXT("SKM_%s"), SpecName), HeldBall(Bones), Bones, *Skeleton, Materials, true);

				if (Mesh.HasError())
				{
					AddError(Mesh.GetError());
				}
			};

			TwoRuns::TestSameBytes(*this, TEXT("The mesh"), TwoRuns::SavedBytes(*this, Files, Write)[0], TwoRuns::SavedBytes(*this, Files, Write)[0]);
		});

		It(TEXT("is the same clip byte for byte"), [this]() {
			const FReferenceSkeleton Bones = CastBones();
			const TArray<FString> Files = {SpecFile(TEXT("A"))};

			/**
			 * Writes a clip on the cast's skeleton in a run.
			 */
			const auto Write = [this, &Bones](FGeneratorContext& Run) {
				USkeleton* const Skeleton = WriteSkeleton(Run, Bones);

				if (!Skeleton)
				{
					return;
				}

				// A bob of the root over one beat: any motion does, the clip's identities are what is checked.
				const FReferenceSkeleton& Written = Skeleton->GetReferenceSkeleton();
				WriteClip(Run, CrowdAssets::Path(FString::Printf(TEXT("A_%s"), SpecName)), *Skeleton, 1, [&Written](const double Beat) {
					TArray<FTransform> Pose = Written.GetRefBonePose();
					Pose[0].AddToTranslation(FVector(0.0, 0.0, 5.0 * OnBeat(Beat)));

					return Pose;
				});
			};

			TwoRuns::TestSameBytes(*this, TEXT("The clip"), TwoRuns::SavedBytes(*this, Files, Write)[0], TwoRuns::SavedBytes(*this, Files, Write)[0]);
		});
	});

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

		It(TEXT("needs a material for instanced skinned meshes, which the engine otherwise swaps for its default"), [this]() {
			UMaterial* const Material = NewObject<UMaterial>(GetTransientPackage(), TEXT("M_NotForCrowds"));
			Material->SetUsageByFlag(MATUSAGE_SkeletalMesh, true);
			Material->SetUsageByFlag(MATUSAGE_Nanite, true);

			TestEqual(TEXT("The usages it lacks"), CrowdMeshes::MissingUsages(*Material), FString(TEXT("bUsedWithInstancedSkinnedMesh")));

			Material->SetUsageByFlag(MATUSAGE_InstancedSkinnedMesh, true);
			Material->SetUsageByFlag(MATUSAGE_Nanite, false);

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
