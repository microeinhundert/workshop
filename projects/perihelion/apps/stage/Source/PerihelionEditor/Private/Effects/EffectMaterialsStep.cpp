#include "Engine/Texture2D.h"
#include "Materials/Material.h"

#include "EffectDevices.h"
#include "Effects/ParticleExpressions.h"
#include "Kernel/CollectionWriter.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "PlumeBlock.h"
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
		 * How steep the billows' slopes get, in heights a tile: what a full channel of their texture stands for.
		 */
		constexpr float BillowSlopeRange = 14.0f;

		/**
		 * The billows of a cloud's surface, as a plume's puffs are carved with them (`Shaders/StagePuff.ush`): their height in red, and its slopes across and down the tile in green and blue, as
		 * shares of `BillowSlopeRange` about a half.
		 */
		const FTexturePattern Billows = {
			.Name = EffectDevices::BillowsTexture,
			.Width = 256,
			.Height = 256,
			.Content = ETextureContent::Fields,
			.Value =
				[](const FVector2D Point) {
			const auto Height = [](const FVector2D At) {
				return PeriodicNoise::Billows(FVector2D(FMath::Frac(At.X), FMath::Frac(At.Y)), FIntPoint(5, 5), 4, 71);
			};
			constexpr double Step = 0.5 / 256.0;
			const float Across = (Height(Point + FVector2D(Step, 0.0)) - Height(Point - FVector2D(Step, 0.0))) / static_cast<float>(2.0 * Step);
			const float Down = (Height(Point + FVector2D(0.0, Step)) - Height(Point - FVector2D(0.0, Step))) / static_cast<float>(2.0 * Step);
			return FLinearColor(Height(Point), 0.5f + 0.5f * Across / BillowSlopeRange, 0.5f + 0.5f * Down / BillowSlopeRange, 1.0f);
		},
		};

		/**
		 * How deep the creases between a puff's billows cut into it, as a share of its radius squared.
		 */
		constexpr double CreaseDepth = 0.55;

		/**
		 * How many puffs' worth of fog the light crosses behind the one it falls on, for what shines through a plume lit from behind.
		 */
		constexpr double PuffsBehind = 4.0;

		/**
		 * The CO2 fog's material, which each puff of a jet's plume (`Co2Plume`) draws on its sprite: a billowing ball of white, lit as a surface by every light that falls on it and by the wall's
		 * light in the hall, letting through where it is thin the light that falls on its back, as opaque as its extinction (the particle's alpha, per metre) makes it, and as deep as it is wide.
		 */
		TValueOrError<void, FString> BuildCo2Fog(FMaterialGraph& Graph, UTexture& BillowsTexture)
		{
			const FGraphValue RadiusMetres = ParticleExpressions::Size(Graph).X() * 0.005;
			const TArray<TPair<FName, FGraphValue>> Inputs = {
				{TEXT("Coordinates"), Graph.TextureCoordinate(0)},
				{TEXT("Random"), ParticleExpressions::Random(Graph)},
				{TEXT("Extinction"), ParticleExpressions::Color(Graph).Channel(TextureChannel::Alpha)},
				{TEXT("RadiusMetres"), RadiusMetres},
				{TEXT("Billows"), Graph.TextureObject(BillowsTexture)},
				{TEXT("SlopeRange"), Graph.Constant(BillowSlopeRange)},
				{TEXT("CreaseDepth"), Graph.Constant(CreaseDepth)},
				{TEXT("PuffsBehind"), Graph.Constant(PuffsBehind)},
				{TEXT("Anisotropy"), Graph.Constant(PlumeBlock::FogAnisotropy)},
			};
			const TArray<FString> Include = {TEXT("StagePuff.ush")};

			// Each property's shader keeps only what it reads of the puff.
			const auto OfPuff = [&Graph, &Inputs, &Include](const TCHAR* const Description, const ECustomMaterialOutputType Type, const TCHAR* const Returned) {
				const FString Body = FString::Printf(TEXT("const FStagePuff Puff = StagePuff(Coordinates, Random, Billows, BillowsSampler, SlopeRange, CreaseDepth);\nreturn %s;"), Returned);
				return Graph.Custom(Description, Type, Body, Inputs, Include);
			};
			const FGraphValue Transmission = OfPuff(TEXT("Transmission"), CMOT_Float1, TEXT("StagePuffTransmission(StagePuffDepth(Puff.Body, Extinction, RadiusMetres) * PuffsBehind, Anisotropy)"));

			Graph.Connect(MP_BaseColor, (1.0 - Transmission) * Graph.Constant(FLinearColor::White));
			Graph.Connect(MP_SubsurfaceColor, Transmission * Graph.Constant(FLinearColor::White));
			Graph.Connect(MP_Specular, Graph.Constant(0.0));
			Graph.Connect(MP_Roughness, Graph.Constant(1.0));
			Graph.Connect(MP_Normal, OfPuff(TEXT("Normal"), CMOT_Float3, TEXT("Puff.Normal")));
			Graph.Connect(MP_OpacityMask, OfPuff(TEXT("Mask"), CMOT_Float1, TEXT("StagePuffMask(StagePuffDepth(Puff.Body, Extinction, RadiusMetres), Parameters.SvPosition.xy, Random)")));
			Graph.Connect(MP_PixelDepthOffset, OfPuff(TEXT("Depth"), CMOT_Float1, TEXT("RadiusMetres * 100.0 * (1.0 - sqrt(saturate(Puff.Body)))")));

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

// The effects' textures and materials (the CO2 fog, the flames, their shimmer and the sparks), and the collection of the plumes that stand in the air, which the beams' materials read.
PERIHELION_GENERATOR_STEP(EffectMaterials, Perihelion::StepOrder::Materials, ShowCollection)
{
	using namespace Perihelion;

	TArray<FName> PlumeVectors;

	for (int32 Plume = 0; Plume < PlumeBlock::Capacity; ++Plume)
	{
		for (int32 Vector = 0; Vector < PlumeBlock::VectorsPerPlume; ++Vector)
		{
			PlumeVectors.Add(FName(PlumeBlock::VectorName(Plume, Vector)));
		}
	}

	CollectionWriter::Write(Context, PlumeBlock::Collection, {{.Name = PlumeBlock::Count}}, PlumeVectors);

	const TValueOrError<UTexture2D*, FString> Noise = TextureBaker::Bake(Context, EffectMaterials::FlameNoise);
	const TValueOrError<UTexture2D*, FString> Relief = TextureBaker::Bake(Context, EffectMaterials::ShimmerRelief);
	const TValueOrError<UTexture2D*, FString> Billows = TextureBaker::Bake(Context, EffectMaterials::Billows);

	for (const TValueOrError<UTexture2D*, FString>* const Baked : {&Noise, &Relief, &Billows})
	{
		if (Baked->HasError())
		{
			return MakeError(Baked->GetError());
		}
	}

	const TArray<EMaterialUsage> Sprites = {MATUSAGE_NiagaraSprites};
	const FMaterialSettings Fog = {.Domain = MD_Surface, .Blend = BLEND_Masked, .ShadingModel = MSM_TwoSidedFoliage, .Usages = Sprites};
	const FMaterialSettings Glow = {.Domain = MD_Surface, .Blend = BLEND_Additive, .ShadingModel = MSM_Unlit, .Usages = Sprites};
	const FMaterialSettings Shimmer = {.Domain = MD_Surface, .Blend = BLEND_Translucent, .ShadingModel = MSM_Unlit, .Usages = Sprites};

	const TValueOrError<UMaterial*, FString> Written[] = {
		MaterialAssetWriter::WriteGraphMaterial(Context, EffectDevices::Co2FogMaterial, Fog,
			[&Billows](FMaterialGraph& Graph) {
		return EffectMaterials::BuildCo2Fog(Graph, *Billows.GetValue());
	}),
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
