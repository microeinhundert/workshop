#include "Crowd/CrowdMeshes.h"

#include "AssetCompilingManager.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/SkinnedAssetCommon.h"
#include "Materials/Material.h"
#include "MeshDescription.h"
#include "Rendering/SkeletalMeshModel.h"
#include "Rendering/SkeletalMeshRenderData.h"
#include "SkinWeightsAttributesRef.h"
#include "StaticMeshAttributes.h"

#include "Kernel/GeneratorContext.h"
#include "PerihelionCrowd.h"

namespace Perihelion::CrowdMeshes
{
	namespace
	{
		/**
		 * How wide a phone is across the hand, centimetres.
		 */
		constexpr float PhoneWidth = 7.2f;

		/**
		 * How long it is along the fingers, centimetres.
		 */
		constexpr float PhoneLength = 15.0f;

		/**
		 * How thick it is, centimetres.
		 */
		constexpr float PhoneThickness = 0.8f;

		/**
		 * How far along the fingers from the right wrist the phone's middle sits, centimetres.
		 */
		constexpr float PhoneAlongFingers = 8.5f;

		/**
		 * How far off the bones the phone's back lies on the palm's side, centimetres.
		 */
		constexpr float PhoneOffPalm = 1.6f;

		/**
		 * The share of a head's height from its bone to its crown above which the head is hair.
		 */
		constexpr float CrownShare = 0.55f;

		/**
		 * The share of that height above which the back of the head is hair.
		 */
		constexpr float NapeShare = 0.2f;

		/**
		 * How far behind the head bone the back of the head starts, centimetres.
		 */
		constexpr float BackOfHead = 1.5f;

		/**
		 * The skin weights of a skeletal mesh's description, each a bone index and weight packed into an int32, under
		 * the name the engine registers its default profile as: read through the attribute itself, since the skeletal
		 * attributes' accessors live in a module the editor module does not link.
		 */
		TVertexAttributesRef<TArrayAttribute<int32>> SkinWeights(FMeshDescription& Description)
		{
			return Description.VertexAttributes().GetAttributesRef<TArrayAttribute<int32>>(TEXT("SkinWeights"));
		}

		/**
		 * The reference pose's component transforms, bone by bone.
		 */
		TArray<FTransform> ReferenceComponents(const FReferenceSkeleton& Bones)
		{
			TArray<FTransform> Components;
			Components.SetNum(Bones.GetNum());

			for (int32 Bone = 0; Bone < Bones.GetNum(); ++Bone)
			{
				const int32 Parent = Bones.GetParentIndex(Bone);
				Components[Bone] = Parent == INDEX_NONE ? Bones.GetRefBonePose()[Bone] : Bones.GetRefBonePose()[Bone] * Components[Parent];
			}

			return Components;
		}

		/**
		 * The bone that moves a vertex most.
		 */
		int32 DominantBone(const TVertexAttributesRef<TArrayAttribute<int32>>& Weights, const FVertexID Vertex)
		{
			int32 Bone = 0;
			float Heaviest = -1.0f;

			for (const int32 Packed : Weights.Get(Vertex))
			{
				const UE::AnimationCore::FBoneWeight Weight = UE::AnimationCore::FBoneWeight::FromInt32(Packed);

				if (Weight.GetWeight() > Heaviest)
				{
					Heaviest = Weight.GetWeight();
					Bone = Weight.GetBoneIndex();
				}
			}

			return Bone;
		}

		/**
		 * Marks every vertex instance with its region in the second UV channel.
		 */
		void PaintRegions(FMeshDescription& Description, const FReferenceSkeleton& Bones)
		{
			FStaticMeshAttributes Attributes(Description);
			const TVertexAttributesRef<FVector3f> Positions = Attributes.GetVertexPositions();
			const TVertexAttributesRef<TArrayAttribute<int32>> Weights = SkinWeights(Description);
			TVertexInstanceAttributesRef<FVector2f> UVs = Attributes.GetVertexInstanceUVs();
			UVs.SetNumChannels(FMath::Max(2, UVs.GetNumChannels()));

			const TArray<FTransform> Components = ReferenceComponents(Bones);
			const int32 Head = Bones.FindBoneIndex(TEXT("head"));
			const FVector3f HeadAt = FVector3f(Components[Head].GetLocation());
			const FVector Toes = Components[Bones.FindBoneIndex(TEXT("ball_l"))].GetLocation() - Components[Bones.FindBoneIndex(TEXT("foot_l"))].GetLocation();
			const FVector3f Forward = FVector3f(FVector(Toes.X, Toes.Y, 0.0).GetSafeNormal());

			TArray<ERegion> VertexRegions;
			VertexRegions.SetNumUninitialized(Description.Vertices().GetArraySize());
			float Crown = HeadAt.Z;

			for (const FVertexID Vertex : Description.Vertices().GetElementIDs())
			{
				const int32 Bone = DominantBone(Weights, Vertex);
				VertexRegions[Vertex] = RegionOfBone(Bones.GetBoneName(Bone).ToString());
				Crown = Bone == Head ? FMath::Max(Crown, Positions[Vertex].Z) : Crown;
			}

			// The head's hair: its crown, and the back of the head down toward the nape.
			for (const FVertexID Vertex : Description.Vertices().GetElementIDs())
			{
				const FVector3f Position = Positions[Vertex];
				const float Height = (Position.Z - HeadAt.Z) / FMath::Max(Crown - HeadAt.Z, 1.0f);
				const bool bIsBack = FVector3f::DotProduct(Position - HeadAt, Forward) < -BackOfHead;
				const bool bIsHead = DominantBone(Weights, Vertex) == Head;
				VertexRegions[Vertex] = bIsHead && (Height > CrownShare || (bIsBack && Height > NapeShare)) ? ERegion::Hair : VertexRegions[Vertex];
			}

			for (const FVertexInstanceID Instance : Description.VertexInstances().GetElementIDs())
			{
				const ERegion Region = VertexRegions[Description.GetVertexInstanceVertex(Instance)];
				UVs.Set(Instance, 1, FVector2f((static_cast<float>(Region) + 0.5f) / RegionScale, 0.5f));
			}
		}

		/**
		 * Adds a phone held in the right hand's palm, skinned to the hand, its screen facing out of the palm.
		 */
		TOptional<FString> AddPhone(FMeshDescription& Description, const FReferenceSkeleton& Bones, const FString& Owner)
		{
			const int32 Hand = Bones.FindBoneIndex(TEXT("hand_r"));
			const int32 Knuckle = Bones.FindBoneIndex(TEXT("middle_01_r"));
			const int32 IndexFinger = Bones.FindBoneIndex(TEXT("index_01_r"));
			const int32 LittleFinger = Bones.FindBoneIndex(TEXT("pinky_01_r"));

			if (Hand == INDEX_NONE || Knuckle == INDEX_NONE || IndexFinger == INDEX_NONE || LittleFinger == INDEX_NONE)
			{
				return FString::Printf(TEXT("The body %s has no right hand with fingers (hand_r, middle_01_r, index_01_r, pinky_01_r) to hold a phone."), *Owner);
			}

			// The hand's frame in the reference pose: the fingers from the wrist to the knuckles, across from the
			// little finger to the index, the palm the side the fingers close toward.
			const TArray<FTransform> Components = ReferenceComponents(Bones);
			const FVector Wrist = Components[Hand].GetLocation();
			const FVector3f Fingers = FVector3f((Components[Knuckle].GetLocation() - Wrist).GetSafeNormal());
			const FVector3f Across = FVector3f((Components[IndexFinger].GetLocation() - Components[LittleFinger].GetLocation()).GetSafeNormal());
			FVector3f Palm = FVector3f::CrossProduct(Fingers, Across).GetSafeNormal();
			Palm = Palm.Z > 0.0f ? -Palm : Palm;
			const FVector3f Side = FVector3f::CrossProduct(Palm, Fingers).GetSafeNormal();
			const FVector3f Centre = FVector3f(Wrist) + Fingers * PhoneAlongFingers + Palm * (PhoneOffPalm + 0.5f * PhoneThickness);

			FStaticMeshAttributes Attributes(Description);
			TVertexAttributesRef<FVector3f> Positions = Attributes.GetVertexPositions();
			TVertexAttributesRef<TArrayAttribute<int32>> Weights = SkinWeights(Description);
			TVertexInstanceAttributesRef<FVector2f> UVs = Attributes.GetVertexInstanceUVs();
			TVertexInstanceAttributesRef<FVector3f> Normals = Attributes.GetVertexInstanceNormals();
			TVertexInstanceAttributesRef<FVector3f> Tangents = Attributes.GetVertexInstanceTangents();
			TVertexInstanceAttributesRef<float> Signs = Attributes.GetVertexInstanceBinormalSigns();
			const FPolygonGroupID Group = Description.PolygonGroups().GetFirstValidID();
			const UE::AnimationCore::FBoneWeight HeldByHand(static_cast<FBoneIndexType>(Hand), 1.0f);

			// The box's six faces, each a quad of its own corners so its edges stay sharp: the face out of the palm is
			// the screen.
			const FVector3f Half(0.5f * PhoneLength, 0.5f * PhoneWidth, 0.5f * PhoneThickness);
			const FVector3f Axes[3] = {Fingers, Side, Palm};

			for (int32 Axis = 0; Axis < 3; ++Axis)
			{
				for (const float Sign : {1.0f, -1.0f})
				{
					const FVector3f Normal = Axes[Axis] * Sign;
					const FVector3f U = Axes[(Axis + 1) % 3];
					const FVector3f V = FVector3f::CrossProduct(Normal, U);
					const float HalfU = Half[(Axis + 1) % 3];
					const float HalfV = Axis == 0 ? Half[2] : Axis == 1 ? Half[0] : Half[1];
					const bool bIsScreen = Axis == 2 && Sign > 0.0f;
					const float Inset = bIsScreen ? 0.3f : 0.0f;
					FVertexInstanceID Corners[4];

					for (int32 Corner = 0; Corner < 4; ++Corner)
					{
						const float CornerU = (Corner == 1 || Corner == 2) ? 1.0f : -1.0f;
						const float CornerV = Corner >= 2 ? 1.0f : -1.0f;
						const FVertexID Vertex = Description.CreateVertex();
						Positions[Vertex] = Centre + Normal * Half[Axis] + U * CornerU * (HalfU - Inset) + V * CornerV * (HalfV - Inset);
						TArrayAttribute<int32> Held = Weights.Get(Vertex);
						Held.SetNum(1);
						Held[0] = HeldByHand.ToInt32();
						Corners[Corner] = Description.CreateVertexInstance(Vertex);
						Normals[Corners[Corner]] = Normal;
						Tangents[Corners[Corner]] = U;
						Signs[Corners[Corner]] = 1.0f;
						UVs.Set(Corners[Corner], 0, FVector2f(0.5f + 0.5f * CornerU, 0.5f + 0.5f * CornerV));
						UVs.Set(Corners[Corner], 1, FVector2f((static_cast<float>(bIsScreen ? ERegion::PhoneScreen : ERegion::PhoneBody) + 0.5f) / RegionScale, 0.5f));
					}

					// Wound so the face looks along its normal.
					Description.CreateTriangle(Group, {Corners[0], Corners[2], Corners[1]});
					Description.CreateTriangle(Group, {Corners[0], Corners[3], Corners[2]});
				}
			}

			return {};
		}
	}

	ERegion RegionOfBone(const FStringView BoneName)
	{
		/**
		 * Whether the bone's name starts with a limb's, whatever the case.
		 */
		const auto Starts = [BoneName](const TCHAR* Prefix) {
			return BoneName.StartsWith(Prefix, ESearchCase::IgnoreCase);
		};

		if (Starts(TEXT("upperarm")))
		{
			return ERegion::UpperArm;
		}

		if (Starts(TEXT("lowerarm")))
		{
			return ERegion::Forearm;
		}

		if (Starts(TEXT("pelvis")) || Starts(TEXT("thigh")))
		{
			return ERegion::Bottom;
		}

		if (Starts(TEXT("calf")))
		{
			return ERegion::Calf;
		}

		if (Starts(TEXT("foot")) || Starts(TEXT("ball")))
		{
			return ERegion::Shoes;
		}

		if (Starts(TEXT("spine")) || Starts(TEXT("clavicle")) || Starts(TEXT("root")))
		{
			return ERegion::Top;
		}

		return ERegion::Skin;
	}

	FString MissingUsages(const UMaterial& Material)
	{
		const TPair<EMaterialUsage, const TCHAR*> Usages[] = {{MATUSAGE_SkeletalMesh, TEXT("bUsedWithSkeletalMesh")}, {MATUSAGE_InstancedSkinnedMesh, TEXT("bUsedWithInstancedSkinnedMesh")}, {MATUSAGE_Nanite, TEXT("bUsedWithNanite")}};
		TArray<FString> Missing;

		for (const TPair<EMaterialUsage, const TCHAR*>& Usage : Usages)
		{
			if (!Material.GetUsageByFlag(Usage.Key))
			{
				Missing.Add(Usage.Value);
			}
		}

		return FString::Join(Missing, TEXT(", "));
	}

	TOptional<FString> CheckInstancing(const USkeletalMesh& Mesh)
	{
		if (Mesh.GetLODNum() == 0)
		{
			return FString::Printf(TEXT("The crowd mesh %s has no LOD."), *Mesh.GetPathName());
		}

		for (int32 Lod = 0; Lod < Mesh.GetLODNum(); ++Lod)
		{
			if (!Mesh.GetLODInfo(Lod)->BuildSettings.bOptimizeForInstancing)
			{
				return FString::Printf(TEXT("The crowd mesh %s lacks BuildSettings.bOptimizeForInstancing on LOD %d, without which the GPU animation draws it in its reference pose."), *Mesh.GetPathName(), Lod);
			}
		}

		const FSkeletalMeshRenderData* const RenderData = Mesh.GetResourceForRendering();

		if (!Mesh.GetNaniteSettings().bEnabled || !RenderData || !RenderData->HasValidNaniteData())
		{
			return FString::Printf(TEXT("The crowd mesh %s has no Nanite data (NaniteSettings.bEnabled)."), *Mesh.GetPathName());
		}

		for (const FSkeletalMaterial& Slot : Mesh.GetMaterials())
		{
			const UMaterial* const Material = Slot.MaterialInterface ? Slot.MaterialInterface->GetMaterial() : nullptr;

			if (!Material)
			{
				return FString::Printf(TEXT("The crowd mesh %s has no material in slot %s."), *Mesh.GetPathName(), *Slot.MaterialSlotName.ToString());
			}

			if (const FString Missing = MissingUsages(*Material); !Missing.IsEmpty())
			{
				return FString::Printf(TEXT("The crowd mesh %s draws slot %s with the material %s, which lacks the usages %s."), *Mesh.GetPathName(), *Slot.MaterialSlotName.ToString(), *Material->GetPathName(), *Missing);
			}
		}

		return {};
	}

	TValueOrError<USkeletalMesh*, FString> Write(FGeneratorContext& Context, const FStringView Name, const USkeletalMesh& Body, USkeleton& Skeleton, UMaterialInterface& Material, const bool bHoldsPhone)
	{
		FMeshDescription Description;

		if (!Body.CloneMeshDescription(0, Description))
		{
			return MakeError(FString::Printf(TEXT("The body %s has no mesh description for its first LOD."), *Body.GetPathName()));
		}

		const FReferenceSkeleton& Bones = Body.GetRefSkeleton();
		PaintRegions(Description, Bones);

		if (bHoldsPhone)
		{
			if (const TOptional<FString> Error = AddPhone(Description, Bones, Body.GetPathName()))
			{
				return MakeError(*Error);
			}
		}

		USkeletalMesh& Mesh = Context.NewAsset<USkeletalMesh>(CrowdAssets::Path(Name));
		Mesh.PreEditChange(nullptr);
		Mesh.SetRefSkeleton(Bones);
		Mesh.CalculateInvRefMatrices();

		TArray<FSkeletalMaterial> Materials;

		for (const FSkeletalMaterial& Slot : Body.GetMaterials())
		{
			Materials.Add(FSkeletalMaterial(&Material, Slot.MaterialSlotName));
		}

		Mesh.SetMaterials(Materials);

		FSkeletalMeshLODInfo& Lod = Mesh.AddLODInfo();
		Lod.ReductionSettings.NumOfTrianglesPercentage = 1.0f;
		Lod.ReductionSettings.NumOfVertPercentage = 1.0f;
		Lod.BuildSettings.bRecomputeNormals = false;
		Lod.BuildSettings.bRecomputeTangents = false;
		Lod.BuildSettings.bOptimizeForInstancing = true;
		Mesh.GetImportedModel()->LODModels.Add(new FSkeletalMeshLODModel);
		Mesh.CreateMeshDescription(0, MoveTemp(Description));
		Mesh.CommitMeshDescription(0);
		Mesh.SetSkeleton(&Skeleton);

		FMeshNaniteSettings Nanite = Mesh.GetNaniteSettings();
		Nanite.bEnabled = true;
		Mesh.SetNaniteSettings(Nanite);

		// The body's own bounds, grown to take in arms raised above the head and the jump.
		FBox Bounds = Body.GetImportedBounds().GetBox();
		Bounds.Max.Z += 60.0;
		Bounds = Bounds.ExpandBy(FVector(20.0, 20.0, 0.0));
		Mesh.SetImportedBounds(FBoxSphereBounds(Bounds));
		Mesh.PostEditChange();
		FAssetCompilingManager::Get().FinishAllCompilation();

		if (const TOptional<FString> Error = CheckInstancing(Mesh))
		{
			return MakeError(*Error);
		}

		return MakeValue(&Mesh);
	}
}
