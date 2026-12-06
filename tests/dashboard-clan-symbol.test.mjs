import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { clanSymbolFor } from "../app/spielbereich/modules/clan-symbol.ts";

test("clan emblems follow the actual character clan and have local image files", async () => {
  const clans = ["Brujah", "Gangrel", "Malkavianer", "Nosferatu", "Toreador", "Tremere", "Ventrue", "Ravnos", "Lasombra", "Tzimisce", "Banu Haqim", "Salubri", "Caitiff", "Thinblood", "The Ministry"];
  const symbols = clans.map(clanSymbolFor);
  assert.equal(new Set(symbols).size, clans.length);
  for (const symbol of symbols) {
    assert.ok(symbol);
    const image = await readFile(new URL(`../public${symbol}`, import.meta.url));
    assert.equal(image.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  }
  assert.equal(clanSymbolFor("  TOREADOR  "), clanSymbolFor("Toreador"));
  assert.equal(clanSymbolFor("Malkavian"), clanSymbolFor("Malkavianer"));
  assert.equal(clanSymbolFor("Unbekannt"), null);
  assert.equal(clanSymbolFor(""), null);
});

test("Zuflucht uses local WebP rooms and a safe default", async () => {
  const {havenFor} = await import("../app/spielbereich/modules/clan-symbol.ts");
  assert.equal(havenFor("../private"),havenFor(""));
  assert.equal(havenFor(" MALKAVIANER "),havenFor("Malkavian"));
  assert.equal(havenFor("Assamiten"),havenFor("Banu Haqim"));
  const paths = ["","Malkavian","Banu Haqim","Brujah","Ventrue","Tzimisce","Tremere","Toreador","The Ministry","Ravnos","Nosferatu"].map(havenFor);
  assert.equal(new Set(paths).size,11);
  for (const path of paths) {
    const image = await readFile(new URL(`../public${path}`,import.meta.url));
    assert.equal(image.toString("ascii",8,12),"WEBP");
  }
});

test("every classic clan and additional supported bloodline has distinct room art", async () => {
  const {clansForCampaign}=await import("../domain/clan-config.ts");
  const {havenFor,roomKey}=await import("../app/spielbereich/modules/clan-symbol.ts");
  const clans=[...clansForCampaign("chronik-von-kleve").map(c=>c.label),"Salubri","Caitiff","Thinblood"];
  const art=clans.map(havenFor);
  assert.equal(new Set(art).size,clans.length);
  assert.ok(!art.includes(havenFor("")));
  assert.equal(roomKey("Jünger des Set"),roomKey("The Ministry"));
  assert.equal(clanSymbolFor("Assamiten"),clanSymbolFor("Banu Haqim"));
  assert.equal(clanSymbolFor("Giovanni"),null);
  for(const path of art)assert.equal((await readFile(new URL("../public"+path,import.meta.url))).toString("ascii",8,12),"WEBP");
});
