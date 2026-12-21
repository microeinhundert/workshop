#include "Engine/Texture2D.h"
#include "Materials/Material.h"

#include "EffectDevices.h"
#include "Effects/ParticleExpressions.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Surfaces/PeriodicNoise.h"
#include "Surfaces/TextureBaker.h"

namespace Perihelion::EffectMaterials
{
	namespace
	{
		/** The turbulence a flame's sprites are cut from: two independent fields of fractal noise, red and green, each tiling over its texture. */
		const FTexturePattern FlameNoise = {
			.Name = EffectDevices::FlameNoiseTexture,
			.Width = 256,
			.Height = 256,
			.Content = ETextureContent::Masks,
			.Value =
				[](const FVector2D Point) {
			return FLinearColor(PeriodicNoise::Fractal(Point, FIntPoint(4, 4), 5, 11), PeriodicNoise::Fractal(Point, FIntPoint(6, 6), 4, 29), 0.0f, 1.0f);
		},
		};

		/**
		 * The hot air's ripples over a flame: the gradient of a relief of fractal noise, a few millimetres high over a 20 cm tile, which turns the scene behind it a few pixels this way and
		 * that, as the varying density of hot air does.
		 */
		const FTexturePattern ShimmerRelief = {
			.Name = EffectDevices::ShimmerReliefTexture,
			.Width = 256,
			.Height = 256,
			.Content = ETextureContent::Relief,
			.TileMillimetres = FVector2D(200.0, 200.0),
			.Value =
				[](const FVector2D Point) {
			return FLinearColor(3.0f * PeriodicNoise::Fractal(Point, FIntPoint(5, 5), 4, 47), 0.0f, 0.0f, 1.0f);
		},
		};

		/** A sprite's place across its quad, from -1 to 1 on each axis about its centre, float2. */
		FGraphValue Centred(FMaterialGraph& Graph)
		{
			return (Graph.TextureCoordinate(0) - Graph.Constant(FVector2D(0.5, 0.5))) * 2.0;
		}

		/** A soft disc over a sprite: 1 at its centre, falling to 0 at its rim. */
		FGraphValue Disc(FMaterialGraph& Graph)
		{
			const FGraphValue Across = Centred(Graph);
			return Graph.Saturate(1.0 - Graph.Dot(Across, Across));
		}

		/**
		 * The CO2 fog's volume material, which every particle of a jet draws into the volumetric fog: a ball of white droplets and snow round the particle's centre, its edge softened and its
		 * body broken by turbulence that travels with it, and its extinction the jet's at that point of the plume (the particle's alpha) times the nozzle's. The fog scatters every light that
		 * crosses it, the beams' and the wall's colours included, and hides what stands behind it.
		 */
		TValueOrError<void, FString> BuildCo2Fog(FMaterialGraph& Graph)
		{
			const FGraphValue Particle = ParticleExpressions::Color(Graph);
			const FGraphValue Offset = Graph.WorldPosition() - ParticleExpressions::Position(Graph);
			const FGraphValue Radius = ParticleExpressions::Radius(Graph);
			const FGraphValue Ball = Graph.Saturate(1.0 - Graph.Dot(Offset, Offset) / (Radius * Radius));
			const FGraphValue Turbulence = ParticleExpressions::Noise(Graph, Offset + ParticleExpressions::Random(Graph) * 1000.0, 0.012f, 4);
			const FGraphValue Body = Ball * Ball * (0.3 + Turbulence * 1.4);
			const FGraphValue Extinction = Body * Particle.Channel(TextureChannel::Alpha) * Graph.Scalar(TEXT("NozzleExtinction"), static_cast<float>(EffectDevices::Co2Jet.NozzleExtinction));

			Graph.Connect(MP_BaseColor, Graph.Constant(FLinearColor::White));
			Graph.Connect(MP_SubsurfaceColor, Extinction);

			return MakeValue();
		}

		/**
		 * A flame's sprite: a soft disc of burning gas cut by turbulence, glowing with the particle's colour (its black-body colour times its luminance in nits, which the system sets along
		 * its life). As the particle ages its alpha falls and the turbulence eats it from the edges in, so the flame tears into tongues and breaks up at its top. It fades where it meets
		 * the deck.
		 */
		TValueOrError<void, FString> BuildFlame(FMaterialGraph& Graph, UTexture& Noise)
		{
			const FGraphValue Particle = ParticleExpressions::Color(Graph);
			const FGraphValue Coordinates = Graph.TextureCoordinate(0) * 0.55 + ParticleExpressions::Random(Graph) * Graph.Constant(FVector2D(7.31, 3.17));
			const FGraphValue Turbulence = Graph.Texture(TEXT("Turbulence"), Noise, SAMPLERTYPE_LinearColor, Coordinates).Channel(TextureChannel::Red);
			const FGraphValue Erosion = Particle.Channel(TextureChannel::Alpha);
			const FGraphValue Tongue = Graph.Saturate((Turbulence * Disc(Graph) * 2.2 - (1.0 - Erosion)) * 3.0);
			const FGraphValue Shape = ParticleExpressions::DepthFade(Graph, Tongue, 40.0f);

			Graph.Connect(MP_EmissiveColor, Particle.Channel(TextureChannel::Rgb) * Shape);

			return MakeValue();
		}

		/**
		 * A granule's streak: as long as the granule travels while the shutter is open (the sprite's length, which the system stretches by its speed), bright along its middle and soft at its
		 * ends. The particle's colour is the granule's light per metre of streak (its luminance times its area over the sprite's width), so dividing by the streak's length keeps the light a
		 * granule leaves on the sensor the same however fast it flies, as a shutter does; `1 / 0.53` restores what the soft profile takes.
		 */
		TValueOrError<void, FString> BuildSpark(FMaterialGraph& Graph)
		{
			const FGraphValue Across = Centred(Graph);
			const FGraphValue Width = Across.X();
			const FGraphValue Along = Across.Y();
			const FGraphValue Profile = Graph.Saturate(1.0 - Width * Width);
			const FGraphValue Ends = Graph.Saturate(1.0 - Along * Along * Along * Along);
			const FGraphValue LengthMetres = ParticleExpressions::Size(Graph).Y() * 0.01;
			const FGraphValue PerMetre = ParticleExpressions::Color(Graph).Channel(TextureChannel::Rgb);

			Graph.Connect(MP_EmissiveColor, PerMetre / LengthMetres * (Profile * Ends * (1.0 / 0.53)));

			return MakeValue();
		}

		/** The hot air over a flame: no light of its own, only the scene behind it shifted along the relief's slopes, as strongly as the particle's alpha says and fading to its edge. */
		TValueOrError<void, FString> BuildHeatShimmer(FMaterialGraph& Graph, UTexture& Relief)
		{
			const FGraphValue Coordinates = Graph.TextureCoordinate(0) + ParticleExpressions::Random(Graph) * Graph.Constant(FVector2D(5.3, 2.9));
			const FGraphValue Slope = Graph.Texture(TEXT("Ripples"), Relief, SAMPLERTYPE_Normal, Coordinates).XY();
			const FGraphValue Strength = Disc(Graph) * ParticleExpressions::Color(Graph).Channel(TextureChannel::Alpha) * 0.012;

			Graph.GetMaterial().RefractionMethod = RM_2DOffset;
			Graph.Connect(MP_EmissiveColor, Graph.Constant(FLinearColor::Black));
			Graph.Connect(MP_Opacity, Graph.Constant(0.0));
			Graph.Connect(MP_Refraction, Slope * Strength);

			return MakeValue();
		}
	}
}

// The effects' textures and materials: the CO2 fog, the flames, their shimmer and the sparks.
PERIHELION_GENERATOR_STEP(EffectMaterials, Perihelion::StepOrder::Materials, ShowCollection)
{
	using namespace Perihelion;

	const TValueOrError<UTexture2D*, FString> Noise = TextureBaker::Bake(Context, EffectMaterials::FlameNoise);
	const TValueOrError<UTexture2D*, FString> Relief = TextureBaker::Bake(Context, EffectMaterials::ShimmerRelief);

	if (Noise.HasError() || Relief.HasError())
	{
		return MakeError(Noise.HasError() ? Noise.GetError() : Relief.GetError());
	}

	const TArray<EMaterialUsage> Sprites = {MATUSAGE_NiagaraSprites};
	const FMaterialSettings Fog = {.Domain = MD_Volume, .Blend = BLEND_Additive, .ShadingModel = MSM_DefaultLit, .Usages = Sprites};
	const FMaterialSettings Glow = {.Domain = MD_Surface, .Blend = BLEND_Additive, .ShadingModel = MSM_Unlit, .Usages = Sprites};
	const FMaterialSettings Shimmer = {.Domain = MD_Surface, .Blend = BLEND_Translucent, .ShadingModel = MSM_Unlit, .Usages = Sprites};

	const TValueOrError<UMaterial*, FString> Written[] = {
		MaterialAssetWriter::WriteGraphMaterial(Context, EffectDevices::Co2FogMaterial, Fog, &EffectMaterials::BuildCo2Fog),
		MaterialAssetWriter::WriteGraphMaterial(Context, EffectDevices::FlameMaterial, Glow,
			[&Noise](FMaterialGraph& Graph) {
		return EffectMaterials::BuildFlame(Graph, *Noise.GetValue());
	}),
		MaterialAssetWriter::WriteGraphMaterial(Context, EffectDevices::SparkMaterial, Glow, &EffectMaterials::BuildSpark),
		MaterialAssetWriter::WriteGraphMaterial(Context, EffectDevices::HeatShimmerMaterial, Shimmer,
			[&Relief](FMaterialGraph& Graph) {
		return EffectMaterials::BuildHeatShimmer(Graph, *Relief.GetValue());
	}),
	};

	TArray<UMaterialInterface*> Materials;

	for (const TValueOrError<UMaterial*, FString>& Material : Written)
	{
		if (Material.HasError())
		{
			return MakeError(Material.GetError());
		}

		Materials.Add(Material.GetValue());
	}

	return MaterialAssetWriter::Compile(Materials);
}
