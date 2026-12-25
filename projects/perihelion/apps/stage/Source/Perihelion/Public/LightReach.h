#pragma once

#include "Components/ActorComponent.h"
#include "CoreMinimal.h"

/**
 * How the reach texture is laid out: the shaders' own file, so C++ and HLSL read the same numbers.
 */
namespace Perihelion::LightReachLayout
{
#include "LightReachLayout.ush"
}

#include "LightReach.generated.h"

class FSceneViewExtensionBase;
class UPrimitiveComponent;
class UTextureRenderTarget2D;

namespace Perihelion
{
	/**
	 * One piece of the stage: a component and, where it draws many, which of its instances.
	 */
	struct FLightPiece
	{
		/**
		 * The component; none for no piece.
		 */
		TWeakObjectPtr<const UPrimitiveComponent> Component;

		/**
		 * The instance, 0 where the component draws one mesh.
		 */
		int32 Instance = 0;

		/**
		 * Whether two are the same piece.
		 */
		bool operator==(const FLightPiece& Other) const = default;
	};

	/**
	 * The rays of one light: a fan from one point over a rectangle of the reach texture, in the stage plan's frame.
	 */
	struct FLightRays
	{
		/**
		 * The rectangle's first texel (`LightReachLayout`).
		 */
		FIntPoint Texel = FIntPoint::ZeroValue;

		/**
		 * How many rays it has across and up.
		 */
		FIntPoint Size = FIntPoint(1, 1);

		/**
		 * Where every ray starts, metres.
		 */
		FVector Start = FVector::ZeroVector;

		/**
		 * The first ray's direction, of any length.
		 */
		FVector First = FVector::ZeroVector;

		/**
		 * What takes the first ray's direction to the last's of the same row, before it is brought to unit length.
		 */
		FVector Across = FVector::ZeroVector;

		/**
		 * What takes it to the last's of the same column.
		 */
		FVector Up = FVector::ZeroVector;

		/**
		 * How far along each ray its light begins, metres: a beam whose edges meet behind its lens starts at the lens,
		 * and what stands before that is not in its way. A reach is measured from `Start` all the same.
		 */
		double Begins = 0.0;

		/**
		 * The piece the light passes over: the body it leaves, which would stop it at its own window.
		 */
		FLightPiece PassedOver;

		/**
		 * The direction of one of the rays, of unit length, as the pass traces it.
		 */
		PERIHELION_API FVector Direction(const FIntPoint& Ray) const;
	};

	/**
	 * Says when the lights' reaches are not traced, once: a stage without the renderer's ray-traced scene shows every
	 * light running to the hall's own surfaces, through whatever hangs in between.
	 */
	class PERIHELION_API FLightReachWatch
	{
	public:
		/**
		 * The line to log for a frame in which rays were asked for and none was traced, the first time it happens; none
		 * otherwise.
		 */
		TOptional<FString> Observe(bool bIsAsked, bool bIsTraced);

	private:
		/**
		 * Whether the line has been given.
		 */
		bool bHasSaid = false;
	};
}

/**
 * How far the stage's lights reach before something solid stops them. Each part with light to end asks for its rays
 * (`UPerihelionStagePart::ShowLight`), and a pass on the graphics card traces them all through the renderer's own
 * ray-traced scene in every frame, once the scene has been built and before a light, the fog or the lights' own meshes
 * are drawn, so all of them read the reaches of the very frame they draw. That scene is the stage's real triangles
 * where they stand in the frame, so light ends on a tube of a truss and runs through the gap beside it.
 *
 * What a texel holds and where each light's lie is `Shaders/LightReachLayout.ush`. Without a ray-traced scene every
 * texel holds `NothingMet` and the stage says so once in an error.
 */
UCLASS()
class PERIHELION_API UPerihelionLightReach : public UActorComponent
{
	GENERATED_BODY()

public:
	/**
	 * Forgets the rays asked for.
	 */
	void Forget();

	/**
	 * Asks for a light's rays, which are traced in every frame until they are forgotten.
	 */
	void Ask(const Perihelion::FLightRays& Light);

	/**
	 * Hands the rays asked for to the renderer, where there is one.
	 */
	void Trace();

	/**
	 * Reads the reaches of the next frame drawn back from the graphics card, every texel row by row, centimetres. The
	 * reader is called on the game thread a few frames later, and never where nothing is traced.
	 */
	void ReadNext(TFunction<void(TArray<float>&&)>&& Reader);

	/**
	 * The rays asked for.
	 */
	TConstArrayView<Perihelion::FLightRays> Asked() const
	{
		return Rays;
	}

	/**
	 * The reach texture, made where there is none yet.
	 */
	UTextureRenderTarget2D& Texture();

	/**
	 * Lets the pass go with the stage.
	 */
	void EndPlay(EEndPlayReason::Type Reason) override;

private:
	/**
	 * The reach texture.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UTextureRenderTarget2D> Reaches;

	/**
	 * The rays asked for.
	 */
	TArray<Perihelion::FLightRays> Rays;

	/**
	 * The pass, which the renderer holds weakly; none until the first rays are handed over.
	 */
	TSharedPtr<FSceneViewExtensionBase, ESPMode::ThreadSafe> Pass;
};
