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
		FMaterialValue Centred(FMaterialGraph& Graph)
		{
			return Graph.Multiply(Graph.Subtract(Graph.TextureCoordinate(0), Graph.Constant(FVector2D(0.5, 0.5))), Graph.Constant(2.0f));
		}

		/**
		 * The CO2 fog's volume material, which every particle of a jet draws into the volumetric fog: a ball of white droplets and snow round the particle's centre, its edge softened and its
		 * body broken by turbulence that travels with it, and its extinction the jet's at that point of the plume (the particle's alpha) times the nozzle's. The fog scatters every light that
		 * crosses it, the beams' and the wall's colours included, and hides what stands behind it.
		 */
		TValueOrError<void, FString> BuildCo2Fog(FMaterialGraph& Graph)
		{
			const FMaterialValue Particle = ParticleExpressions::Color(Graph);
			const FMaterialValue Offset = Graph.Subtract(Graph.WorldPosition(), ParticleExpressions::Position(Graph));
			const FMaterialValue Radius = ParticleExpressions::Radius(Graph);
			const FMaterialValue Reach = Graph.Divide(ParticleExpressions::Dot(Graph, Offset, Offset), Graph.Multiply(Radius, Radius));
			const FMaterialValue Ball = Graph.Saturate(Graph.OneMinus(Reach));
			const FMaterialValue Turbulence = ParticleExpressions::Noise(Graph, Graph.Add(Offset, Graph.Multiply(ParticleExpressions::Random(Graph), Graph.Constant(1000.0f))), 0.012f, 4);
			const FMaterialValue Body = Graph.Multiply(Graph.Multiply(Ball, Ball), Graph.Add(Graph.Constant(0.3f), Graph.Multiply(Turbulence, Graph.Constant(1.4f))));
			const FMaterialValue Extinction = Graph.Multiply(Graph.Multiply(Body, FMaterialGraph::Channel(Particle, TextureChannel::Alpha)), Graph.Scalar(TEXT("NozzleExtinction"), static_cast<float>(EffectDevices::Co2Jet.NozzleExtinction)));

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
			const FMaterialValue Particle = ParticleExpressions::Color(Graph);
			const FMaterialValue Across = Centred(Graph);
			const FMaterialValue Disc = Graph.Saturate(Graph.OneMinus(ParticleExpressions::Dot(Graph, Across, Across)));
			const FMaterialValue Coordinates = Graph.Add(Graph.Multiply(Graph.TextureCoordinate(0), Graph.Constant(0.55f)), Graph.Multiply(ParticleExpressions::Random(Graph), Graph.Constant(FVector2D(7.31, 3.17))));
			const FMaterialValue Turbulence = FMaterialGraph::Channel(Graph.Texture(TEXT("Turbulence"), Noise, SAMPLERTYPE_LinearColor, Coordinates), TextureChannel::Red);
			const FMaterialValue Erosion = FMaterialGraph::Channel(Particle, TextureChannel::Alpha);
			const FMaterialValue Tongue = Graph.Saturate(Graph.Multiply(Graph.Subtract(Graph.Multiply(Graph.Multiply(Turbulence, Disc), Graph.Constant(2.2f)), Graph.OneMinus(Erosion)), Graph.Constant(3.0f)));
			const FMaterialValue Shape = ParticleExpressions::DepthFade(Graph, Tongue, 40.0f);

			Graph.Connect(MP_EmissiveColor, Graph.Multiply(FMaterialGraph::Channel(Particle, TextureChannel::Rgb), Shape));

			return MakeValue();
		}

		/**
		 * A granule's streak: as long as the granule travels while the shutter is open (the sprite's length, which the system stretches by its speed), bright along its middle and soft at its
		 * ends. The particle's colour is the granule's light per metre of streak (its luminance times its area over the sprite's width), so dividing by the streak's length keeps the light a
		 * granule leaves on the sensor the same however fast it flies, as a shutter does; `1 / 0.53` restores what the soft profile takes.
		 */
		TValueOrError<void, FString> BuildSpark(FMaterialGraph& Graph)
		{
			const FMaterialValue Across = Centred(Graph);
			const FMaterialValue Width = Graph.Mask(Across, true, false);
			const FMaterialValue Along = Graph.Mask(Across, false, true);
			const FMaterialValue Profile = Graph.Saturate(Graph.OneMinus(Graph.Multiply(Width, Width)));
			const FMaterialValue Ends = Graph.Saturate(Graph.OneMinus(Graph.Multiply(Graph.Multiply(Along, Along), Graph.Multiply(Along, Along))));
			const FMaterialValue LengthMetres = Graph.Multiply(Graph.Mask(ParticleExpressions::Size(Graph), false, true), Graph.Constant(0.01f));
			const FMaterialValue PerMetre = FMaterialGraph::Channel(ParticleExpressions::Color(Graph), TextureChannel::Rgb);

			Graph.Connect(MP_EmissiveColor, Graph.Multiply(Graph.Divide(PerMetre, LengthMetres), Graph.Multiply(Graph.Multiply(Profile, Ends), Graph.Constant(1.0f / 0.53f))));

			return MakeValue();
		}

		/** The hot air over a flame: no light of its own, only the scene behind it shifted along the relief's slopes, as strongly as the particle's alpha says and fading to its edge. */
		TValueOrError<void, FString> BuildHeatShimmer(FMaterialGraph& Graph, UTexture& Relief)
		{
			const FMaterialValue Across = Centred(Graph);
			const FMaterialValue Disc = Graph.Saturate(Graph.OneMinus(ParticleExpressions::Dot(Graph, Across, Across)));
			const FMaterialValue Coordinates = Graph.Add(Graph.TextureCoordinate(0), Graph.Multiply(ParticleExpressions::Random(Graph), Graph.Constant(FVector2D(5.3, 2.9))));
			const FMaterialValue Slope = Graph.Mask(Graph.Texture(TEXT("Ripples"), Relief, SAMPLERTYPE_Normal, Coordinates), true, true);
			const FMaterialValue Strength = Graph.Multiply(Graph.Multiply(Disc, FMaterialGraph::Channel(ParticleExpressions::Color(Graph), TextureChannel::Alpha)), Graph.Constant(0.012f));

			Graph.GetMaterial().RefractionMethod = RM_2DOffset;
			Graph.Connect(MP_EmissiveColor, Graph.Constant(FLinearColor::Black));
			Graph.Connect(MP_Opacity, Graph.Constant(0.0f));
			Graph.Connect(MP_Refraction, Graph.Multiply(Slope, Strength));

			return MakeValue();
		}
	}
}

// The effects' textures and materials: the CO2 fog, the flames, their shimmer and the sparks.
PERIHELION_GENERATOR_STEP(EffectMaterials, Perihelion::StepOrder::Materials)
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

	for (const TValueOrError<UMaterial*, FString>& Material : Written)
	{
		if (Material.HasError())
		{
			return MakeError(Material.GetError());
		}
	}

	return MakeValue();
}
