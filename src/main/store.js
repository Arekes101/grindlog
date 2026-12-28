const fsp = require('fs/promises');
const path = require('path');

/** Keeps one JSON file, and never writes over a file that it could not read. */
class JsonStore {
  /**
   * @param {() => string} getPath
   * @param {(data: unknown) => boolean} isValid
   */
  constructor(getPath, isValid) {
    this.getPath = getPath;
    this.isValid = isValid;
    this.readable = true;
    this.queue = Promise.resolve();
  }

  /**
   * Status is "ok", "missing", "damaged" (the file was moved to keptAs) or
   * "unavailable" (the file could not be opened, so saving is off).
   */
  async load() {
    const file = this.getPath();
    this.readable = true;
    let raw;
    try {
      raw = await fsp.readFile(file, 'utf8');
    } catch (err) {
      if (err.code === 'ENOENT') return { status: 'missing', data: null };
      this.readable = false;
      return { status: 'unavailable', data: null };
    }

    try {
      const data = JSON.parse(raw);
      if (this.isValid(data)) return { status: 'ok', data };
    } catch {
      // Handled below, like a file with the wrong contents.
    }

    const keptAs = file.replace(/\.json$/, '') + `.damaged-${Date.now()}.json`;
    try {
      await fsp.rename(file, keptAs);
      return { status: 'damaged', data: null, keptAs };
    } catch {
      this.readable = false;
      return { status: 'unavailable', data: null };
    }
  }

  /** Saves run one after another, because they share a temporary file. */
  save(data) {
    const result = this.queue.then(() => this.write(data)).catch(() => false);
    this.queue = result;
    return result;
  }

  async write(data) {
    if (!this.readable || !this.isValid(data)) return false;
    const file = this.getPath();
    const temporary = file + '.tmp';
    await fsp.mkdir(path.dirname(file), { recursive: true });
    await fsp.writeFile(temporary, JSON.stringify(data), 'utf8');
    await fsp.rename(temporary, file);
    return true;
  }

  /** Resolves when every save so far has finished. */
  idle() {
    return this.queue;
  }
}

module.exports = { JsonStore };
