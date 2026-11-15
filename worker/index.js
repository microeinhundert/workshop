// worker/studio.html
var studio_default = `<!doctype html>
<html lang="en">
  <meta charset="utf-8" /><meta
    name="viewport"
    content="width=device-width,initial-scale=1"
  /><title>FLUX Person Compose \u2014 BFL connection</title
  ><style>
    body {
      font:
        16px/1.6 system-ui,
        sans-serif;
      background: #f5f5f1;
      color: #243128;
      margin: 0;
    }
    main {
      max-width: 560px;
      margin: 8vh auto;
      padding: 32px;
      background: white;
      border: 1px solid #dee4da;
      border-radius: 16px;
    }
    h1 {
      font:
        30px Georgia,
        serif;
    }
    input {
      box-sizing: border-box;
      width: 100%;
      font: inherit;
      padding: 12px;
      border: 1px solid #b5c3b1;
      border-radius: 8px;
      margin: 8px 0 20px;
    }
    button {
      font: inherit;
      border: 1px solid #b5c3b1;
      background: #35583f;
      color: white;
      border-radius: 8px;
      padding: 10px 16px;
      cursor: pointer;
    }
    button + button {
      background: white;
      color: #35583f;
    }
    small {
      color: #687266;
    }
    label {
      display: block;
    }
    a {
      color: #35583f;
    }
    #status {
      min-height: 28px;
    }
    @media (max-width: 600px) {
      main {
        margin: 20px 12px;
        padding: 22px;
      }
    }
  </style>
  <main>
    <small>FLUX PERSON COMPOSE \xB7 PRIVATE SETUP</small>
    <h1>Connect BFL, then return to chat.</h1>
    <p>
      The composition workflow happens in your ChatGPT conversation. This page is only
      for securely configuring your API key.
    </p>
    <ol>
      <li>
        Sign in to
        <a href="https://dashboard.bfl.ai/" target="_blank" rel="noopener"
          >BFL Dashboard</a
        >.
      </li>
      <li>
        Select your organization or project and create an API key using its API-key
        controls.
      </li>
      <li>Ensure the account has credits, then paste the key below.</li>
    </ol>
    <label for="key">BFL API key</label
    ><input
      id="key"
      type="password"
      autocomplete="off"
      placeholder="Enter privately here"
    /><button id="connect">Verify & connect</button>
    <button id="disconnect">Remove saved key</button>
    <p id="status" role="status" aria-live="polite"></p>
    <small
      >Your key is encrypted on the server and never sent to the conversation.
      Verification checks BFL access without generating an image. After connecting,
      return to chat and say \u201CBFL is connected.\u201D</small
    >
  </main>
  <script>
    const status = document.getElementById('status');
    async function send(path, body) {
      const r = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || 'Connection failed');
      return d;
    }
    document.getElementById('connect').onclick = async () => {
      const field = document.getElementById('key');
      const key = field.value;
      field.value = '';
      const button = document.getElementById('connect');
      button.disabled = true;
      status.textContent = 'Verifying\u2026';
      try {
        await send('/api/connect', { key });
        status.textContent =
          'BFL connected. Return to your ChatGPT conversation to continue.';
      } catch (e) {
        status.textContent = e.message;
      } finally {
        button.disabled = false;
      }
    };
    document.getElementById('disconnect').onclick = async () => {
      try {
        await send('/api/disconnect', {});
        status.textContent = 'Saved key removed.';
      } catch (e) {
        status.textContent = e.message;
      }
    };
  </script>
</html>
`;

// worker/domain/layout.js
function validPrompt(value) {
  if (typeof value !== "string" || value.trim().length < 30 || value.length > 3e4)
    throw Error("Provide a complete composition prompt");
  if (/@[A-Za-z_][\w-]*/.test(value))
    throw Error("Use image 1 for the scene and image 2 for the person");
  return value;
}
function checkBox(box) {
  if (!Array.isArray(box) || box.length !== 4 || box.some((x) => !Number.isInteger(x) || x < 0 || x > 1e3) || box[0] >= box[2] || box[1] >= box[3])
    throw Error(
      "Boxes must be [top,left,bottom,right] integers on a 0\u20131000 grid with positive area"
    );
}
function validateRows(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 64)
    throw Error("Save 1\u201364 measured bounding-box rows before generating");
  const ids = /* @__PURE__ */ new Set();
  for (const r of rows) {
    if (!r || typeof r !== "object" || Object.keys(r).sort().join(",") !== "desc,from,id,src_bbox,tgt_bbox")
      throw Error("Each row needs exactly id, from, src_bbox, tgt_bbox, desc");
    if (typeof r.id !== "string" || !/^[a-z][a-z0-9_]*_[0-9]+$/.test(r.id) || /^ref_image_/.test(r.id) || ids.has(r.id))
      throw Error("Use unique lowercase element IDs ending in _1, _2, etc.");
    ids.add(r.id);
    if (typeof r.desc !== "string" || !r.desc.trim() || r.desc.length > 4e3)
      throw Error("Each box needs a concrete description");
    if (r.from !== null && !["ref_image_0", "ref_image_1"].includes(r.from))
      throw Error("Box references must be ref_image_0 (base) or ref_image_1 (person)");
    if (r.from === null) {
      if (r.src_bbox !== null || r.tgt_bbox === null)
        throw Error("New rows require null source and a target box");
    } else if (r.src_bbox === null) throw Error("Reference rows need a source box");
    if (r.src_bbox !== null) checkBox(r.src_bbox);
    if (r.tgt_bbox !== null) checkBox(r.tgt_bbox);
    if (r.from === "ref_image_0" && JSON.stringify(r.src_bbox) === JSON.stringify(r.tgt_bbox))
      throw Error(
        "Preservation boxes are disabled. Use boxes only for changed regions; omit preservation instructions."
      );
  }
  return JSON.parse(JSON.stringify(rows));
}
var ReplacementLayout = class {
  constructor({ prompt, boxes }) {
    this.caption = validPrompt(prompt);
    this.rows = validateRows(boxes).map((row) => new ReplacementRegion(row));
  }
  toPrompt() {
    const actions = this.rows.map((region) => region.instruction()).join(" ");
    return "Edit <ref_image_0> (image 1) directly. Use <ref_image_1> (image 2) as the identity reference for the edited person.\n\n" + this.caption + "\n\n" + actions + "\n" + JSON.stringify(this.rows);
  }
};
var ReplacementRegion = class {
  #row;
  constructor(row) {
    this.#row = structuredClone(row);
  }
  instruction() {
    const { id, from, tgt_bbox, desc } = this.#row;
    const tag = "<" + id + ">";
    if (tgt_bbox === null)
      return "Remove " + tag + " from <" + from + "> and restore the scene behind it.";
    if (from === null) return "Create " + tag + " in its target box: " + desc + ".";
    return "Place " + tag + " from <" + from + "> in its target box: " + desc + ".";
  }
  toJSON() {
    return structuredClone(this.#row);
  }
};

// worker/domain/composition.js
var copy = (value) => JSON.parse(JSON.stringify(value));
var ReferenceImages = class {
  constructor({ scene, person }) {
    this.scene = scene;
    this.person = person;
  }
  requirePair() {
    if (!this.scene || !this.person) throw Error("Add scene and person images first");
    return this;
  }
  entries() {
    return ["scene", "person"].filter((role) => this[role]).map((role) => [role, structuredClone(this[role])]);
  }
};
var Composition = class _Composition {
  #record;
  constructor(record) {
    this.#record = copy(record);
  }
  static create(id, now) {
    return new _Composition({
      id,
      choices: { mode: "replace", clothing: "reference", pose: "scene" },
      prompt: "",
      updated: now
    });
  }
  get id() {
    return this.#record.id;
  }
  get parent() {
    return structuredClone(this.#record.parent || null);
  }
  get references() {
    return new ReferenceImages(this.#record);
  }
  attach(role, image) {
    this.#record[role] = image;
    this.#record.prompt = "";
    this.#record.boxes = [];
    this.#record.outfits = [];
  }
  revise(changes) {
    if (changes.boxes !== void 0) this.#record.boxes = validateRows(changes.boxes);
    if (changes.prompt !== void 0) this.#record.prompt = validPrompt(changes.prompt);
    if (changes.choices) {
      if (JSON.stringify(changes.choices).length > 1e4)
        throw Error("Choices too long");
      this.#record.choices = copy(changes.choices);
    }
    if (changes.outfits) {
      if (!Array.isArray(changes.outfits) || changes.outfits.length > 6)
        throw Error("Invalid outfits");
      this.#record.outfits = changes.outfits.map((outfit) => ({
        title: String(outfit.title).slice(0, 100),
        description: String(outfit.description).slice(0, 1e3)
      }));
    }
  }
  generationInput() {
    this.references.requirePair();
    return {
      prompt: new ReplacementLayout(this.#record).toPrompt(),
      snapshot: copy({
        scene: this.#record.scene,
        person: this.#record.person,
        prompt: this.#record.prompt,
        boxes: this.#record.boxes,
        parent: this.#record.parent || null
      })
    };
  }
  branch({ id, scene, generation, instruction, now }) {
    if (typeof instruction !== "string" || !instruction.trim() || instruction.length > 2e4)
      throw Error("Provide the follow-up edit instruction");
    const person = generation.personReference(this.#record.person);
    return new _Composition({
      id,
      scene,
      person: copy(person),
      parent: generation.ref.toJSON(),
      choices: { mode: "followup", instruction },
      prompt: "Edit image 1: " + instruction.trim() + ". Render the edited person with the identity supplied by image 2.",
      boxes: [],
      updated: now
    });
  }
  markSubmitted(requestId) {
    this.#record.lastJob = requestId;
  }
  touch(now) {
    this.#record.updated = now;
  }
  toJSON() {
    return copy(this.#record);
  }
  summary() {
    return {
      id: this.id,
      updated: this.#record.updated,
      hasScene: !!this.#record.scene,
      hasPerson: !!this.#record.person
    };
  }
};

// worker/domain/identity.js
function identifier(value) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(value)) {
    throw Error("Invalid identifier");
  }
  return value;
}
var GenerationRef = class {
  constructor(draftId, requestId) {
    this.draftId = identifier(draftId);
    this.requestId = identifier(requestId);
    Object.freeze(this);
  }
  toJSON() {
    return { draft_id: this.draftId, request_id: this.requestId };
  }
};

// worker/domain/generation.js
var Generation = class _Generation {
  #record;
  constructor(record) {
    this.#record = structuredClone(record);
  }
  static start(ref, input, now) {
    return new _Generation({
      id: ref.requestId,
      draft_id: ref.draftId,
      status: "Submitting",
      created: now,
      input,
      resolution: "2k",
      aspect_ratio: "auto"
    });
  }
  get ref() {
    return new GenerationRef(this.#record.draft_id, this.#record.id);
  }
  get ready() {
    return this.#record.status === "Ready";
  }
  get pollingUrl() {
    return this.#record.polling_url;
  }
  get sourceUrl() {
    return this.#record.result_source_url;
  }
  get references() {
    return new ReferenceImages(this.#record.input);
  }
  requireReady(message = "The result is not ready; poll the existing job first") {
    if (!this.ready) throw Error(message);
  }
  personReference(fallback) {
    const person = this.#record.input?.person || fallback;
    if (!person) throw Error("Person reference is missing");
    return person;
  }
  submitted(result) {
    Object.assign(this.#record, result);
  }
  uncertain() {
    Object.assign(this.#record, {
      status: "Unknown",
      message: "Submission outcome is uncertain. Do not submit again; check your BFL dashboard."
    });
  }
  observe(result) {
    this.#record.status = result.status;
    this.#record.progress = result.progress ?? null;
  }
  downloaded(sourceUrl) {
    this.#record.result_source_url = sourceUrl;
  }
  toJSON() {
    return structuredClone(this.#record);
  }
  summary() {
    const j = this.#record;
    return {
      request_id: j.id,
      status: j.status,
      created: j.created,
      parent: j.input?.parent || null,
      prompt: j.input?.prompt || null,
      boxes: j.input?.boxes || null
    };
  }
};

// worker/domain/image.js
function imageDimensions(data, mime) {
  if (mime === "image/png" && data.length > 24 && data[0] === 137 && data[1] === 80) {
    const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
    return [v.getUint32(16), v.getUint32(20)];
  }
  if (mime === "image/jpeg" && data[0] === 255 && data[1] === 216) {
    let i = 2;
    while (i + 9 < data.length) {
      if (data[i++] !== 255) continue;
      const marker = data[i++];
      if (marker === 217 || marker === 218) break;
      if (marker === 216 || marker === 0) continue;
      const len = data[i] * 256 + data[i + 1];
      if ([192, 193, 194].includes(marker))
        return [data[i + 5] * 256 + data[i + 6], data[i + 3] * 256 + data[i + 4]];
      if (len < 2) break;
      i += len;
    }
  }
  throw Error("Use a valid JPEG or PNG image");
}
var ImageUpload = class {
  constructor({ role, mime, data }) {
    if (!["scene", "person"].includes(role) || !["image/jpeg", "image/png"].includes(mime))
      throw Error("Invalid image role or format");
    const [width, height] = imageDimensions(data, mime);
    if (width < 256 || height < 256 || width * height > 16e6)
      throw Error("Images must be at least 256\xD7256 and at most 16 megapixels");
    Object.assign(this, { role, mime, data, width, height });
  }
  reference(id) {
    return { id, mime: this.mime, width: this.width, height: this.height };
  }
};

// worker/application/composition-service.js
var CompositionService = class {
  /** @param {import('./ports.js').Ports} ports */
  constructor(ports) {
    this.ports = ports;
  }
  async loadReferences(references) {
    const images = {};
    for (const [role, reference] of references.entries()) {
      const asset2 = await this.ports.images.get(reference.id);
      if (asset2) images[role] = { ...reference, asset: asset2 };
    }
    return images;
  }
  async composition(id) {
    const composition = await this.ports.compositions.get(id);
    if (!composition) throw Error("Composition not found");
    return composition;
  }
  async generation(ref) {
    await this.composition(ref.draftId);
    const generation = await this.ports.generations.get(ref);
    if (!generation) throw Error("Job not found");
    return generation;
  }
  async save(composition) {
    composition.touch(this.ports.now());
    await this.ports.compositions.save(composition);
    return composition.toJSON();
  }
  async status(draftId) {
    return {
      connected: await this.ports.credentials.configured(),
      drafts: (await this.ports.compositions.list()).map(
        (composition) => composition.summary()
      ),
      draft_id: draftId || null
    };
  }
  async create() {
    return this.save(Composition.create(this.ports.ids(), this.ports.now()));
  }
  async read(id) {
    const composition = await this.composition(id);
    return {
      ...composition.toJSON(),
      images: await this.loadReferences(composition.references)
    };
  }
  async attachImage(id, { role, file }) {
    const composition = await this.composition(id);
    if (!["scene", "person"].includes(role)) throw Error("Invalid image role");
    const image = new ImageUpload({
      role,
      ...await this.ports.chatImages.download(file)
    });
    const imageId = this.ports.ids();
    await this.ports.images.put(imageId, image);
    composition.attach(role, image.reference(imageId));
    return this.save(composition);
  }
  async update(id, changes) {
    const composition = await this.composition(id);
    composition.revise(changes);
    return this.save(composition);
  }
  async history(id, cursor) {
    const composition = await this.composition(id);
    const page = await this.ports.generations.list(id, cursor);
    return {
      draft_id: id,
      parent: composition.parent,
      generations: page.items.map((generation) => generation.summary()),
      next_cursor: page.cursor
    };
  }
  async edit(ref, instruction) {
    const composition = await this.composition(ref.draftId);
    const generation = await this.ports.generations.get(ref);
    if (!generation) throw Error("Select a completed generation from this draft");
    generation.requireReady("Select a completed generation from this draft");
    const result = await this.ports.results.get(ref);
    if (!result)
      throw Error("The generated image is not available; resume its download first");
    const image = { mime: result.mime, data: await result.readBytes() };
    const imageId = this.ports.ids();
    await this.ports.images.put(imageId, image);
    let dimensions = {};
    try {
      const [width, height] = imageDimensions(image.data, image.mime);
      dimensions = { width, height };
    } catch {
    }
    const child = composition.branch({
      id: this.ports.ids(),
      scene: { id: imageId, mime: image.mime, ...dimensions },
      generation,
      instruction,
      now: this.ports.now()
    });
    return this.save(child);
  }
  async generate(ref) {
    const composition = await this.composition(ref.draftId);
    const existing = await this.ports.generations.get(ref);
    if (existing) return existing.toJSON();
    const input = composition.generationInput();
    const key = await this.ports.credentials.get();
    if (!key) throw Error("Connect BFL on the private setup page first");
    const generation = Generation.start(ref, input.snapshot, this.ports.now());
    if (!await this.ports.generations.claim(generation))
      return (await this.ports.generations.get(ref) || generation).toJSON();
    try {
      const images = await this.loadReferences(generation.references);
      generation.submitted(
        await this.ports.generator.submit({ prompt: input.prompt, images }, key)
      );
    } catch {
      generation.uncertain();
    }
    await this.ports.generations.save(generation);
    composition.markSubmitted(ref.requestId);
    await this.save(composition);
    return generation.toJSON();
  }
  descriptor(generation, asset2) {
    return {
      id: generation.ref.requestId,
      draft_id: generation.ref.draftId,
      status: "Ready",
      result: {
        available: true,
        mime: asset2.mime,
        size_bytes: asset2.size,
        fetch_url: generation.sourceUrl || null
      }
    };
  }
  async poll(ref) {
    const generation = await this.generation(ref);
    if (generation.ready) {
      const asset2 = await this.ports.results.head(ref);
      if (asset2) return this.descriptor(generation, asset2);
    }
    if (!generation.pollingUrl) return generation.toJSON();
    const key = await this.ports.credentials.get();
    if (!key) throw Error("Reconnect BFL to resume");
    const result = await this.ports.generator.poll(generation.pollingUrl, key);
    generation.observe(result);
    if (generation.ready) {
      const image = await this.ports.generator.download(result.result?.sample);
      await this.ports.results.put(ref, image);
      generation.downloaded(result.result.sample);
    }
    await this.ports.generations.save(generation);
    return generation.ready ? this.descriptor(generation, await this.ports.results.head(ref)) : generation.toJSON();
  }
  async result(ref) {
    const generation = await this.generation(ref);
    generation.requireReady();
    const asset2 = await this.ports.results.head(ref);
    if (!asset2) throw Error("Result not stored yet; poll the existing job");
    if (!generation.sourceUrl && generation.pollingUrl) {
      try {
        const key = await this.ports.credentials.get();
        const source = key ? await this.ports.generator.recoverUrl(generation.pollingUrl, key) : null;
        if (source) {
          generation.downloaded(source);
          await this.ports.generations.save(generation);
        }
      } catch {
      }
    }
    return this.descriptor(generation, asset2);
  }
  async resultChunk(ref, offset) {
    const generation = await this.generation(ref);
    generation.requireReady();
    if (!Number.isSafeInteger(offset) || offset < 0)
      throw Error("Invalid download offset");
    const asset2 = await this.ports.results.head(ref);
    if (!asset2) throw Error("Result not stored yet; poll the existing job");
    if (offset >= asset2.size)
      return {
        offset,
        next_offset: offset,
        total_bytes: asset2.size,
        eof: true,
        bytes: new Uint8Array()
      };
    const part = await this.ports.results.get(ref, { offset, length: 49152 });
    const bytes = await part.readBytes();
    return {
      mime: part.mime,
      offset,
      next_offset: offset + bytes.length,
      total_bytes: asset2.size,
      eof: offset + bytes.length >= asset2.size,
      bytes
    };
  }
  async download(ref) {
    const generation = await this.generation(ref);
    if (!generation.ready) return null;
    return this.ports.results.get(ref);
  }
  async connect(key) {
    if (typeof key !== "string" || key.trim().length < 8 || key.length > 4096)
      throw Error("Enter a valid BFL key");
    await this.ports.generator.verify(key.trim());
    await this.ports.credentials.save(key.trim());
    return { connected: true };
  }
  async disconnect() {
    await this.ports.credentials.remove();
    return { connected: false };
  }
};

// worker/adapters/inbound/tool-contracts.js
var bboxSchema = {
  type: "array",
  items: { type: "integer", minimum: 0, maximum: 1e3 },
  minItems: 4,
  maxItems: 4
};
var nullableBox = { anyOf: [bboxSchema, { type: "null" }] };
var rowsSchema = {
  type: "array",
  minItems: 1,
  maxItems: 64,
  items: {
    type: "object",
    additionalProperties: false,
    properties: {
      id: { type: "string" },
      from: {
        anyOf: [
          { type: "string", enum: ["ref_image_0", "ref_image_1"] },
          { type: "null" }
        ]
      },
      src_bbox: nullableBox,
      tgt_bbox: nullableBox,
      desc: { type: "string" }
    },
    required: ["id", "from", "src_bbox", "tgt_bbox", "desc"]
  }
};
var specs = [
  [
    "compose_open",
    "Read connection and composition status for the conversational workflow",
    { draft_id: { type: "string" } }
  ],
  ["compose_status", "Read BFL connection status and saved compositions", {}],
  ["compose_create", "Create an empty composition draft", {}],
  [
    "compose_read",
    "Read a composition including scene and person images",
    { draft_id: { type: "string" } }
  ],
  [
    "compose_attach_image",
    "Attach a user-uploaded chat photo to an existing draft as scene or person using the native file input. Downloads and stores JPEG/PNG bytes, returns saved image ID and dimensions. Never generates or charges.",
    {
      draft_id: { type: "string" },
      role: { type: "string", enum: ["scene", "person"] },
      file: {
        type: "object",
        properties: {
          download_url: { type: "string" },
          file_id: { type: "string" },
          mime_type: { type: "string" },
          file_name: { type: "string" }
        },
        required: ["download_url", "file_id"],
        additionalProperties: false
      }
    }
  ],
  [
    "compose_update",
    "Save creative choices and a complete five-paragraph prompt; does not generate",
    {
      draft_id: { type: "string" },
      prompt: { type: "string" },
      boxes: rowsSchema,
      choices: { type: "object" },
      outfits: {
        type: "array",
        items: {
          type: "object",
          properties: { title: { type: "string" }, description: { type: "string" } },
          required: ["title", "description"]
        }
      }
    }
  ],
  [
    "compose_generate",
    "Submit one paid FLUX 3 Image generation for this draft. Never retry with a different request_id after an uncertain response.",
    { draft_id: { type: "string" }, request_id: { type: "string" } }
  ],
  [
    "compose_history",
    "List saved generations of a draft with request IDs and lineage; use these IDs to select any image for follow-up editing",
    { draft_id: { type: "string" }, cursor: { type: "string" } }
  ],
  [
    "compose_edit",
    "Start a follow-up draft using any completed generation as the base image and preserving the original person reference. Does not generate or charge.",
    {
      draft_id: { type: "string" },
      source_request_id: { type: "string" },
      instruction: { type: "string" }
    }
  ],
  [
    "compose_result",
    "Get a completed image download link without returning image bytes; no new generation",
    { draft_id: { type: "string" }, request_id: { type: "string" } }
  ],
  [
    "compose_result_chunk",
    "Recover a stored image in bounded 48 KiB chunks when direct download is unavailable. Reassemble locally; do not print the data.",
    {
      draft_id: { type: "string" },
      request_id: { type: "string" },
      offset: { type: "integer", minimum: 0 }
    }
  ],
  [
    "compose_poll",
    "Check an existing BFL job and cache its result; returns small status metadata, never inline image bytes or a new generation",
    { draft_id: { type: "string" }, request_id: { type: "string" } }
  ]
];
function toolList() {
  return specs.map(([name, description, properties]) => ({
    name,
    description,
    inputSchema: {
      type: "object",
      properties,
      additionalProperties: false,
      required: Object.keys(properties).filter(
        (x) => !(name === "compose_open") && !(name === "compose_history" && x === "cursor") && !(name === "compose_update" && ["prompt", "choices", "outfits", "boxes"].includes(x))
      )
    },
    annotations: {
      readOnlyHint: [
        "compose_open",
        "compose_status",
        "compose_read",
        "compose_history",
        "compose_result",
        "compose_result_chunk"
      ].includes(name),
      destructiveHint: false,
      openWorldHint: name === "compose_generate"
    },
    ...name === "compose_attach_image" ? { _meta: { "openai/fileParams": ["file"] } } : {}
  }));
}

// worker/shared/encoding.js
function encodeBase64(data) {
  let value = "";
  for (let offset = 0; offset < data.length; offset += 8192) {
    value += String.fromCharCode(...data.subarray(offset, offset + 8192));
  }
  return btoa(value);
}
function decodeBase64(value) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

// worker/adapters/inbound/tool-router.js
async function invokeTool(service, name, args = {}) {
  const generationRef = () => new GenerationRef(args.draft_id, args.request_id);
  const routes = {
    compose_open: () => service.status(args.draft_id),
    compose_status: () => service.status(),
    compose_create: () => service.create(),
    compose_read: () => service.read(args.draft_id),
    compose_attach_image: () => service.attachImage(args.draft_id, {
      role: args.role,
      file: args.file
    }),
    compose_update: () => service.update(args.draft_id, args),
    compose_history: () => service.history(args.draft_id, args.cursor),
    compose_edit: () => service.edit(
      new GenerationRef(args.draft_id, args.source_request_id),
      args.instruction
    ),
    compose_generate: () => service.generate(generationRef()),
    compose_poll: () => service.poll(generationRef()),
    compose_result: () => service.result(generationRef()),
    compose_result_chunk: () => service.resultChunk(generationRef(), args.offset)
  };
  if (!routes[name]) throw Error("Unknown tool");
  return routes[name]();
}
async function present(data, origin) {
  const output = { ...data };
  if ("connected" in output && output.drafts) output.setup_url = origin + "/connect";
  if (output.result)
    output.result = {
      ...output.result,
      download_url: origin + "/download/" + output.draft_id + "/" + output.id
    };
  if (output.images) {
    output.images = Object.fromEntries(
      await Promise.all(
        Object.entries(output.images).map(async ([role, { asset: asset2, ...reference }]) => [
          role,
          { ...reference, data: encodeBase64(await asset2.readBytes()) }
        ])
      )
    );
  }
  if (output.bytes) {
    output.data = encodeBase64(output.bytes);
    delete output.bytes;
  }
  return output;
}

// worker/adapters/inbound/mcp.js
function toolResponse(name, data) {
  const chunk = name === "compose_result_chunk";
  const summary = {
    ...data,
    images: data.images ? Object.fromEntries(
      Object.entries(data.images).map(([role, image]) => [
        role,
        { ...image, data: void 0 }
      ])
    ) : void 0,
    polling_url: void 0,
    ...chunk ? { data: void 0 } : {}
  };
  const content = [{ type: "text", text: JSON.stringify(summary) }];
  if (name === "compose_read") {
    for (const image of Object.values(data.images || {}))
      content.push({ type: "image", data: image.data, mimeType: image.mime });
  }
  if (name === "compose_result" && data.result)
    content.push({
      type: "resource_link",
      uri: data.result.fetch_url || data.result.download_url,
      name: "flux-composition",
      mimeType: data.result.mime,
      size: data.result.size_bytes,
      description: "Completed FLUX image. Download and display it separately from status polling."
    });
  const result = {
    content,
    structuredContent: chunk ? { ...data, polling_url: void 0 } : summary
  };
  console.info(
    JSON.stringify({
      event: "compose_tool_completed",
      tool: name,
      status: data.status || "ok",
      response_bytes: JSON.stringify(result).length,
      result_bytes: data.result?.size_bytes || null
    })
  );
  return result;
}
async function handleMcp(message, { service, origin }) {
  const { method, params = {} } = message;
  if (method === "server/discover")
    return {
      resultType: "complete",
      supportedVersions: ["2026-07-28"],
      capabilities: { tools: {} }
    };
  if (method === "initialize")
    return {
      protocolVersion: params.protocolVersion || "2025-11-25",
      serverInfo: { name: "flux-person-compose-studio", version: "1.0.0" },
      capabilities: { tools: {} }
    };
  if (method === "tools/list") return { tools: toolList() };
  if (method === "resources/list") return { resources: [] };
  if (method === "resources/read")
    throw Error("This plugin uses conversational chat; custom UI is disabled");
  if (method !== "tools/call") return void 0;
  if (params.name === "compose_attach_image") {
    const file = params.arguments?.file;
    console.info(
      JSON.stringify({
        event: "compose_attachment_started",
        has_file_input: !!file && typeof file === "object",
        has_file_id: typeof file?.file_id === "string" && !!file.file_id,
        has_download_url: typeof file?.download_url === "string" && !!file.download_url
      })
    );
  }
  try {
    const data = await invokeTool(service(), params.name, params.arguments || {});
    return toolResponse(params.name, await present(data, origin));
  } catch (error) {
    if (params.name === "compose_attach_image") {
      const code = /^ATTACHMENT_[A-Z_]+$/.test(error.code || "") ? error.code : "ATTACHMENT_DRAFT_OR_IMAGE_INVALID";
      console.warn(
        JSON.stringify({
          event: "compose_attachment_failed",
          code,
          stage: error.stage || "draft_or_image_validation",
          http_status: error.httpStatus || null
        })
      );
      return {
        isError: true,
        content: [{ type: "text", text: error.message }],
        structuredContent: {
          error: { code, message: error.message, retryable: error.retryable === true }
        }
      };
    }
    return { isError: true, content: [{ type: "text", text: error.message }] };
  }
}

// worker/adapters/inbound/http.js
var json = (value, status = 200) => new Response(JSON.stringify(value), {
  status,
  headers: { "content-type": "application/json", "cache-control": "no-store" }
});
function authenticatedUser(request) {
  const userId = request.headers.get("oai-authenticated-user-id");
  if (!userId) throw Error("Sign in to your private Studio to continue");
  return identifier(userId);
}
async function mcpRoute(request, context) {
  if (request.method !== "POST")
    return new Response(request.method === "GET" ? "Method not allowed" : null, {
      status: 405
    });
  const message = await request.json();
  if (message.method.startsWith("notifications/"))
    return new Response(null, { status: 202 });
  const result = await handleMcp(message, context);
  if (result === void 0)
    return json({
      jsonrpc: "2.0",
      id: message.id,
      error: { code: -32601, message: "Method not found" }
    });
  return json({ jsonrpc: "2.0", id: message.id, result });
}
async function downloadRoute(request, url, service) {
  if (request.method !== "GET") return new Response(null, { status: 405 });
  const parts = url.pathname.split("/");
  if (parts.length !== 4) return new Response("Not found", { status: 404 });
  const asset2 = await service().download(new GenerationRef(parts[2], parts[3]));
  if (!asset2) return new Response("Result not stored", { status: 404 });
  const extension = asset2.mime === "image/png" ? "png" : asset2.mime === "image/webp" ? "webp" : "jpg";
  return new Response(asset2.body, {
    headers: {
      "content-type": asset2.mime,
      "content-disposition": `attachment; filename="flux-composition.${extension}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff"
    }
  });
}
async function apiRoute(request, url, service) {
  const application = service();
  if (request.method !== "POST" || request.headers.get("origin") !== url.origin)
    return json({ error: "Forbidden" }, 403);
  const body = await request.json();
  if (url.pathname === "/api/connect") return json(await application.connect(body.key));
  if (url.pathname === "/api/disconnect") return json(await application.disconnect());
  if (url.pathname === "/api/tool")
    return json(
      await present(
        await invokeTool(application, body.name, body.arguments || {}),
        url.origin
      )
    );
  return json({ error: "Not found" }, 404);
}
function createHttpHandler({ serviceFor, html }) {
  return async function handle(request) {
    const url = new URL(request.url);
    let scopedService;
    const service = () => scopedService ??= serviceFor(authenticatedUser(request));
    try {
      if (url.pathname === "/mcp")
        return await mcpRoute(request, { service, origin: url.origin });
      if (url.pathname.startsWith("/download/"))
        return await downloadRoute(request, url, service);
      if (url.pathname.startsWith("/api/"))
        return await apiRoute(request, url, service);
      if (url.pathname === "/" || url.pathname === "/connect")
        return new Response(html.replaceAll("__ORIGIN__", url.origin), {
          headers: {
            "content-type": "text/html;charset=utf-8",
            "cache-control": "no-store",
            "x-content-type-options": "nosniff",
            "referrer-policy": "no-referrer"
          }
        });
      return new Response("Not found", { status: 404 });
    } catch (error) {
      return json({ error: error.message || "Request failed" }, 400);
    }
  };
}

// worker/adapters/outbound/r2-storage.js
var UserStorage = class {
  constructor(bucket, userId) {
    this.bucket = bucket;
    this.root = `users/${identifier(userId)}/`;
  }
  key(path) {
    return this.root + path;
  }
  async blob(path, options) {
    return this.bucket.get(this.key(path), options);
  }
  async metadata(path) {
    return this.bucket.head(this.key(path));
  }
  async putBlob(path, image) {
    await this.bucket.put(this.key(path), image.data, {
      httpMetadata: { contentType: image.mime }
    });
  }
  async remove(path) {
    await this.bucket.delete(this.key(path));
  }
  async read(path) {
    const object = await this.bucket.get(this.key(path));
    return object ? object.json() : null;
  }
  async write(path, value, options) {
    return this.bucket.put(this.key(path), JSON.stringify(value), {
      httpMetadata: { contentType: "application/json" },
      ...options
    });
  }
  async list(path, options) {
    const page = await this.bucket.list({ prefix: this.key(path), ...options });
    return {
      items: (await Promise.all(
        page.objects.map(
          async (object) => (await this.bucket.get(object.key)).json()
        )
      )).filter(Boolean),
      cursor: page.truncated ? page.cursor : null
    };
  }
};
function asset(object) {
  return object ? {
    mime: object.httpMetadata.contentType,
    size: object.size,
    body: object.body,
    readBytes: async () => new Uint8Array(await object.arrayBuffer())
  } : null;
}
var R2Compositions = class {
  constructor(storage) {
    this.storage = storage;
  }
  async get(id) {
    const record = await this.storage.read(`drafts/${identifier(id)}`);
    return record ? new Composition(record) : null;
  }
  async save(composition) {
    await this.storage.write(`drafts/${composition.id}`, composition.toJSON());
  }
  async list() {
    return (await this.storage.list("drafts/", { limit: 30 })).items.map(
      (record) => new Composition(record)
    );
  }
};
var R2Generations = class {
  constructor(storage) {
    this.storage = storage;
  }
  path(ref) {
    return `jobs/${ref.draftId}/${ref.requestId}`;
  }
  async get(ref) {
    const record = await this.storage.read(this.path(ref));
    return record ? new Generation(record) : null;
  }
  async save(generation) {
    await this.storage.write(this.path(generation.ref), generation.toJSON());
  }
  async claim(generation) {
    return !!await this.storage.write(this.path(generation.ref), generation.toJSON(), {
      onlyIf: { etagDoesNotMatch: "*" }
    });
  }
  async list(draftId, cursor) {
    const page = await this.storage.list(`jobs/${identifier(draftId)}/`, {
      limit: 50,
      ...cursor ? { cursor } : {}
    });
    return {
      items: page.items.map((record) => new Generation(record)),
      cursor: page.cursor
    };
  }
};
var R2Images = class {
  constructor(storage) {
    this.storage = storage;
  }
  async get(id) {
    return asset(await this.storage.blob(`images/${identifier(id)}`));
  }
  async put(id, image) {
    await this.storage.putBlob(`images/${identifier(id)}`, image);
  }
};
var R2Results = class {
  constructor(storage) {
    this.storage = storage;
  }
  path(ref) {
    return `results/${ref.draftId}/${ref.requestId}`;
  }
  async lookup(method, ref, options) {
    return await this.storage[method](this.path(ref), options) || await this.storage[method](`results/${ref.requestId}`, options);
  }
  async get(ref, range) {
    return asset(await this.lookup("blob", ref, range ? { range } : void 0));
  }
  async head(ref) {
    const object = await this.lookup("metadata", ref);
    return object ? { mime: object.httpMetadata.contentType, size: object.size } : null;
  }
  async put(ref, image) {
    await this.storage.putBlob(this.path(ref), image);
  }
};
function storageAdapters(bucket, userId) {
  const storage = new UserStorage(bucket, userId);
  return {
    storage,
    compositions: new R2Compositions(storage),
    generations: new R2Generations(storage),
    images: new R2Images(storage),
    results: new R2Results(storage)
  };
}

// worker/adapters/outbound/credential-vault.js
var EncryptedCredentialVault = class {
  constructor(storage, { userId, encryptionKey }) {
    this.storage = storage;
    this.userId = userId;
    this.encryptionKey = encryptionKey;
  }
  async key() {
    if (!this.encryptionKey) throw Error("Credential storage needs configuration");
    return crypto.subtle.importKey(
      "raw",
      Uint8Array.from(this.encryptionKey.match(/../g), (value) => parseInt(value, 16)),
      "AES-GCM",
      false,
      ["encrypt", "decrypt"]
    );
  }
  additionalData() {
    return new TextEncoder().encode(this.userId);
  }
  async configured() {
    return !!await this.storage.read("credential");
  }
  async get() {
    const credential = await this.storage.read("credential");
    if (!credential) return null;
    const raw = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: decodeBase64(credential.iv),
        additionalData: this.additionalData()
      },
      await this.key(),
      decodeBase64(credential.data)
    );
    return new TextDecoder().decode(raw);
  }
  async save(value) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: this.additionalData() },
      await this.key(),
      new TextEncoder().encode(value)
    );
    await this.storage.write("credential", {
      iv: encodeBase64(iv),
      data: encodeBase64(new Uint8Array(encrypted))
    });
  }
  async remove() {
    await this.storage.remove("credential");
  }
};

// worker/adapters/outbound/bfl-generator.js
function pollingUrl(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || !(url.hostname === "api.bfl.ai" || url.hostname.endsWith(".bfl.ai")) || url.username || url.password)
    throw Error("Invalid BFL polling host");
  return url.href;
}
var BflImageGenerator = class {
  constructor(fetcher = (...args) => fetch(...args)) {
    this.fetcher = fetcher;
  }
  async request(url, options = {}) {
    const response = await this.fetcher(url, { ...options, redirect: "manual" });
    if (response.status >= 300 && response.status < 400)
      throw Error(
        "BFL returned an unexpected redirect. The request was stopped without forwarding credentials."
      );
    return response;
  }
  async verify(key) {
    const response = await this.request("https://api.bfl.ai/v1/credits", {
      headers: { "x-key": key }
    });
    if (!response.ok)
      throw Error(`BFL did not accept the key (HTTP ${response.status}).`);
  }
  async submit({ prompt, images }, key) {
    const response = await this.request("https://api.bfl.ai/v1/flux-3-image", {
      method: "POST",
      headers: { "x-key": key, "content-type": "application/json" },
      body: JSON.stringify({
        prompt,
        images: [
          encodeBase64(await images.scene.asset.readBytes()),
          encodeBase64(await images.person.asset.readBytes())
        ],
        resolution: "2k",
        aspect_ratio: "auto",
        grounding: false
      })
    });
    if (!response.ok)
      return {
        status: "Rejected",
        message: `BFL returned HTTP ${response.status}. Check the connection, credits or request.`
      };
    const result = await response.json();
    return {
      bfl_id: result.id,
      polling_url: pollingUrl(result.polling_url),
      status: "Pending",
      cost: result.cost ?? null
    };
  }
  async poll(url, key, timeout = 15e3) {
    const response = await this.request(pollingUrl(url), {
      headers: { "x-key": key },
      signal: AbortSignal.timeout(timeout)
    });
    if (!response.ok) throw Error("Polling failed; resume the same job later");
    return response.json();
  }
  async recoverUrl(url, key) {
    const result = await this.poll(url, key, 1e4);
    if (result.status !== "Ready" || !result.result?.sample) return null;
    const sample = new URL(result.result.sample);
    return sample.protocol === "https:" && !sample.username && !sample.password ? sample.href : null;
  }
  async download(value) {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password)
      throw Error("Invalid BFL result URL");
    if (![".bfl.ai", ".bfl.ml", ".blob.core.windows.net", ".amazonaws.com"].some(
      (suffix) => url.hostname.endsWith(suffix)
    ))
      throw Error("Unrecognized BFL download host; result remains at BFL");
    const response = await this.request(url.href, {
      signal: AbortSignal.timeout(2e4)
    });
    const mime = response.headers.get("content-type")?.split(";")[0];
    if (!response.ok || !["image/jpeg", "image/png", "image/webp"].includes(mime))
      throw Error("Result download failed; resume this job");
    const data = new Uint8Array(await response.arrayBuffer());
    if (data.length > 24 * 1024 * 1024) throw Error("Result too large");
    return { mime, data };
  }
};

// worker/adapters/outbound/chat-image-source.js
var MAX_BYTES = 9 * 1024 * 1024;
var AttachmentError = class extends Error {
  constructor(code, message, { retryable = false, httpStatus, stage = "download" } = {}) {
    super(message);
    Object.assign(this, { code, retryable, httpStatus, stage });
  }
};
var downloadFailed = () => new AttachmentError(
  "ATTACHMENT_DOWNLOAD_FAILED",
  "Could not download the attached photo from ChatGPT. Retry file access for the same attachment; keep the existing draft.",
  { retryable: true }
);
function downloadUrl(file) {
  if (!file || typeof file.file_id !== "string" || !file.file_id.trim() || typeof file.download_url !== "string" || file.download_url.length > 16384)
    throw new AttachmentError(
      "ATTACHMENT_FILE_INPUT_REQUIRED",
      "ChatGPT did not supply a usable native file input. Refresh the plugin tools and select the existing attachment; a path or file ID alone cannot attach it.",
      { stage: "file_binding" }
    );
  let url;
  try {
    url = new URL(file.download_url);
  } catch {
    throw new AttachmentError(
      "ATTACHMENT_URL_INVALID",
      "Invalid chat image download URL",
      { stage: "file_binding" }
    );
  }
  const trustedHost = url.hostname === "oaiusercontent.com" || url.hostname.endsWith(".oaiusercontent.com") || url.hostname === "files.openai.com";
  if (url.protocol !== "https:" || !trustedHost || url.username || url.password || url.port || url.hash)
    throw new AttachmentError(
      "ATTACHMENT_URL_UNSUPPORTED",
      "The download URL for this ChatGPT file is not supported by Studio. Report this error instead of asking for the same upload again.",
      { stage: "file_binding" }
    );
  return url.href;
}
var ChatImageSource = class {
  constructor(fetcher = (...args) => fetch(...args)) {
    this.fetcher = fetcher;
  }
  async download(file) {
    const url = downloadUrl(file);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2e4);
    let reader;
    try {
      const response = await this.fetcher(url, {
        redirect: "manual",
        signal: controller.signal
      });
      if (!response.ok) {
        await response.body?.cancel();
        const redirect = response.status >= 300 && response.status < 400;
        throw new AttachmentError(
          "ATTACHMENT_HTTP_ERROR",
          redirect ? `ChatGPT file access returned a redirect (HTTP ${response.status}). Studio did not follow it; report this error instead of requesting another upload.` : `ChatGPT file access returned HTTP ${response.status}. ${response.status === 429 ? "Wait before retrying file access." : "Refresh file access for the same attachment before requesting another upload."}`,
          { httpStatus: response.status, retryable: !redirect }
        );
      }
      const length = Number(response.headers.get("content-length"));
      if (length > MAX_BYTES) {
        await response.body?.cancel();
        throw new AttachmentError(
          "ATTACHMENT_TOO_LARGE",
          "Image exceeds the 9 MiB upload limit. Resize the photo and attach it again."
        );
      }
      if (!response.body) throw downloadFailed();
      reader = response.body.getReader();
      const chunks = [];
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BYTES)
          throw new AttachmentError(
            "ATTACHMENT_TOO_LARGE",
            "Image exceeds the 9 MiB upload limit. Resize the photo and attach it again."
          );
        chunks.push(value);
      }
      const data = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        data.set(chunk, offset);
        offset += chunk.byteLength;
      }
      const png = [137, 80, 78, 71, 13, 10, 26, 10];
      const mime = png.every((byte, i) => data[i] === byte) ? "image/png" : data[0] === 255 && data[1] === 216 && data[2] === 255 ? "image/jpeg" : null;
      if (!mime)
        throw new AttachmentError(
          "ATTACHMENT_FORMAT_UNSUPPORTED",
          "The attachment must be a JPEG or PNG photo. Convert the image and attach it again.",
          { stage: "image_validation" }
        );
      return { mime, data };
    } catch (error) {
      if (controller.signal.aborted || error instanceof TypeError)
        throw downloadFailed();
      throw error;
    } finally {
      clearTimeout(timer);
      if (reader) {
        try {
          await reader.cancel();
        } catch {
        }
      }
    }
  }
};

// worker/core.js
function createApplication(environment, overrides = {}) {
  const generator = overrides.generator || new BflImageGenerator();
  const serviceFor = (userId) => {
    const storage = storageAdapters(environment.BUCKET, userId);
    return new CompositionService({
      compositions: storage.compositions,
      generations: storage.generations,
      images: storage.images,
      results: storage.results,
      credentials: new EncryptedCredentialVault(storage.storage, {
        userId,
        encryptionKey: environment.CREDENTIAL_ENCRYPTION_KEY
      }),
      generator,
      chatImages: overrides.chatImages || new ChatImageSource(),
      ids: overrides.ids || (() => crypto.randomUUID()),
      now: overrides.now || (() => (/* @__PURE__ */ new Date()).toISOString())
    });
  };
  return createHttpHandler({ serviceFor, html: studio_default });
}
var core_default = {
  fetch(request, environment) {
    return createApplication(environment)(request);
  }
};
export {
  createApplication,
  core_default as default
};
