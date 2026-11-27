const fs = require('fs');
const path = require('path');

/**
 * Repositório em memória com persistência opcional em arquivo JSON.
 * A interface (findAll/findById/save/remove) é pequena de propósito,
 * para facilitar a troca por MySQL/Mongo/Redis no futuro.
 */
class RoomRepository {
  constructor({ dataFile } = {}) {
    this.dataFile = dataFile ? path.resolve(dataFile) : null;
    this.rooms = new Map();
    this.flushTimer = null;
    this.load();
  }

  load() {
    if (!this.dataFile || !fs.existsSync(this.dataFile)) return;
    const raw = JSON.parse(fs.readFileSync(this.dataFile, 'utf8'));
    for (const room of raw) this.rooms.set(room.id, room);
  }

  findAll() {
    return [...this.rooms.values()];
  }

  findById(id) {
    return this.rooms.get(id) || null;
  }

  save(room) {
    this.rooms.set(room.id, room);
    this.scheduleFlush();
    return room;
  }

  remove(id) {
    const existed = this.rooms.delete(id);
    if (existed) this.scheduleFlush();
    return existed;
  }

  scheduleFlush() {
    if (!this.dataFile || this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flush();
    }, 200);
    this.flushTimer.unref();
  }

  flush() {
    if (!this.dataFile) return;
    fs.mkdirSync(path.dirname(this.dataFile), { recursive: true });
    const tmp = `${this.dataFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.findAll(), null, 2));
    fs.renameSync(tmp, this.dataFile); // escrita atômica
  }
}

module.exports = { RoomRepository };
