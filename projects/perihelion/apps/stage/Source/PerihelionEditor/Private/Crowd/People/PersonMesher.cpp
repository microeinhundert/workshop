#include "Crowd/People/PersonMesher.h"

#include "Async/ParallelFor.h"
#include "DynamicMesh/DynamicMeshAABBTree3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"
#include "DynamicMesh/DynamicVertexSkinWeightsAttribute.h"
#include "DynamicMesh/MeshNormals.h"
#include "DynamicMeshEditor.h"
#include "Engine/SkeletalMesh.h"
#include "GeometryScript/MeshAssetFunctions.h"
#include "GeometryScript/MeshBoneWeightFunctions.h"
#include "GeometryScript/MeshUVFunctions.h"
#include "MeshQueries.h"
#include "ReferenceSkeleton.h"
#include "UDynamicMesh.h"

#include "Crowd/People/FormMesher.h"
#include "Crowd/People/PersonMeasures.h"
#include "Crowd/People/PersonParts.h"
#include "Crowd/People/PersonSkeleton.h"
#include "Kernel/TransientDynamicMesh.h"

namespace Perihelion::PersonMesher
{
	using UE::Geometry::FDynamicMesh3;

	namespace
	{
		/**
		 * The name of the skin weights the engine reads from a mesh by default.
		 */
		const FName DefaultWeights(TEXT("Default"));

		/**
		 * The texture layouts of a person: where a texture lies, the region with its openness, and the four shares of
		 * its mark. The engine leaves vertex colours out of a skeletal mesh's Nanite data
		 * (`SkeletalMeshBuilder.cpp`), so the marks travel as coordinates.
		 */
		constexpr int32 LayoutCount = 4;

		/**
		 * The layers of the person's mesh: normals, the texture layouts, material ids and skin weights.
		 */
		void EnableLayers(FDynamicMesh3& Mesh)
		{
			Mesh.EnableAttributes();
			Mesh.Attributes()->SetNumUVLayers(LayoutCount);
			Mesh.Attributes()->EnableMaterialID();
		}

		/**
		 * Lays a mesh of a part out in metres over its faces and writes what the materials read.
		 */
		void Finish(const FPersonPart& Part, const EPersonDetail Detail, FDynamicMesh3& Mesh, const FTransientDynamicMesh& Work)
		{
			Mesh.CompactInPlace();
			EnableLayers(Mesh);

			if (Mesh.Attributes()->PrimaryNormals()->ElementCount() != Mesh.VertexCount())
			{
				UE::Geometry::FMeshNormals::InitializeOverlayToPerVertexNormals(Mesh.Attributes()->PrimaryNormals(), false);
			}

			if (!Part.bIsLaidOut)
			{
				Work.Get()->SetMesh(MoveTemp(Mesh));
				UGeometryScriptLibrary_MeshUVFunctions::SetMeshUVsFromBoxProjection(Work.Get(), 0, FTransform(FQuat::Identity, FVector::ZeroVector, FVector(100.0)), {}, 2, Work.Debug());
				Mesh = Work.Get()->GetMeshRef();
			}

			UE::Geometry::FDynamicMeshAttributeSet& Layers = *Mesh.Attributes();
			const bool bPaintsHair = Detail == EPersonDetail::Crowd && Part.Surface == EPersonSurface::Skin;
			TArray<FPersonMark> Marks;
			Marks.SetNum(Mesh.VertexCount());
			UE::Geometry::FMeshNormals Normals(&Mesh);
			Normals.ComputeVertexNormals();
			ParallelFor(Mesh.VertexCount(), [&](const int32 Vertex) {
				Marks[Vertex] = Part.Mark ? Part.Mark(Vertex, Mesh.GetVertex(Vertex), Normals[Vertex]) : FPersonMark();
			});

			for (int32 Layout = 1; Layout < LayoutCount; ++Layout)
			{
				Layers.GetUVLayer(Layout)->ClearElements();
			}

			for (const FPersonMark& Mark : Marks)
			{
				Layers.GetUVLayer(1)->AppendElement(FVector2f((static_cast<float>(Part.Region) + 0.5f) / PersonRegionScale, Mark.Open));
				Layers.GetUVLayer(2)->AppendElement(FVector2f(Mark.Shares.X, Mark.Shares.Y));
				// Between the crowd's few locks the scalp wears the hair's own colour.
				Layers.GetUVLayer(3)->AppendElement(FVector2f(Mark.Shares.Z, bPaintsHair ? 2.0f * Mark.Shares.W : Mark.Shares.W));
			}

			for (const int32 Triangle : Mesh.TriangleIndicesItr())
			{
				for (int32 Layout = 1; Layout < LayoutCount; ++Layout)
				{
					Layers.GetUVLayer(Layout)->SetTriangle(Triangle, Mesh.GetTriangle(Triangle));
				}

				Layers.GetMaterialID()->SetValue(Triangle, static_cast<int32>(Part.Surface));
			}
		}

		/**
		 * The share of a part's triangles the crowd's mesh keeps.
		 */
		constexpr double CrowdShare = 0.13;

		/**
		 * The fewest triangles it keeps of one.
		 */
		constexpr int32 LeastTriangles = 300;

		/**
		 * A part as the crowd wears it: thinned, and shaded as the part itself is, whose slope it carries at each
		 * vertex's nearest place.
		 */
		FDynamicMesh3 ForCrowd(const FDynamicMesh3& Part)
		{
			FDynamicMesh3 Thinned = Part;
			FormMesher::Thin(Thinned, FMath::Max(LeastTriangles, FMath::RoundToInt32(Part.TriangleCount() * CrowdShare)));
			Thinned.EnableAttributes();
			UE::Geometry::FDynamicMeshNormalOverlay& Normals = *Thinned.Attributes()->PrimaryNormals();
			const UE::Geometry::FDynamicMeshAABBTree3 Tree(&Part);
			UE::Geometry::FMeshNormals Slopes(&Part);
			Slopes.ComputeVertexNormals();

			for (int32 Vertex = 0; Vertex < Thinned.VertexCount(); ++Vertex)
			{
				const FVector At = Thinned.GetVertex(Vertex);
				double Squared = 0.0;
				const int32 Nearest = Tree.FindNearestTriangle(At, Squared);
				const UE::Geometry::FIndex3i Corners = Part.GetTriangle(Nearest);
				const UE::Geometry::FDistPoint3Triangle3d Reached = UE::Geometry::TMeshQueries<FDynamicMesh3>::TriangleDistance(Part, Nearest, At);
				const FVector Shares = Reached.TriangleBaryCoords;
				const FVector Slope = Slopes[Corners.A] * Shares.X + Slopes[Corners.B] * Shares.Y + Slopes[Corners.C] * Shares.Z;
				Normals.AppendElement(FVector3f(Slope.GetSafeNormal()));
			}

			for (const int32 Triangle : Thinned.TriangleIndicesItr())
			{
				Normals.SetTriangle(Triangle, Thinned.GetTriangle(Triangle));
			}

			return Thinned;
		}

		/**
		 * Takes the shares a part's vertices follow from what the body's skin gave them, and gives them to the bones
		 * the part names.
		 */
		void Weigh(UE::Geometry::FDynamicMeshVertexSkinWeightsAttribute& Weights, const int32 Vertex, const FBoneShares& Shares, const FReferenceSkeleton& Bones)
		{
			float Taken = 0.0f;

			for (const TPair<FName, float>& Share : Shares)
			{
				Taken += Share.Value;
			}

			if (Taken <= 0.0f)
			{
				return;
			}

			UE::AnimationCore::FBoneWeights Given;
			Weights.GetValue(Vertex, Given);
			TMap<FBoneIndexType, float> Mixed;

			for (const UE::AnimationCore::FBoneWeight Each : Given)
			{
				Mixed.FindOrAdd(Each.GetBoneIndex()) += Each.GetWeight() * (1.0f - FMath::Min(Taken, 1.0f));
			}

			for (const TPair<FName, float>& Share : Shares)
			{
				Mixed.FindOrAdd(static_cast<FBoneIndexType>(Bones.FindBoneIndex(Share.Key))) += Share.Value;
			}

			TArray<UE::AnimationCore::FBoneWeight> Kept;

			for (const TPair<FBoneIndexType, float>& Each : Mixed)
			{
				if (Each.Value > 0.0f)
				{
					Kept.Emplace(Each.Key, Each.Value);
				}
			}

			Weights.SetValue(Vertex, UE::AnimationCore::FBoneWeights::Create(Kept));
		}

		/**
		 * Whether a bone is one whose name starts so, or hangs from one.
		 */
		bool HangsFrom(const FReferenceSkeleton& Bones, const int32 Bone, const TCHAR* const Name)
		{
			int32 Above = Bone;

			while (Above != INDEX_NONE && !Bones.GetBoneName(Above).ToString().StartsWith(Name))
			{
				Above = Bones.GetParentIndex(Above);
			}

			return Above != INDEX_NONE;
		}

		/**
		 * Leaves a vertex a part of what some bones give it and the rest to its other bones, in the shares it has them,
		 * or to one named where it has no other.
		 */
		void Relieve(UE::Geometry::FDynamicMeshVertexSkinWeightsAttribute& Weights, const int32 Vertex, const double Kept, const TFunctionRef<bool(int32 Bone)>& IsRelieved, const int32 Otherwise)
		{
			UE::AnimationCore::FBoneWeights Given;
			Weights.GetValue(Vertex, Given);
			double Held = 0.0;

			for (const UE::AnimationCore::FBoneWeight Each : Given)
			{
				Held += IsRelieved(Each.GetBoneIndex()) ? Each.GetWeight() : 0.0;
			}

			if (Held <= 0.0 || Kept >= 1.0)
			{
				return;
			}

			TArray<UE::AnimationCore::FBoneWeight> Shared;

			if (Held > 0.999)
			{
				Shared.Emplace(static_cast<FBoneIndexType>(Otherwise), static_cast<float>(1.0 - Kept));
			}

			for (const UE::AnimationCore::FBoneWeight Each : Given)
			{
				const double Scale = IsRelieved(Each.GetBoneIndex()) ? Kept : (1.0 - Kept * Held) / FMath::Max(1.0 - Held, 0.001);

				if (Each.GetWeight() * Scale > 0.0)
				{
					Shared.Emplace(Each.GetBoneIndex(), static_cast<float>(Each.GetWeight() * Scale));
				}
			}

			Weights.SetValue(Vertex, UE::AnimationCore::FBoneWeights::Create(Shared));
		}

		/**
		 * Gives the vertices of a person from `First` up to `End`, which are a part's, the weights the part asks for
		 * over those the body's skin gave them.
		 */
		void WeighPart(UE::Geometry::FDynamicMeshVertexSkinWeightsAttribute& Weights, const FDynamicMesh3& Person, const FPersonPart& Part, const int32 First, const int32 End, const FReferenceSkeleton& Bones)
		{
			for (int32 Vertex = First; Vertex < End; ++Vertex)
			{
				const FVector At = Person.GetVertex(Vertex);

				if (Part.OnArms)
				{
					Relieve(Weights, Vertex, Part.OnArms(At), [&Bones](const int32 Bone) {
						return HangsFrom(Bones, Bone, TEXT("upperarm_"));
					}, Bones.FindBoneIndex(TEXT("spine_04")));
				}

				if (Part.OffHand)
				{
					Relieve(Weights, Vertex, 1.0 - Part.OffHand(At), [&Bones](const int32 Bone) {
						return HangsFrom(Bones, Bone, TEXT("hand_"));
					}, Bones.FindBoneIndex(At.X > 0.0 ? TEXT("lowerarm_l") : TEXT("lowerarm_r")));
				}

				if (Part.InHand)
				{
					Relieve(Weights, Vertex, 1.0 - Part.InHand(At), [&Bones](const int32 Bone) {
						return !HangsFrom(Bones, Bone, TEXT("hand_"));
					}, Bones.FindBoneIndex(At.X > 0.0 ? TEXT("hand_l") : TEXT("hand_r")));
				}

				if (Part.Follows)
				{
					Weigh(Weights, Vertex, Part.Follows(Vertex - First, At), Bones);
				}
			}
		}

		/**
		 * Joins the parts of one of a person's meshes and weights them to the skeleton, the nearest skin of the body
		 * given saying how flesh and cloth follow it.
		 */
		TValueOrError<FDynamicMesh3, FString> Assemble(const FPersonParts& Parts, const EPersonDetail Detail, const FReferenceSkeleton& Bones, const FTransientDynamicMesh& Skin)
		{
			const FTransientDynamicMesh Work;
			FDynamicMesh3 Person;
			EnableLayers(Person);
			TArray<TPair<const FPersonPart*, int32>> Firsts;

			for (const TUniquePtr<FPersonPart>& Part : Parts.All())
			{
				if (Part->Detail != EPersonDetail::Both && Part->Detail != Detail)
				{
					continue;
				}

				const bool bIsThinned = Detail == EPersonDetail::Crowd && Part->Detail == EPersonDetail::Both && !Part->bIsLaidOut;
				FDynamicMesh3 Joining = bIsThinned ? ForCrowd(Part->Mesh) : Part->Mesh;
				Finish(*Part, Detail, Joining, Work);
				Firsts.Emplace(Part.Get(), Person.MaxVertexID());
				UE::Geometry::FDynamicMeshEditor Editor(&Person);
				UE::Geometry::FMeshIndexMappings Mappings;
				Editor.AppendMesh(&Joining, Mappings);
			}

			const int32 Count = Person.MaxVertexID();
			Work.Get()->SetMesh(MoveTemp(Person));
			UGeometryScriptLibrary_MeshBoneWeightFunctions::TransferBoneWeightsFromMesh(Skin.Get(), Work.Get(), {}, {}, Work.Debug());

			if (const TOptional<FString> Error = Work.Error())
			{
				return MakeError(*Error);
			}

			Person = Work.Get()->GetMeshRef();
			UE::Geometry::FDynamicMeshVertexSkinWeightsAttribute* const Weights = Person.Attributes()->GetSkinWeightsAttribute(DefaultWeights);

			if (!Weights)
			{
				return MakeError(FString(TEXT("The body it takes its skin weights from has none.")));
			}

			for (int32 Index = 0; Index < Firsts.Num(); ++Index)
			{
				const int32 End = Index + 1 < Firsts.Num() ? Firsts[Index + 1].Value : Count;
				WeighPart(*Weights, Person, *Firsts[Index].Key, Firsts[Index].Value, End, Bones);
			}

			return MakeValue(MoveTemp(Person));
		}
	}

	TValueOrError<BodyForm::FJoints, FString> JointsOf(const FReferenceSkeleton& Bones)
	{
		const TArray<FTransform> Pose = PersonSkeleton::ReferencePose(Bones);
		FString Missing;

		/**
		 * Where a bone is, its name kept where the skeleton lacks it.
		 */
		const auto Find = [&](const FString& Name) {
			const int32 Bone = Bones.FindBoneIndex(FName(Name));
			Missing = Bone == INDEX_NONE && Missing.IsEmpty() ? Name : Missing;

			return Bone == INDEX_NONE ? FTransform::Identity : Pose[Bone];
		};

		BodyForm::FJoints Joints;
		Joints.Head = Find(TEXT("head")).GetLocation();
		Joints.Shoulder = Find(TEXT("upperarm_l")).GetLocation();
		Joints.Elbow = Find(TEXT("lowerarm_l")).GetLocation();
		Joints.Wrist = Find(TEXT("hand_l")).GetLocation();
		Joints.Hip = Find(TEXT("thigh_l")).GetLocation();
		Joints.Knee = Find(TEXT("calf_l")).GetLocation();
		Joints.Ankle = Find(TEXT("foot_l")).GetLocation();
		Joints.Toes = Find(TEXT("ball_l")).GetLocation();
		const TCHAR* const Fingers[BodyForm::FingerCount] = {TEXT("thumb"), TEXT("index"), TEXT("middle"), TEXT("ring"), TEXT("pinky")};

		for (int32 Finger = 0; Finger < BodyForm::FingerCount; ++Finger)
		{
			FTransform Last;

			for (int32 Joint = 0; Joint < BodyForm::FingerPointCount - 1; ++Joint)
			{
				Last = Find(FString::Printf(TEXT("%s_%02d_l"), Fingers[Finger], Joint + 1));
				Joints.Fingers[Finger][Joint] = Last.GetLocation();
			}

			// The tip lies a last joint's length on, less the round of the fingertip.
			Joints.Fingers[Finger][BodyForm::FingerPointCount - 1] = Last.GetLocation() + Last.GetUnitAxis(EAxis::X) * (Finger == 0 ? 2.3 : 1.9);
		}

		if (!Missing.IsEmpty())
		{
			return MakeError(FString::Printf(TEXT("The skeleton has no bone %s, which a person is built on."), *Missing));
		}

		return MakeValue(Joints);
	}

	TValueOrError<FPerson, FString> Build(const FPersonDesign& Design, const FReferenceSkeleton& Bones, USkeletalMesh& Skinned)
	{
		TValueOrError<BodyForm::FJoints, FString> Joints = JointsOf(Bones);

		if (Joints.HasError())
		{
			return MakeError(Joints.StealError());
		}

		const FPersonMeasures Measures(Design, Joints.GetValue());
		FPersonParts Parts;
		PersonParts::Clothes(Parts, Measures);
		PersonParts::Skin(Parts, Measures);
		PersonParts::Eyes(Parts, Measures);
		PersonParts::Hair(Parts, Measures);
		PersonParts::Headwear(Parts, Measures);
		PersonParts::Glasses(Parts, Measures);

		const FTransientDynamicMesh Skin;
		EGeometryScriptOutcomePins Outcome = EGeometryScriptOutcomePins::Failure;
		UGeometryScriptLibrary_StaticMeshFunctions::CopyMeshFromSkeletalMesh(&Skinned, Skin.Get(), {}, {}, Outcome, Skin.Debug());

		if (const TOptional<FString> Error = Skin.Error())
		{
			return MakeError(FString::Printf(TEXT("Geometry Script failed on the person %s: %s"), Design.Name, **Error));
		}

		FPerson Person;

		for (const TPair<EPersonDetail, FDynamicMesh3*> Each : {TPair<EPersonDetail, FDynamicMesh3*>(EPersonDetail::Near, &Person.Near), TPair<EPersonDetail, FDynamicMesh3*>(EPersonDetail::Crowd, &Person.Crowd)})
		{
			TValueOrError<FDynamicMesh3, FString> Mesh = Assemble(Parts, Each.Key, Bones, Skin);

			if (Mesh.HasError())
			{
				return MakeError(FString::Printf(TEXT("The person %s cannot be joined: %s"), Design.Name, *Mesh.GetError()));
			}

			*Each.Value = Mesh.StealValue();
		}

		return MakeValue(MoveTemp(Person));
	}
}
