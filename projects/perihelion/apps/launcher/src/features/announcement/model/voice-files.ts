/**
 * A file of the voice that is downloaded: its name in the folder of the voice, where it comes from, and by what it is
 * known to be the one that is meant.
 */
export interface DownloadedFile {
  readonly address: string;
  readonly name: string;
  /**
   * Its SHA-256, in small hexadecimal digits.
   */
  readonly sha256: string;
}

/**
 * A file of the voice that comes with the package that runs the model.
 */
interface PackagedFile {
  readonly name: string;
  /**
   * What the package calls it.
   */
  readonly source: string;
}

/**
 * The model, at one version of its repository. Of its maker's models only this one may be shipped: the others are not
 * for commercial use.
 */
const MODEL_ADDRESS = 'https://huggingface.co/gradium/phonon-31m-en/resolve/a924866d9e6e2ad91fc3c797d3ef28587f021026';

/**
 * The voices for it, at one version of their repository.
 */
const VOICES_ADDRESS = 'https://huggingface.co/gradium/phonon-voices/resolve/6eb682034a8b7ddf8b0cc14664975b93f1bcb403';

/**
 * The names of the files the voice speaks with, by what each is.
 */
export const VOICE_FILES = {
  config: 'config.json',
  model: 'model.q8.gguf',
  runtime: 'phonon_tts_bg.wasm',
  tokenizer: 'tokenizer.json',
  voice: 'vyrmathrax.safetensors',
};

/**
 * The folder of the licences, in that of the voice.
 */
export const LICENSES_FOLDER = 'licenses';

/**
 * What is downloaded for the voice. A change here changes how it sounds: raise {@link VOICE_VERSION} with it.
 */
export const DOWNLOADED_FILES: readonly DownloadedFile[] = [
  {
    address: `${MODEL_ADDRESS}/model.q8.gguf`,
    name: VOICE_FILES.model,
    sha256: 'a7d9aad2cd6dc66473f24a08bc6d2939030ef4d751ef82349361fbef3272dbae',
  },
  {
    address: `${MODEL_ADDRESS}/tokenizer.json`,
    name: VOICE_FILES.tokenizer,
    sha256: '691a00068fa7b989f2f3e5ae5daa2d1a5bb319f2d5360deafcfb19a8bb6e7936',
  },
  {
    address: `${MODEL_ADDRESS}/config.json`,
    name: VOICE_FILES.config,
    sha256: 'b5d0f88353638370d94035b7d73d7d6577c0554d78f8d7ecfd40490aae39ae85',
  },
  {
    // Vyrmathrax the Ancient, which the owner chose by ear.
    address: `${VOICES_ADDRESS}/voices/xO8xQo3BrB8FuI6J.safetensors`,
    name: VOICE_FILES.voice,
    sha256: '63ab4b15427844a804480a1603774262e8903dee33cb279e2749860dbfaedd10',
  },
  {
    address: `${MODEL_ADDRESS}/LICENSE`,
    name: `${LICENSES_FOLDER}/phonon-model-and-voice.txt`,
    sha256: 'c71d239df91726fc519c6eb72d318ec65820627232b2f796219e87dcf35d0ab4',
  },
];

/**
 * What the package `phonon-tts` gives: the program that runs the model, and the licences of it and of what is in it.
 */
export const PACKAGED_FILES: readonly PackagedFile[] = [
  {
    name: VOICE_FILES.runtime,
    source: 'wasm/phonon_tts_bg.wasm',
  },
  {
    name: `${LICENSES_FOLDER}/phonon-tts-apache.txt`,
    source: 'LICENSE-APACHE',
  },
  {
    name: `${LICENSES_FOLDER}/phonon-tts-mit.txt`,
    source: 'LICENSE-MIT',
  },
  {
    name: `${LICENSES_FOLDER}/phonon-tts-third-parties.md`,
    source: 'THIRD_PARTY_LICENSES.md',
  },
];

/**
 * Which voice the announcements are in. Raise it with whatever changes how the same words sound, such as another file,
 * another version of `phonon-tts` or another treatment of the sound: an announcement of an earlier one is then made
 * anew.
 */
export const VOICE_VERSION = 1;
