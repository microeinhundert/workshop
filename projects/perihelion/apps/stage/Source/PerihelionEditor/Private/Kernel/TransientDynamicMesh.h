#pragma once

#include "CoreMinimal.h"
#include "UObject/StrongObjectPtr.h"

class UDynamicMesh;
class UGeometryScriptDebug;

namespace Perihelion
{
	/**
	 * A dynamic mesh to model one asset with Geometry Script in the Generator: a mesh of its own, outside any pool,
	 * kept from the garbage collector while it lives and emptied and let go when it goes, with the debug sink to give
	 * every Geometry Script call, which otherwise fails without a word and leaves the mesh as it was.
	 */
	class FTransientDynamicMesh
	{
	public:
		/**
		 * An empty mesh with a debug sink of its own.
		 */
		FTransientDynamicMesh();

		/**
		 * The mesh is emptied when this goes: a copy would lose it.
		 */
		FTransientDynamicMesh(const FTransientDynamicMesh&) = delete;

		/**
		 * Not assigned, for the same reason.
		 */
		FTransientDynamicMesh& operator=(const FTransientDynamicMesh&) = delete;

		/**
		 * Empties the mesh and lets the garbage collector take it and the debug sink.
		 */
		~FTransientDynamicMesh();

		/**
		 * The mesh, never null: the target or tool a Geometry Script call takes.
		 */
		UDynamicMesh* Get() const;

		/**
		 * The debug sink, never null: every Geometry Script call on the mesh takes it as its `Debug`.
		 */
		UGeometryScriptDebug* Debug() const;

		/**
		 * The errors the calls given `Debug()` reported, one per line; empty while none has.
		 */
		TOptional<FString> Error() const;

	private:
		/**
		 * The mesh, held against the garbage collector.
		 */
		TStrongObjectPtr<UDynamicMesh> Mesh;

		/**
		 * The calls' debug sink.
		 */
		TStrongObjectPtr<UGeometryScriptDebug> DebugSink;
	};
}
