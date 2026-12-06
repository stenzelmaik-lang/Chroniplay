// Visual lookup only: the character record remains the source of the clan.
const symbols = new Map<string, string>([
  ["brujah", "brujah"],
  ["gangrel", "gangrel"],
  ["malkavian", "malkavian"],
  ["malkavianer", "malkavian"],
  ["nosferatu", "nosferatu"],
  ["toreador", "toreador"],
  ["tremere", "tremere"],
  ["ventrue", "ventrue"],
  ["ravnos", "ravnos"],
  ["lasombra", "lasombra"],
  ["tzimisce", "tzimisce"],
  ["banu haqim", "banu-haqim"],
  ["salubri", "salubri"],
  ["caitiff", "caitiff"],
  ["thinblood", "thinblood"],
  ["thin-blood", "thinblood"],
  ["the ministry", "the-ministry"],
]);

const aliases = new Map([
  ["assamit","banu-haqim"],["assamiten","banu-haqim"],["banu-haqim","banu-haqim"],
  ["setiten","the-ministry"],["jünger des set","the-ministry"],["juenger-des-set","the-ministry"],
  ["the-ministry","the-ministry"],["dünnblütige","thinblood"],["dünnblüter","thinblood"],
]);

// Only known local artwork may enter an asset URL. Giovanni has a room but no approved emblem.
export function roomKey(value: string): string {
  const key = value.trim().toLocaleLowerCase("de-DE");
  return key === "giovanni" ? key : symbols.get(key) ?? aliases.get(key) ?? "neutral";
}

export function clanSymbolFor(value: string): string | null {
  const symbol = roomKey(value);
  return symbol === "neutral" || symbol === "giovanni" ? null : `/graphics/spielerzentrale-v01/clans/${symbol}.png`;
}

export function havenFor(value: string): string {
  return `/graphics/haven/${roomKey(value)}.webp`;
}
