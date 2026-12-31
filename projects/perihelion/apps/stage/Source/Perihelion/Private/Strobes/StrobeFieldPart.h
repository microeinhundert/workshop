#pragma once

#include "CoreMinimal.h"

#include "StagePart.h"
#include "StrobeField.h"

#include "StrobeFieldPart.generated.h"

class UInstancedStaticMeshComponent;
class USpotLightComponent;
class UTextureLightProfile;

/**
 * The strobe field under the hall's roof (`Perihelion::StrobeField`): the strobes' bodies and faces, each an instanced
 * mesh, and the lights of their flash. A face shows its strobe's light and lights nothing; a spot light before each, as
 * long as the bar and with the fan of its light as its profile, lights the crowd, the floor, the stands, the roof's
 * steel and the haze; right round the face, where the fog's cells are too coarse for it, a glow of its own is drawn.
 * The light casts ray-traced shadows and stays out of Lumen's scene, which gathers over many frames and would bring a
 * flash late and hold on to it. A dark light is hidden and costs nothing.
 */
UCLASS()
class UPerihelionStrobeFieldPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Lights the faces and the zones of the strobes that changed.
	 */
	void ShowFrame(const Perihelion::FShowFrame& Frame) override;

	/**
	 * Asks where the light of each strobe that shines ends, which the reach check holds against the stage's triangles.
	 */
	void ShowLight(const Perihelion::FShowFrame& Frame, const UPerihelionFrameLight& Light, UPerihelionLightReach& Reach) override;

protected:
	/**
	 * Hangs the strobes and sets up their lights, dark.
	 */
	void Build() override;

private:
	/**
	 * Lights the zones' lights, as many as the console asks for.
	 */
	void ShowZones(TConstArrayView<Perihelion::FStrobeState> Strobes);

	/**
	 * Lights the haze right before the faces that shine, and leaves it out while none does.
	 */
	void ShowGlows(TConstArrayView<Perihelion::FStrobeState> Strobes);

	/**
	 * The strobes' bodies.
	 */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Bodies;

	/**
	 * Their faces.
	 */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Faces;

	/**
	 * The glow of the haze right before each face, drawn only while one shines.
	 */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Glows;

	/**
	 * The lights, one for each strobe; those over the count of zones the console asks for stay dark.
	 */
	UPROPERTY()
	TArray<TObjectPtr<USpotLightComponent>> Lights;

	/**
	 * The bar's fan as a light's profile; null where the Generator has not written it.
	 */
	UPROPERTY()
	TObjectPtr<UTextureLightProfile> BarProfile;

	/**
	 * The plates' fan as one.
	 */
	UPROPERTY()
	TObjectPtr<UTextureLightProfile> PlateProfile;

	/**
	 * The zones the lights stand for.
	 */
	TArray<Perihelion::StrobeField::FZone> Zones;

	/**
	 * How many lights to a row those zones were laid out for; 0 for none.
	 */
	int32 LaidLightsPerRow = 0;

	/**
	 * What each face's instance holds, strobe by strobe.
	 */
	TArray<float> FaceData;

	/**
	 * What each glow's instance holds, strobe by strobe.
	 */
	TArray<float> GlowData;
};
