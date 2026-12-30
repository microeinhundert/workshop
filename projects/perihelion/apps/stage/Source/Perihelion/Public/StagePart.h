#pragma once

#include "Components/SceneComponent.h"
#include "CoreMinimal.h"

#include "RigLayout.h"

#include "StagePart.generated.h"

class UInstancedStaticMeshComponent;
class UPerihelionLightReach;
class UStaticMesh;
class UStaticMeshComponent;

namespace Perihelion
{
	struct FShowFrame;
}

/**
 * One part of the stage (the venue, the props, the rig's light, the air, the crowd, the performer): a component the
 * stage actor owns. The stage finds every concrete subclass of this class in the runtime module and creates one of
 * each as a default subobject named after its class, in the order of the class names, so a new part needs no shared
 * list: a subclass is enough. Every part is attached to the stage's root, which stands at the stage plan's origin.
 *
 * A part has two jobs. `Build` makes its pieces from the Generator's assets, through the helpers below, so
 * every part makes, names and replaces its pieces the same way; a piece a carrier holds hangs from that
 * carrier's root (`Carrier`), which the stage moves. `ShowFrame` shows a frame of the show on what it built.
 */
UCLASS(Abstract)
class PERIHELION_API UPerihelionStagePart : public USceneComponent
{
	GENERATED_BODY()

public:
	/**
	 * Builds the part anew: removes the pieces the last build made, then runs `Build`. The stage
	 * calls it from its construction (`OnConstruction`), which runs when the map's Generator spawns
	 * the stage and again whenever the editor reconstructs it, and the map saves what it built; a
	 * game, which runs no construction, calls it again as the part begins play (`BeginPlay`).
	 */
	void Assemble();

	/**
	 * Builds the part again where the map loaded it: a game runs no construction, so the part would otherwise
	 * show the pieces it built when the Generator saved the map, however its code changed since. What the
	 * Generator writes (meshes, materials, textures, the crowd) still needs `npm run unreal:generate`.
	 */
	void BeginPlay() override;

	/**
	 * Shows a frame of the show: moves, aims, colours and dims what the part built. The stage calls it
	 * at most once a tick, and only with a frame that differs from the last it handed over, so a part
	 * sets a component only where a field it reads changed. A part that never changes ignores it. What
	 * another part shows of the frame is read in `ShowLight`: here that part may not have shown it yet.
	 */
	virtual void ShowFrame(const Perihelion::FShowFrame& Frame);

	/**
	 * Asks for the rays of the part's lights, which end at the first solid thing in their way, and shows what another
	 * part's light falls on. The stage calls it once every part has shown the frame, so everything stands and shines
	 * as the frame has it, with the rays of the last frame forgotten: a part asks for all of its own each time. A part
	 * that neither throws such light nor is lit by another's ignores it.
	 */
	virtual void ShowLight(const Perihelion::FShowFrame& Frame, UPerihelionLightReach& Reach);

protected:
	/**
	 * Makes the part's pieces, each through `NewPiece` and the
	 * helpers built on it, so the next `Assemble` replaces them.
	 */
	virtual void Build() PURE_VIRTUAL(UPerihelionStagePart::Build, );

	/**
	 * A Generator mesh by its name; where the Generator has not written it, null, with a warning naming it.
	 */
	UStaticMesh* FindMesh(FStringView Name) const;

	/**
	 * A new piece of a component class, named, attached to a parent and
	 * registered, replacing a component an earlier build left under the same name.
	 */
	template <typename TComponent> TComponent& NewPiece(const FName Name, USceneComponent& Parent)
	{
		return *CastChecked<TComponent>(&NewPieceOf(TComponent::StaticClass(), Name, Parent));
	}

	/**
	 * A piece showing a Generator mesh at a transform of the stage plan,
	 * relative to its parent; null where the mesh has not been generated.
	 */
	UStaticMeshComponent* NewMeshPiece(FName Name, USceneComponent& Parent, FStringView Mesh, const FTransform& PlanTransform = FTransform::Identity);

	/**
	 * An instanced piece showing a Generator mesh at transforms of the stage
	 * plan, relative to its parent; null where the mesh has not been generated.
	 */
	UInstancedStaticMeshComponent* NewInstancedPiece(FName Name, USceneComponent& Parent, FStringView Mesh, TConstArrayView<FTransform> PlanTransforms);

	/**
	 * The root of what a carrier holds, which the stage moves with the carrier:
	 * a rail's or flown batten's, or the stage's own root for `ECarrier::Fixed`.
	 */
	USceneComponent& Carrier(Perihelion::ECarrier Carrier, int32 Index) const;

private:
	/**
	 * The untyped `NewPiece`.
	 */
	USceneComponent& NewPieceOf(UClass* Class, FName Name, USceneComponent& Parent);

	/**
	 * Every piece the last build made, which the next removes.
	 */
	UPROPERTY()
	TArray<TObjectPtr<USceneComponent>> Pieces;
};
