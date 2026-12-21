// Offline only. Supply a licensed Web Core and the regular, aligned Mingyue head.
// No SDK, model executable, or third-party service is needed in the plugin.
import { createRequire } from "node:module";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
const { chromium } = createRequire(import.meta.url)("playwright-core");
const [dir, core] = process.argv.slice(2);
if (!core) throw Error("Usage: node scripts/bake-xi.mjs <model_MingyueHead> <core.min.js>");
const file = name => readFileSync(join(dir, name)).toString("base64");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ path: core });
  await page.waitForFunction(() => {
    try { return !!window.Live2DCubismCore.Version.csmGetVersion(); } catch { return false; }
  });
  const { atlas, meshes } = await page.evaluate(async ([data, image]) => {
    const Core = window.Live2DCubismCore;
    const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer;
    if (!Core.Moc.prototype.hasMocConsistency(bytes)) throw Error("Invalid MOC3");
    const moc = Core.Moc.fromArrayBuffer(bytes), model = Core.Model.fromMoc(moc);
    const D = model.drawables, P = model.parameters;
    if (D.count !== 35 || D.ids.some((id,i) => id !== "ArtMesh_" + String(i).padStart(2,"0"))) throw Error("Unexpected ArtMesh layout");
    function sample(values) {
      P.values.set(P.defaultValues);
      for (const [key, value] of Object.entries(values)) {
        const j = P.ids.indexOf("Param" + key);
        if (j < 0) throw Error(key);
        P.values[j] = value;
      }
      D.resetDynamicFlags();
      model.update();
    }
    sample({});
    const src = new Image();
    src.src = "data:image/png;base64," + image;
    await src.decode();
    // Crop UV islands independently so mip levels never contain adjacent eyelid ink.
    const size = 2048, canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let left = 6, top = 6, row = 0;
    const meshes = [];
    for (const id of [...D.ids.keys()].sort((a,b) => D.renderOrders[a]-D.renderOrders[b])) {
      // The two chest curls and the collar already exist in the original body.
      if ([1,4,5].includes(id)) continue;
      const base = D.vertexPositions[id].slice();
      const uv = D.vertexUvs[id].map((x,i) => (i%2 ? 1-x : x)*4096);
      const bounds = axis => {
        const values = uv.filter((_,i) => i%2 === axis);
        return [Math.round(Math.min(...values)), Math.round(Math.max(...values))];
      };
      const [x,r] = bounds(0), [y,b] = bounds(1);
      const w = r-x, h = id === 0 ? 1160 : b-y;
      const scale = id === 0 ? .51 : id === 31 ? 1 : .83;
      const tw = Math.ceil(w*scale), th = Math.ceil(h*scale);
      if (left+tw+6 > size) { left = 6; top += row+12; row = 0; }
      if (top+th+6 > size) throw Error("Atlas overflow " + id + " " + top);
      ctx.drawImage(src, x,y,w,h, left,top,tw,th);
      if (id === 31) {
        // Follow each lock's tangent across the old painted eyebrows. Blend
        // both sides in premultiplied colour, including its tapered alpha edge.
        const tile = ctx.getImageData(left,top,w,h), a = tile.data, old = a.slice();
        const pixel = (u,v) => 4*((v-239)*w+u-313);
        for (const [start,end,slope] of [[585,665,-.24],[681,763,.2],[884,926,.01],[956,1100,.66]]) {
          for (let u=start;u<end;u++) {
            const center = Math.round(u<800 ? 611+.0033*(u-720)**2 : 610+.0036*(u-948)**2);
            const lo = center-10, hi = center+17;
            for (let v=lo;v<hi;v++) {
              const t = (v-lo)/(hi-lo), k = pixel(u,v);
              const mix = Math.min(1,(v-lo)/5,(hi-v)/6,(u-start)/5,(end-u)/5);
              let alpha = 0, rgb = [0,0,0];
              for (const [j,weight] of [[lo,1-t],[hi,t]]) {
                const q = u+slope*(j-v), b = Math.floor(q);
                for (const n of [b,b+1]) {
                  const l = pixel(n,j), f = weight*(1-Math.abs(q-n))*old[l+3];
                  alpha += f;
                  for (let c=0;c<3;c++) rgb[c] += f*old[l+c];
                }
              }
              for (let c=0;c<3;c++) a[k+c] += mix*(rgb[c]/Math.max(1,alpha)-a[k+c]);
              a[k+3] += mix*(alpha-a[k+3]);
            }
          }
        }
        ctx.putImageData(tile,left,top);
      }
      const vertices = Array.from(base,(v,j) => Math.round((j%2 ? 1170-1680*v : 840+1680*v)*16));
      const coords = Array.from(uv,(v,j) => Math.round(16*(j%2 ? top+(v-y)*th/h : left+(v-x)*tw/w)));
      const triangles = Array.from(D.indices[id]);
      const mask = D.masks[id][0] ?? null;
      meshes.push({ id, mask, vertices, coords, triangles, deltas: {}, base, opacity: Math.round(255*D.opacities[id]) });
      row = Math.max(row,th);
      left += tw+12;
    }
    function key(name, values) {
      sample(values);
      for (const m of meshes) {
        const alpha = Math.round(D.opacities[m.id]*255)-m.opacity;
        const d = Array.from(D.vertexPositions[m.id],(v,j) => Math.round((v-m.base[j])*(j%2 ? -1 : 1)*1680*16));
        const moved = d.some(Boolean);
        if (moved || alpha) m.deltas[name] = [alpha, moved ? d : null];
      }
    }
    for (const x of [-1,0,1]) for (const y of [-1,0,1]) {
      if (x || y) key("turn"+x+","+y, { AngleX:x*24, AngleY:y*18 });
    }
    for (const sign of [-1,1]) {
      key("lookX"+sign, {EyeBallX:sign});
      key("lookY"+sign, {EyeBallY:sign});
      key("brow"+sign, {BrowLY:sign,BrowRY:sign,BrowLAngle:sign*.65,BrowRAngle:sign*.65});
      key("hair"+sign, {HairFront1:sign,HairFront2:sign,RearNear:sign,RearBridge:sign,Rear1:sign});
      key("tuft"+sign, {Ahoge:sign});
    }
    for (const side of ["R","L"]) {
      key("half"+side,{["Eye"+side+"Open"]:.5});
      key("shut"+side,{["Eye"+side+"Open"]:0,["Eye"+side+"Smile"]:.8});
    }
    for (const [v,open] of Object.entries({A:.93,I:.65,U:.64,E:.71,O:.88})) key(v,{[v]:1,Silence:0,MouthOpenY:open});
    key("open",{MouthOpenY:.7});
    key("frown",{MouthForm:-1});
    key("smile",{MouthForm:1, CurlSmile:1});
    for (const m of meshes) delete m.base;
    return { atlas: canvas.toDataURL("image/webp",.985).split(",")[1], meshes };
  }, [file("MingyueHead.moc3"),file("MingyueHead.4096/texture_00.png")]);
  mkdirSync("lib/xi", {recursive:true});
  writeFileSync("lib/xi/atlas.webp", Buffer.from(atlas,"base64"));
  writeFileSync("lib/xi/poses.gz", gzipSync(JSON.stringify(meshes),{level:9}));
} finally { await browser.close(); }
