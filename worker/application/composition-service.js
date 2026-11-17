import { DraftService } from './draft-service.js';
import { GenerationService } from './generation-service.js';
import { ResultService } from './result-service.js';
import { RecordAccess } from './record-access.js';
import { PreviewService } from './preview-service.js';
import { ConnectionService } from './connection-service.js';

/** Stable application entry point; specialized services own each workflow. */
export class CompositionService {
  /** @param {import('./ports.js').Ports} ports */
  constructor(ports) {
    const access = new RecordAccess(ports);
    this.drafts = new DraftService(ports, access);
    this.generations = new GenerationService(ports, this.drafts, access);
    this.results = new ResultService(ports, access);
    this.previews = new PreviewService(ports, access);
    this.connection = new ConnectionService(ports);
  }
  status(draftId) {
    return this.drafts.status(draftId);
  }
  create() {
    return this.drafts.create();
  }
  read(id) {
    return this.drafts.read(id);
  }
  attachImage(id, input) {
    return this.drafts.attachImage(id, input);
  }
  removeReference(id, key) {
    return this.drafts.removeReference(id, key);
  }
  update(id, changes) {
    return this.drafts.update(id, changes);
  }
  edit(ref, instruction) {
    return this.drafts.edit(ref, instruction);
  }
  history(id, cursor) {
    return this.generations.history(id, cursor);
  }
  listGenerations(cursor) {
    return this.generations.listGenerations(cursor);
  }
  deleteGeneration(ref) {
    return this.generations.deleteGeneration(ref);
  }
  generate(ref) {
    return this.generations.generate(ref);
  }
  poll(ref, timeout) {
    return this.generations.poll(ref, timeout);
  }
  waitForGeneration(ref, seconds = 0) {
    return this.generations.waitForGeneration(ref, seconds);
  }
  preview(ref) {
    return this.previews.preview(ref);
  }
  image(ref, width, view) {
    return this.previews.image(ref, width, view);
  }
  result(ref) {
    return this.results.result(ref);
  }
  resultChunk(ref, offset) {
    return this.results.resultChunk(ref, offset);
  }
  download(ref) {
    return this.results.download(ref);
  }

  connect(key) {
    return this.connection.connect(key);
  }

  disconnect() {
    return this.connection.disconnect();
  }
}
