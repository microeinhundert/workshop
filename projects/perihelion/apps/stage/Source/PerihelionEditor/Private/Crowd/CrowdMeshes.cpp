#include "Crowd/CrowdMeshes.h"

#include "AssetCompilingManager.h"
#include "DynamicMeshToMeshDescription.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/SkinnedAssetCommon.h"
#include "Materials/Material.h"
#include "MeshDescription.h"
#include "Rendering/SkeletalMeshModel.h"
#include "Rendering/SkeletalMeshRenderData.h"
#include "SkeletalMeshAttributes.h"

#include "Crowd/People/PersonMesher.h"
#include "Crowd/People/PersonSkeleton.h"
#include "Crowd/PoseBuilder.h"
#include "Crowd/StandInRig.h"
#include "Kernel/GeneratorContext.h"
#include "PerihelionCrowd.h"

namespace Perihelion::CrowdMeshes
{
	namespace
	{
		/**
		 * The slots of a crowd mesh, in `EPersonSurface`'s order.
		 */
		constexpr const TCHAR* SlotNames[] = {TEXT("Skin"), TEXT("Eyes"), TEXT("Hair"), TEXT("Clothes"), TEXT("Lenses"), TEXT("Locks")};
		static_assert(UE_ARRAY_COUNT(SlotNames) == PersonSurfaceCount);

		/**
		 * The skin weights of a skeletal mesh's description, each a bone index and weight packed into an int32, under
		 * the name the engine registers its default profile as.
		 */
		TVertexAttributesRef<TArrayAttribute<int32>> SkinWeights(FMeshDescription& Description)
		{
			return Description.VertexAttributes().GetAttributesRef<TArrayAttribute<int32>>(TEXT("SkinWeights"));
		}

		/**
		 * Gives a hand a share of a vertex, over what it holds of it already.
		 */
		void GiveToHand(const FBoneIndexType Hand, const double Share, TArray<UE::AnimationCore::FBoneWeight>& Holds)
		{
			if (UE::AnimationCore::FBoneWeight* const OfHand = Holds.FindByPredicate([Hand](const UE::AnimationCore::FBoneWeight& Weight) {
				return Weight.GetBoneIndex() == Hand;
			}))
			{
				OfHand->SetWeight(static_cast<float>(Share + OfHand->GetWeight()));
			}
			else
			{
				Holds.Emplace(Hand, static_cast<float>(Share));
			}
		}

		/**
		 * Closes the right hand's fingers round the phone it holds and gives them to the hand, so that no motion takes
		 * them through it, whatever it does with the fingers of an empty hand.
		 */
		TOptional<FString> CloseRoundPhone(FMeshDescription& Description, const FReferenceSkeleton& Bones, const FString& Owner)
		{
			const TValueOrError<FStandInRig, FString> Rig = FindStandInRig(Bones, Owner);

			if (Rig.HasError())
			{
				return Rig.GetError();
			}

			constexpr int32 Right = 1;
			FPoseBuilder Pose(Bones);
			const TArray<FTransform> Rest = Pose.Component;
			HoldFingers(Pose, Rig.GetValue(), Right, PhoneGrip);
			TMap<int32, FTransform> Moves;

			for (const int32(&Finger)[3] : Rig.GetValue().Fingers[Right])
			{
				for (const int32 Joint : Finger)
				{
					Moves.Add(Joint, Rest[Joint].Inverse() * Pose.Component[Joint]);
				}
			}

			FStaticMeshAttributes Attributes(Description);
			const TVertexAttributesRef<FVector3f> Positions = Attributes.GetVertexPositions();
			const TVertexAttributesRef<TArrayAttribute<int32>> Weights = SkinWeights(Description);
			const TVertexInstanceAttributesRef<FVector3f> Normals = Attributes.GetVertexInstanceNormals();

			for (const FVertexID Vertex : Description.Vertices().GetElementIDs())
			{
				const TArrayAttribute<int32> Holds = Weights.Get(Vertex);
				FVector Moved = FVector::ZeroVector;
				double OnFingers = 0.0;
				TArray<UE::AnimationCore::FBoneWeight> Others;

				for (int32 Hold = 0; Hold < Holds.Num(); ++Hold)
				{
					const UE::AnimationCore::FBoneWeight Weight = UE::AnimationCore::FBoneWeight::FromInt32(Holds[Hold]);

					if (const FTransform* const Move = Moves.Find(Weight.GetBoneIndex()))
					{
						Moved += Weight.GetWeight() * Move->TransformPosition(FVector(Positions[Vertex]));
						OnFingers += Weight.GetWeight();
					}
					else
					{
						Moved += Weight.GetWeight() * FVector(Positions[Vertex]);
						Others.Add(Weight);
					}
				}

				if (OnFingers <= 0.0)
				{
					continue;
				}

				for (const FVertexInstanceID Corner : Description.GetVertexVertexInstanceIDs(Vertex))
				{
					FVector Normal = FVector::ZeroVector;

					for (int32 Hold = 0; Hold < Holds.Num(); ++Hold)
					{
						const UE::AnimationCore::FBoneWeight Weight = UE::AnimationCore::FBoneWeight::FromInt32(Holds[Hold]);
						const FTransform* const Move = Moves.Find(Weight.GetBoneIndex());
						Normal += Weight.GetWeight() * (Move ? Move->TransformVectorNoScale(FVector(Normals[Corner])) : FVector(Normals[Corner]));
					}

					Normals[Corner] = FVector3f(Normal.GetSafeNormal());
				}

				Positions[Vertex] = FVector3f(Moved);
				GiveToHand(static_cast<FBoneIndexType>(Rig.GetValue().Hand[Right]), OnFingers, Others);

				TArrayAttribute<int32> Held = Weights.Get(Vertex);
				Held.SetNum(Others.Num());

				for (int32 Hold = 0; Hold < Others.Num(); ++Hold)
				{
					Held[Hold] = Others[Hold].ToInt32();
				}
			}

			return {};
		}

		/**
		 * Adds a phone held in the right hand's palm, skinned to the hand, its screen facing out of the palm.
		 */
		TOptional<FString> AddPhone(FMeshDescription& Description, const FReferenceSkeleton& Bones, const FPolygonGroupID Group, const FStringView Owner)
		{
			const int32 Hand = Bones.FindBoneIndex(TEXT("hand_r"));
			const int32 Knuckle = Bones.FindBoneIndex(TEXT("middle_01_r"));
			const int32 IndexFinger = Bones.FindBoneIndex(TEXT("index_01_r"));
			const int32 LittleFinger = Bones.FindBoneIndex(TEXT("pinky_01_r"));

			if (Hand == INDEX_NONE || Knuckle == INDEX_NONE || IndexFinger == INDEX_NONE || LittleFinger == INDEX_NONE)
			{
				return FString::Printf(TEXT("The body %.*s has no right hand with fingers (hand_r, middle_01_r, index_01_r, pinky_01_r) to hold a phone."), Owner.Len(), Owner.GetData());
			}

			const TArray<FTransform> Components = PersonSkeleton::ReferencePose(Bones);
			const FTransform Held = CrowdAssets::PhoneInHand(Components[Hand].GetLocation(), Components[Knuckle].GetLocation(), Components[IndexFinger].GetLocation(), Components[LittleFinger].GetLocation());
			const FVector3f Centre(Held.GetLocation());

			FStaticMeshAttributes Attributes(Description);
			const TVertexAttributesRef<FVector3f> Positions = Attributes.GetVertexPositions();
			const TVertexAttributesRef<TArrayAttribute<int32>> Weights = SkinWeights(Description);
			const TVertexInstanceAttributesRef<FVector2f> UVs = Attributes.GetVertexInstanceUVs();
			const TVertexInstanceAttributesRef<FVector3f> Normals = Attributes.GetVertexInstanceNormals();
			const TVertexInstanceAttributesRef<FVector3f> Tangents = Attributes.GetVertexInstanceTangents();
			const TVertexInstanceAttributesRef<float> Signs = Attributes.GetVertexInstanceBinormalSigns();
			const UE::AnimationCore::FBoneWeight HeldByHand(static_cast<FBoneIndexType>(Hand), 1.0f);

			// The box's six faces, each a quad of its own corners so its edges stay sharp: the face out of the palm is
			// the screen.
			const FVector3f Half(0.5 * CrowdAssets::PhoneSize);
			const FVector3f Axes[3] = {FVector3f(Held.GetUnitAxis(EAxis::X)), FVector3f(Held.GetUnitAxis(EAxis::Y)), FVector3f(Held.GetUnitAxis(EAxis::Z))};

			for (int32 Axis = 0; Axis < 3; ++Axis)
			{
				for (const float Sign : {1.0f, -1.0f})
				{
					const FVector3f Normal = Axes[Axis] * Sign;
					const FVector3f U = Axes[(Axis + 1) % 3];
					const FVector3f V = FVector3f::CrossProduct(Normal, U);
					const float HalfU = Half[(Axis + 1) % 3];
					const float HalfV = Half[(Axis + 2) % 3];
					const bool bIsScreen = Axis == 2 && Sign > 0.0f;
					const float Inset = bIsScreen ? 0.3f : 0.0f;
					FVertexInstanceID Corners[4];

					for (int32 Corner = 0; Corner < 4; ++Corner)
					{
						const float CornerU = (Corner == 1 || Corner == 2) ? 1.0f : -1.0f;
						const float CornerV = Corner >= 2 ? 1.0f : -1.0f;
						const FVertexID Vertex = Description.CreateVertex();
						Positions[Vertex] = Centre + Normal * Half[Axis] + U * CornerU * (HalfU - Inset) + V * CornerV * (HalfV - Inset);
						TArrayAttribute<int32> Holds = Weights.Get(Vertex);
						Holds.SetNum(1);
						Holds[0] = HeldByHand.ToInt32();
						Corners[Corner] = Description.CreateVertexInstance(Vertex);
						Normals[Corners[Corner]] = Normal;
						Tangents[Corners[Corner]] = U;
						Signs[Corners[Corner]] = 1.0f;
						UVs.Set(Corners[Corner], 0, FVector2f(0.5f + 0.5f * CornerU, 0.5f + 0.5f * CornerV));
						UVs.Set(Corners[Corner], 1, FVector2f((static_cast<float>(bIsScreen ? EPersonRegion::PhoneScreen : EPersonRegion::PhoneBody) + 0.5f) / PersonRegionScale, 1.0f));
					}

					// Wound so the face looks along its normal.
					Description.CreateTriangle(Group, {Corners[0], Corners[2], Corners[1]});
					Description.CreateTriangle(Group, {Corners[0], Corners[3], Corners[2]});
				}
			}

			return {};
		}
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

	TValueOrError<USkeletalMesh*, FString> Write(
		FGeneratorContext& Context, const FStringView Name, const UE::Geometry::FDynamicMesh3& Body, const FReferenceSkeleton& Bones, USkeleton& Skeleton, const TConstArrayView<UMaterialInterface*> Materials, const bool bHoldsPhone)
	{
		check(Materials.Num() == PersonSurfaceCount);
		FMeshDescription Description;
		FSkeletalMeshAttributes Attributes(Description);
		Attributes.Register();
		FDynamicMeshToMeshDescription Converter;
		Converter.Convert(&Body, Description);

		TArray<FSkeletalMaterial> Slots;

		for (int32 Surface = 0; Surface < Materials.Num(); ++Surface)
		{
			const FName Slot = SlotNames[Surface];
			Slots.Emplace(Materials[Surface], Slot, Slot);

			// The converter makes a group for every material id up to the highest, in their order.
			if (!Description.IsPolygonGroupValid(FPolygonGroupID(Surface)))
			{
				Description.CreatePolygonGroupWithID(FPolygonGroupID(Surface));
			}

			Attributes.GetPolygonGroupMaterialSlotNames()[FPolygonGroupID(Surface)] = Slot;
		}

		if (bHoldsPhone)
		{
			if (const TOptional<FString> Error = CloseRoundPhone(Description, Bones, FString(Name)))
			{
				return MakeError(*Error);
			}

			if (const TOptional<FString> Error = AddPhone(Description, Bones, FPolygonGroupID(static_cast<int32>(EPersonSurface::Clothes)), Name))
			{
				return MakeError(*Error);
			}
		}

		TArray<FPolygonGroupID> Empty;

		for (const FPolygonGroupID Group : Description.PolygonGroups().GetElementIDs())
		{
			if (Description.GetNumPolygonGroupPolygons(Group) == 0)
			{
				Empty.Add(Group);
			}
		}

		for (const FPolygonGroupID Group : Empty)
		{
			Description.DeletePolygonGroup(Group);
		}

		USkeletalMesh& Mesh = Context.NewAsset<USkeletalMesh>(CrowdAssets::Path(Name));
		Mesh.PreEditChange(nullptr);
		Mesh.SetRefSkeleton(Bones);
		Mesh.CalculateInvRefMatrices();
		Mesh.SetMaterials(Slots);

		FSkeletalMeshLODInfo& Lod = Mesh.AddLODInfo();
		Lod.ReductionSettings.NumOfTrianglesPercentage = 1.0f;
		Lod.ReductionSettings.NumOfVertPercentage = 1.0f;
		Lod.BuildSettings.bRecomputeNormals = false;
		Lod.BuildSettings.bRecomputeTangents = true;
		Lod.BuildSettings.bUseMikkTSpace = true;
		// The surfaces' layouts are in metres, whose millimetres half precision loses.
		Lod.BuildSettings.bUseFullPrecisionUVs = true;
		Lod.BuildSettings.bOptimizeForInstancing = true;
		FSkeletalMeshLODModel* const Model = new FSkeletalMeshLODModel;
		int32 Section = 0;

		for (const FPolygonGroupID Group : Description.PolygonGroups().GetElementIDs())
		{
			const EPersonSurface Surface = static_cast<EPersonSurface>(Slots.IndexOfByPredicate([&](const FSkeletalMaterial& Each) {
				return Each.MaterialSlotName == Attributes.GetPolygonGroupMaterialSlotNames()[Group];
			}));
			Model->UserSectionsData.FindOrAdd(Section++).bVisibleInRayTracing = Surface != EPersonSurface::Hair && Surface != EPersonSurface::Lenses && Surface != EPersonSurface::Locks;
		}

		Mesh.GetImportedModel()->LODModels.Add(Model);
		Mesh.CreateMeshDescription(0, MoveTemp(Description));
		Mesh.CommitMeshDescription(0);
		Mesh.SetSkeleton(&Skeleton);

		FMeshNaniteSettings Nanite = Mesh.GetNaniteSettings();
		Nanite.bEnabled = true;
		Mesh.SetNaniteSettings(Nanite);

		// The body's own bounds, grown to take in arms raised above the head and the jump.
		FBox Bounds(Body.GetBounds());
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
