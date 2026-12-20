#include "Misc/AutomationTest.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "StaticMeshAttributes.h"
#include "UDynamicMesh.h"

#include "Finish.h"
#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/MeshAssetWriter.h"
#include "Kernel/TransientDynamicMesh.h"
#include "Probe/ProbeModel.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FProbeModelSpec, "Perihelion.ProbeModel", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** A probe mesh: its name, how it is modelled and the finishes it is made of, in the order of their material ids. */
struct FProbePart
{
	const TCHAR* Name;
	void (*Model)(const Perihelion::FTransientDynamicMesh& Mesh);
	TArray<Perihelion::EFinish> Finishes;
};

/** The names of the material slots a modelled mesh's description has, in their order; empty when the mesh cannot be described. */
static TArray<FName> SlotNames(const Perihelion::FTransientDynamicMesh& Mesh)
{
	TArray<FName> Names;
	Mesh.Get()->ProcessMesh([&Names](const UE::Geometry::FDynamicMesh3& Read) {
		const TValueOrError<FMeshDescription, FString> Description = Perihelion::DynamicMeshAssetWriter::ToMeshDescription(Read, Perihelion::MeshAssetWriter::FinishSlots());

		if (Description.HasError())
		{
			return;
		}

		const TPolygonGroupAttributesConstRef<FName> Slots = FStaticMeshConstAttributes(Description.GetValue()).GetPolygonGroupMaterialSlotNames();

		for (const FPolygonGroupID Group : Description.GetValue().PolygonGroups().GetElementIDs())
		{
			Names.Add(Slots[Group]);
		}
	});

	return Names;
}

END_DEFINE_SPEC(FProbeModelSpec)

void FProbeModelSpec::Define()
{
	using Perihelion::EFinish;

	const FProbePart Parts[] = {
		{TEXT("deck"), &Perihelion::ProbeModel::Deck, {EFinish::Matte}},
		{TEXT("LED wall"), &Perihelion::ProbeModel::LedWall, {EFinish::WaveformScreen}},
		{TEXT("pillar"), &Perihelion::ProbeModel::Pillar, {EFinish::BrushedAluminium}},
		{TEXT("speaker"), &Perihelion::ProbeModel::Speaker, {EFinish::CoatedBody, EFinish::PerforatedGrille}},
		{TEXT("truss"), &Perihelion::ProbeModel::Truss, {EFinish::BrushedAluminium}},
	};

	for (const FProbePart& Part : Parts)
	{
		It(FString::Printf(TEXT("models the %s without a Geometry Script error, in its finishes and no other, rounded corners included"), Part.Name), [this, Part]() {
			const Perihelion::FTransientDynamicMesh Mesh;
			Part.Model(Mesh);

			const TOptional<FString> Error = Mesh.Error();
			TestFalse(TEXT("Geometry Script error"), Error.IsSet());

			const FString Expected = FString::JoinBy(Part.Finishes, TEXT(", "), [](const EFinish Finish) {
				return FString(Perihelion::FinishName(Finish));
			});
			const FString Found = FString::JoinBy(SlotNames(Mesh), TEXT(", "), [](const FName Slot) {
				return Slot.ToString();
			});

			TestEqual(TEXT("Finishes"), Found, Expected);
		});
	}
}

#endif
