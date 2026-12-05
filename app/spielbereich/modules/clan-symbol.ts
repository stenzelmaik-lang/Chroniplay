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

export function clanSymbolFor(value: string): string | null {
  const symbol = symbols.get(value.trim().toLocaleLowerCase("de-DE"));
  return symbol ? `/graphics/spielerzentrale-v01/clans/${symbol}.png` : null;
}

// Only request art that ships with this release. Never build URLs from free text.
const rooms = new Set(["malkavian","banu-haqim","brujah","ventrue","tzimisce","tremere","toreador","the-ministry","ravnos","nosferatu"]);
const aliases = new Map([["assamit","banu-haqim"],["assamiten","banu-haqim"],["setiten","the-ministry"],["jünger des set","the-ministry"]]);
export function havenFor(value: string): string {
  const key = value.trim().toLocaleLowerCase("de-DE");
  const room = symbols.get(key) ?? aliases.get(key) ?? "";
  return `/graphics/haven/${rooms.has(room) ? room : "neutral"}.webp`;
}
