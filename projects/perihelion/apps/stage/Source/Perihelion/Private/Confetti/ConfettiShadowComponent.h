#pragma once

#include "Components/PrimitiveComponent.h"
#include "CoreMinimal.h"

#include "ConfettiShadowComponent.generated.h"

class UMaterialInterface;

namespace Perihelion
{
	struct FConfettiDraw;
}

/**
 * The shadows of the confetti near the lens: a primitive no picture shows, whose triangles the engine's lights alone
 * meet on their way. The engine traces the lights' shadows in its ray-traced scene, and gives a hidden thing that casts
 * a shadow the mask those rays look for and no other, so no beam ends on a piece of paper (`UPerihelionLightReach`),
 * none lands on another's map of the ground and no reflection meets it.
 */
UCLASS()
class UPerihelionConfettiShadowComponent : public UPrimitiveComponent
{
	GENERATED_BODY()

public:
	/**
	 * Hides it but for its shadow.
	 */
	UPerihelionConfettiShadowComponent();

	/**
	 * Takes what it casts the shadows of and the pieces' material.
	 */
	void Show(const TSharedRef<Perihelion::FConfettiDraw, ESPMode::ThreadSafe>& NewDraw, UMaterialInterface& NewMaterial);

	/**
	 * Its proxy on the rendering thread; none until it is shown something, or where nothing traces rays.
	 */
	FPrimitiveSceneProxy* CreateSceneProxy() override;

	/**
	 * The hall's air over the ground the pieces come down on.
	 */
	FBoxSphereBounds CalcBounds(const FTransform& LocalToWorld) const override;

	/**
	 * Names its material.
	 */
	void GetUsedMaterials(TArray<UMaterialInterface*>& Materials, bool bShouldGetDebugMaterials) const override;

private:
	/**
	 * The pieces' material.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UMaterialInterface> Material;

	/**
	 * What the pass leaves of the pieces near the lens.
	 */
	TSharedPtr<Perihelion::FConfettiDraw, ESPMode::ThreadSafe> Draw;
};
