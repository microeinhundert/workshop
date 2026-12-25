#include "Misc/AutomationTest.h"

#include "GeometryScript/MeshBooleanFunctions.h"
#include "GeometryScript/MeshPrimitiveFunctions.h"
#include "UDynamicMesh.h"
#include "UObject/UObjectGlobals.h"
#include "UObject/WeakObjectPtrTemplates.h"

#include "Kernel/TransientDynamicMesh.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * How long a mesh modelled in the Generator lives, and how a Geometry Script call that failed on it is heard of.
 */
BEGIN_DEFINE_SPEC(FTransientDynamicMeshSpec, "Perihelion.TransientDynamicMesh", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FTransientDynamicMeshSpec)

void FTransientDynamicMeshSpec::Define()
{
	It(TEXT("keeps its mesh through a garbage collection while it lives, and lets it go after"), [this]() {
		TWeakObjectPtr<UDynamicMesh> Mesh;

		{
			const Perihelion::FTransientDynamicMesh Transient;
			Mesh = Transient.Get();

			CollectGarbage(GARBAGE_COLLECTION_KEEPFLAGS);

			TestTrue(TEXT("Kept while it lives"), Mesh.IsValid());
		}

		CollectGarbage(GARBAGE_COLLECTION_KEEPFLAGS);

		TestFalse(TEXT("Kept after it went"), Mesh.IsValid());
	});

	It(TEXT("reports no error while every call succeeds"), [this]() {
		const Perihelion::FTransientDynamicMesh Mesh;

		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendBox(Mesh.Get(), {}, FTransform::Identity, 100.0f, 100.0f, 100.0f, 0, 0, 0, EGeometryScriptPrimitiveOriginMode::Base, Mesh.Debug());

		TestFalse(TEXT("Error"), Mesh.Error().IsSet());
	});

	It(TEXT("reports the error a call gives its debug sink, in Geometry Script's words"), [this]() {
		// Geometry Script logs the failure too, in the editor's language; its name for the missing input is the same in
		// every language.
		AddExpectedMessagePlain(TEXT("ApplyMeshBoolean: ToolMesh"), ELogVerbosity::Error, EAutomationExpectedMessageFlags::Contains, 1);
		const Perihelion::FTransientDynamicMesh Mesh;

		UGeometryScriptLibrary_MeshBooleanFunctions::ApplyMeshBoolean(Mesh.Get(), FTransform::Identity, nullptr, FTransform::Identity, EGeometryScriptBooleanOperation::Union, {}, Mesh.Debug());

		const TOptional<FString> Error = Mesh.Error();
		TestTrue(TEXT("Error"), Error.IsSet() && Error->Contains(TEXT("ApplyMeshBoolean: ToolMesh")));
	});
}

#endif
