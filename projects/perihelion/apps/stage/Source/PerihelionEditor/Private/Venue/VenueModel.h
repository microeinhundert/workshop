#pragma once

#include "CoreMinimal.h"
#include "UObject/StrongObjectPtr.h"

#include "Finish.h"
#include "Kernel/MeshAssetWriter.h"

class UDynamicMesh;

namespace UE::Geometry
{
	class FDynamicMesh3;
}

namespace Perihelion
{
	/**
	 * A mesh of the venue being modelled with the engine's Geometry Script on a `UDynamicMesh`, in the stage plan's frame: every measurement is given in metres along the plan's axes (x across, y
	 * up, z toward the audience) and every rotation in degrees about one of them. Each shape is drawn with one of the model's material slots, by the slot's index, which the triangles keep as their
	 * material id; `VenueMeshAsset` carries the finished model into Unreal's world and writes it.
	 */
	class FVenueModel
	{
	public:
		/** A model drawn with the given slots. */
		explicit FVenueModel(TArray<FMeshSlot> Slots);

		/** A model owns its mesh: a copy would share it. */
		FVenueModel(const FVenueModel&) = delete;
		FVenueModel& operator=(const FVenueModel&) = delete;
		FVenueModel(FVenueModel&&) = default;
		FVenueModel& operator=(FVenueModel&&) = default;

		/** A model drawn with the finishes, each finish's slot at its `EFinish` index. */
		static FVenueModel WithFinishes();

		/** A box, its centre and its size along its own axes, turned by `Rotation` about its centre. */
		void Box(int32 Slot, const FVector& Centre, const FVector& Size, const FQuat& Rotation = FQuat::Identity);

		/** A box whose every edge is rounded with `Radius`, in three steps. */
		void RoundedBox(int32 Slot, const FVector& Centre, const FVector& Size, double Radius, const FQuat& Rotation = FQuat::Identity);

		/** A round tube from one point to another, capped at both ends, with as many sides as its radius needs to look round from a metre away. */
		void Tube(int32 Slot, const FVector& From, const FVector& To, double Radius);

		/** A round tube swept along a smooth curve through `Points`. */
		void Sweep(int32 Slot, TConstArrayView<FVector> Points, double Radius);

		/** A flat face of a width and a height, facing +z (toward the audience) before `Rotation`, with texture coordinates across it from 0 to 1. */
		void Panel(int32 Slot, const FVector& Centre, double Width, double Height, const FQuat& Rotation = FQuat::Identity);

		/** Every shape of another model with the same slots, moved by `Transform` (metres, the plan's axes). */
		void Append(const FVenueModel& Other, const FTransform& Transform = FTransform::Identity);

		/** The model as it stands, in centimetres along the stage plan's axes. */
		const UE::Geometry::FDynamicMesh3& Mesh() const;

		/** Its material slots. */
		TConstArrayView<FMeshSlot> Slots() const;

		/** A rotation of `Degrees` about one of the plan's axes. */
		static FQuat Turn(const FVector& Axis, double Degrees);

	private:
		/** Checks a slot index and gives it as the triangles' material id. */
		int32 MaterialId(int32 Slot) const;

		TArray<FMeshSlot> MaterialSlots;

		/** The mesh, kept from the garbage collector while the model lives. */
		TStrongObjectPtr<UDynamicMesh> Target;

		/** A mesh to shape one rounded box in before it joins the model. */
		TStrongObjectPtr<UDynamicMesh> Scratch;
	};

	/** A finish's slot index in a model `FVenueModel::WithFinishes` made. */
	constexpr int32 SlotOf(const EFinish Finish)
	{
		return static_cast<int32>(Finish);
	}
}
