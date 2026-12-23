#include "Misc/AutomationTest.h"

#include "DynamicMesh/DynamicMeshAttributeSet.h"
#include "DynamicMesh/DynamicVertexSkinWeightsAttribute.h"

#include "Crowd/CrowdCast.h"
#include "Crowd/People/PersonMesher.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * How a person of the cast is built: the same in every run, with nothing in the mesh a shader cannot read.
 */
BEGIN_DEFINE_SPEC(FPersonMesherSpec, "Perihelion.PersonMesher", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * Builds one of the crowd's cast by name, an error being the test's.
 */
TOptional<Perihelion::PersonMesher::FPerson> Build(const FStringView Name)
{
	using namespace Perihelion;

	TValueOrError<FReferenceSkeleton, FString> Bones = CrowdCast::Bones();

	const TValueOrError<USkeletalMesh*, FString> Mannequin = CrowdCast::Mannequin();

	if (Bones.HasError() || Mannequin.HasError())
	{
		AddError(Bones.HasError() ? Bones.GetError() : Mannequin.GetError());

		return {};
	}

	const FPersonDesign* const Design = CrowdDesigns().FindByPredicate([Name](const FPersonDesign& Each) {
		return Name == Each.Name;
	});

	if (!TestNotNull(TEXT("The design"), Design))
	{
		return {};
	}

	TValueOrError<PersonMesher::FPerson, FString> Person = PersonMesher::Build(*Design, Bones.GetValue(), *Mannequin.GetValue());

	if (Person.HasError())
	{
		AddError(Person.GetError());

		return {};
	}

	return Person.StealValue();
}

/**
 * How many of a mesh's vertices differ from another's of the same count in place, in weights, or in any layer.
 */
static int32 Differing(const UE::Geometry::FDynamicMesh3& First, const UE::Geometry::FDynamicMesh3& Second)
{
	const UE::Geometry::FDynamicMeshAttributeSet& Before = *First.Attributes();
	const UE::Geometry::FDynamicMeshAttributeSet& After = *Second.Attributes();
	int32 Differ = 0;

	for (const int32 Vertex : First.VertexIndicesItr())
	{
		Differ += First.GetVertex(Vertex) == Second.GetVertex(Vertex) ? 0 : 1;
	}

	for (const int32 Triangle : First.TriangleIndicesItr())
	{
		Differ += First.GetTriangle(Triangle) == Second.GetTriangle(Triangle) ? 0 : 1;
	}

	for (const int32 Element : Before.PrimaryNormals()->ElementIndicesItr())
	{
		Differ += Before.PrimaryNormals()->GetElement(Element) == After.PrimaryNormals()->GetElement(Element) ? 0 : 1;
	}

	for (int32 Layer = 0; Layer < Before.NumUVLayers(); ++Layer)
	{
		for (const int32 Element : Before.GetUVLayer(Layer)->ElementIndicesItr())
		{
			Differ += Before.GetUVLayer(Layer)->GetElement(Element) == After.GetUVLayer(Layer)->GetElement(Element) ? 0 : 1;
		}
	}

	return Differ;
}

/**
 * How much of each vertex of a mesh the arms' bones hold, 0 to 1.
 */
TArray<double> SharesOfArms(const UE::Geometry::FDynamicMesh3& Mesh)
{
	const FReferenceSkeleton Bones = Perihelion::CrowdCast::Bones().StealValue();
	const UE::Geometry::FDynamicMeshVertexSkinWeightsAttribute& Weights = *Mesh.Attributes()->GetSkinWeightsAttribute(TEXT("Default"));
	TArray<double> Shares;
	Shares.SetNumZeroed(Mesh.MaxVertexID());

	for (const int32 Vertex : Mesh.VertexIndicesItr())
	{
		UE::AnimationCore::FBoneWeights Given;
		Weights.GetValue(Vertex, Given);

		for (const UE::AnimationCore::FBoneWeight Each : Given)
		{
			const FString Bone = Bones.GetBoneName(Each.GetBoneIndex()).ToString();
			Shares[Vertex] += Bone.Contains(TEXT("arm")) || Bone.StartsWith(TEXT("wrist")) || Bone.StartsWith(TEXT("hand")) ? Each.GetWeight() : 0.0;
		}
	}

	return Shares;
}

END_DEFINE_SPEC(FPersonMesherSpec)

void FPersonMesherSpec::Define()
{
	using namespace Perihelion;

	// Compared value by value, so a number that is none differs from itself and fails too.
	It(TEXT("builds the same person twice, near the lens and in the crowd, every number of theirs finite"), [this]() {
		const TOptional<PersonMesher::FPerson> First = Build(TEXT("Jonas"));
		const TOptional<PersonMesher::FPerson> Second = Build(TEXT("Jonas"));

		if (!First || !Second)
		{
			return;
		}

		TestEqual(TEXT("The near mesh's vertices"), First->Near.VertexCount(), Second->Near.VertexCount());
		TestEqual(TEXT("The crowd's"), First->Crowd.VertexCount(), Second->Crowd.VertexCount());

		if (!HasAnyErrors())
		{
			TestEqual(TEXT("What differs near the lens"), Differing(First->Near, Second->Near), 0);
			TestEqual(TEXT("What differs in the crowd"), Differing(First->Crowd, Second->Crowd), 0);
		}
	});

	// The edge of a palm that the forearm held stood out as a thorn from a bent wrist.
	It(TEXT("leaves a hand to its own bones"), [this]() {
		const TOptional<PersonMesher::FPerson> Person = Build(TEXT("Jonas"));

		if (!Person)
		{
			return;
		}

		const FReferenceSkeleton Bones = CrowdCast::Bones().StealValue();
		const BodyForm::FJoints Joints = PersonMesher::JointsOf(Bones).StealValue();
		const FVector Along = (Joints.Wrist - Joints.Elbow).GetSafeNormal();
		const UE::Geometry::FDynamicMesh3& Mesh = Person->Near;
		TArray<FString> Holding;

		for (const int32 Vertex : Mesh.VertexIndicesItr())
		{
			const FVector At = Mesh.GetVertex(Vertex);

			// Three centimetres past the wrist joint nothing but the hand is left on that side.
			if (At.X > 0.0 && FVector::DotProduct(At - Joints.Wrist, Along) > 3.0 && FVector::Distance(At, Joints.Wrist) < 25.0)
			{
				UE::AnimationCore::FBoneWeights Given;
				Mesh.Attributes()->GetSkinWeightsAttribute(TEXT("Default"))->GetValue(Vertex, Given);

				for (const UE::AnimationCore::FBoneWeight Each : Given)
				{
					const FString Bone = Bones.GetBoneName(Each.GetBoneIndex()).ToString();

					if (Each.GetWeight() > 0.01f && Bone.Contains(TEXT("arm")))
					{
						Holding.AddUnique(Bone);
					}
				}
			}
		}

		TestEqual(TEXT("The bones of the arm that hold the hand"), FString::Join(Holding, TEXT(", ")), FString());
	});

	// A side of the garment that followed the raised arm opened like a wing between the sleeve and the hip.
	It(TEXT("lets no thread of a garment run from a sleeve straight to the trunk"), [this]() {
		const TOptional<PersonMesher::FPerson> Person = Build(TEXT("Tariq"));

		if (!Person)
		{
			return;
		}

		const UE::Geometry::FDynamicMesh3& Mesh = Person->Near;
		const TArray<double> OnArms = SharesOfArms(Mesh);
		double Widest = 0.0;

		for (const int32 Triangle : Mesh.TriangleIndicesItr())
		{
			if (Mesh.Attributes()->GetMaterialID()->GetValue(Triangle) == static_cast<int32>(EPersonSurface::Clothes))
			{
				const UE::Geometry::FIndex3i Corners = Mesh.GetTriangle(Triangle);
				Widest = FMath::Max(Widest, FMath::Max3(OnArms[Corners.A], OnArms[Corners.B], OnArms[Corners.C]) - FMath::Min3(OnArms[Corners.A], OnArms[Corners.B], OnArms[Corners.C]));
			}
		}

		TestTrue(FString::Printf(TEXT("Within one triangle the arms' share of the cloth changes by %.2f at most, under 0.8"), Widest), Widest < 0.8);
	});
}

#endif
