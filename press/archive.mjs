import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { compactProof } from './record.mjs';
import { clonePlain, problem } from './validation.mjs';

export class Archive {
  constructor(file) {
    this.file = file;
    this.proofs = new Map();
    if (file) {
      this.load();
    }
  }

  load() {
    let file;
    try {
      file = readFileSync(this.file, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') {
        return;
      }
      throw error;
    }
    const entries = JSON.parse(file);
    if (!Array.isArray(entries)) {
      throw new Error('签样记录格式无效');
    }
    for (const proof of entries) {
      if (!proof.id || !proof.composition) {
        throw new Error('签样记录内容无效');
      }
      this.proofs.set(proof.id, proof);
    }
  }

  save(proof) {
    const next = new Map(this.proofs);
    next.set(proof.id, clonePlain(proof));
    if (this.file) {
      const pending = `${this.file}.pending`;
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(pending, JSON.stringify([...next.values()], null, 2) + '\n', 'utf8');
      renameSync(pending, this.file);
    }
    this.proofs = next;
    return compactProof(proof);
  }

  open(id) {
    const entry = this.proofs.get(id);
    if (!entry) {
      throw problem('找不到该签样', 404);
    }
    return clonePlain(entry);
  }

  list() {
    return [...this.proofs.values()]
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
      .map(compactProof);
  }
}
