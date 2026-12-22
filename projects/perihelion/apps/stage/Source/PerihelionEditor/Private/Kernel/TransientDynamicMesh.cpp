#include "Kernel/TransientDynamicMesh.h"

#include "GeometryScript/GeometryScriptTypes.h"
#include "UDynamicMesh.h"
#include "UObject/Package.h"

namespace Perihelion
{
	FTransientDynamicMesh::FTransientDynamicMesh() : Mesh(NewObject<UDynamicMesh>(GetTransientPackage(), NAME_None, RF_Transient)), DebugSink(NewObject<UGeometryScriptDebug>(GetTransientPackage(), NAME_None, RF_Transient))
	{
	}

	FTransientDynamicMesh::~FTransientDynamicMesh()
	{
		// The collector may run long after the mesh is let go, and the Generator models many meshes between two
		// collections: their geometry goes now.
		Mesh->Reset();
	}

	UDynamicMesh* FTransientDynamicMesh::Get() const
	{
		return Mesh.Get();
	}

	UGeometryScriptDebug* FTransientDynamicMesh::Debug() const
	{
		return DebugSink.Get();
	}

	TOptional<FString> FTransientDynamicMesh::Error() const
	{
		TArray<FString> Errors;

		for (const FGeometryScriptDebugMessage& Message : DebugSink->Messages)
		{
			if (Message.MessageType == EGeometryScriptDebugMessageType::ErrorMessage)
			{
				Errors.Add(Message.Message.ToString());
			}
		}

		if (Errors.IsEmpty())
		{
			return {};
		}

		return FString::Join(Errors, TEXT("\n"));
	}
}
