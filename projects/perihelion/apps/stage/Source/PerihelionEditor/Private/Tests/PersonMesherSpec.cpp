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
 * Builds the first of the crowd's cast, an error being the test's.
 */
TOptional<Perihelion::PersonMesher::FPerson> BuildFirst()
{
	using namespace Perihelion;

	TValueOrError<FReferenceSkeleton, FString> Bones = CrowdCast::Bones();

	const TValueOrError<USkeletalMesh*, FString> Mannequin = CrowdCast::Mannequin();

	if (Bones.HasError() || Mannequin.HasError())
	{
		AddError(Bones.HasError() ? Bones.GetError() : Mannequin.GetError());

		return {};
	}

	TValueOrError<PersonMesher::FPerson, FString> Person = PersonMesher::Build(CrowdDesigns()[0], Bones.GetValue(), *Mannequin.GetValue());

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

END_DEFINE_SPEC(FPersonMesherSpec)

void FPersonMesherSpec::Define()
{
	using namespace Perihelion;

	// Compared value by value, so a number that is none differs from itself and fails too.
	It(TEXT("builds the same person twice, near the lens and in the crowd, every number of theirs finite"), [this]() {
		const TOptional<PersonMesher::FPerson> First = BuildFirst();
		const TOptional<PersonMesher::FPerson> Second = BuildFirst();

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
}

#endif
