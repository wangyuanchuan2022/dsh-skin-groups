import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SkinStore, StateStore } from "../lib/store.js";
import { zip } from "../lib/zip.js";

function fixture(t, initial) {
  const root = mkdtempSync(join(tmpdir(), "skin-state-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const skins = new SkinStore(join(root, "skins"));
  const file = join(root, "state.json");
  if (initial) writeFileSync(file, JSON.stringify(initial));
  for (const id of ["a", "b"]) {
    const manifest = { id, schemaVersion: 2, brand: { greetings: [id] }, defaults: { blur: { amount: 8 } } };
    skins.install(zip(new Map([["manifest.json", Buffer.from(JSON.stringify(manifest))]])));
  }
  const state = new StateStore(file);
  state.attachSkins(skins);
  return { skins, state, file };
}

test("per-group patches clamp legacy values and avoid rewriting global state", t => {
  const { state, skins, file } = fixture(t);
  assert.equal(state.get().blur.a.amount, 8);
  const saved = state.patch({ blur: { a: { amount: 125 } }, portrait: { a: { offsetY: -20.7 } } });
  assert.equal(saved.blur.a.amount, 100);
  assert.equal(saved.portrait.a.offsetY, -21);
  assert.equal(existsSync(file), false);
  assert.equal(state.patch({ blur: { a: null } }).blur.a.amount, 8);
  const next = state.patch({ enabled: false, blur: { b: { amount: 77 } } });
  assert.equal(next.enabled, false);
  assert.deepEqual(new StateStore(file).attachSkins(skins), next);
});

test("validate every group before persisting a batch", t => {
  const { state, skins } = fixture(t);
  assert.throws(() => state.patch({ blur: { a: { amount: 15 } },
    sceneRules: { b: [{ trigger: "idle", file: "missing.png" }] } }), { code: "invalid-package-config" });
  assert.deepEqual(skins.readSettings("a").overrides, {});
  assert.equal(state.get().blur.a.amount, 8);
});

test("migration preserves portable controls and refresh sees external edits", t => {
  const { state, skins, file } = fixture(t, { blur: { a: { amount: 17 } }, presets: { work: "a" } });
  assert.deepEqual(JSON.parse(readFileSync(file)).blur, {});
  assert.equal(skins.readSettings("a").overrides.blur.amount, 17);
  const external = new SkinStore(skins.root);
  external.patchSettings("a", { blur: { amount: 25 } });
  assert.equal(state.get().blur.a.amount, 17);
  assert.equal(state.refresh().blur.a.amount, 25);
  assert.equal(state.get().presets.work, "a");
  writeFileSync(join(skins.dirOf("b"), "settings.json"), "{");
  assert.throws(() => state.patch({ blur: { b: { amount: 42 } } }), { code: "invalid-package-config" });
  assert.equal(readFileSync(join(skins.dirOf("b"), "settings.json"), "utf8"), "{");
});

test("scoped brand palettes preserve unrelated colors in both modes", t => {
  const { skins } = fixture(t);
  const theme = { light: { accent: "#123456" }, dark: { accent: "#112233" } };
  skins.savePalette("a", theme);
  const saved = skins.savePalette("a", { light: { contrast: 27 }, dark: { contrast: 72 } }, "contrast");
  for (const mode of ["light", "dark"]) assert.equal(saved.theme[mode].accent, theme[mode].accent);
  assert.equal(saved.theme.dark.contrast, 72);
});

test("the published browser bundle embeds the tested branding source", () => {
  const client = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");
  const embedded = client.split("// <shared-brand>")[1].split("// </shared-brand>")[0];
  const source = readFileSync(new URL("../lib/brand-client.js", import.meta.url), "utf8");
  assert.equal(embedded.split("\n").slice(2).join("\n").replace(/^    /gm, "").trim(),
    source.replace(/^export /gm, "").trim());
});
