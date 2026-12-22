export interface BlacklistEntry {
  name: string;
  note?: string;
  addedAt: number;
}

export class Blacklist {
  private entries = new Map<string, BlacklistEntry>();

  add(name: string, note?: string): BlacklistEntry {
    const entry: BlacklistEntry = { name, note, addedAt: Date.now() };
    this.entries.set(name.toLowerCase(), entry);
    return entry;
  }

  remove(name: string): boolean {
    return this.entries.delete(name.toLowerCase());
  }

  get(name: string): BlacklistEntry | undefined {
    return this.entries.get(name.toLowerCase());
  }

  list(): BlacklistEntry[] {
    return [...this.entries.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  lines(): string[] {
    const entries = this.list();
    if (entries.length === 0) return ["§6[Blacklist] §fempty"];
    return entries.map(
      (entry) => `§6[Blacklist] §c${entry.name}${entry.note ? ` §7- ${entry.note}` : ""}`,
    );
  }
}
