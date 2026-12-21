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
      if (id === 2 || id === 3) {
        // These flat root tabs were drawn for the static cutout. They travel
        // across the side hair under yaw. Trim them in rest space before mipmapping.
        const tile=ctx.getImageData(left,top,tw,th);
        for(let j=0;j<th;j++) for(let i=0;i<tw;i++) {
          const u=i*w/tw+(id===2?165:1139), v=j*h/th+(id===2?650:637);
          const distance=id===2 ? 421+.34*Math.max(0,v-786)-u :
            u-1188+.15*(v-764)-.32*Math.max(0,710-v);
          tile.data[4*(j*tw+i)+3]*=Math.min(1,Math.max(0,distance/13));
        }
        ctx.putImageData(tile,left,top);
      }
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
        // No opaque remnant of the white fin belongs to a moving temple.
        // The ends of the outer locks taper behind the two foreground tips.
        for (let v=754;v<929;v++) for (let u=430;u<1178;u++) {
          const i=pixel(u,v);
          if ((u<518 || u>1142) && a[i]>134 && a[i]-a[i+1]>-6 && a[i+2]-a[i]<71) a[i+3]=0;
          if (u>510 && u<608 && v>823+(u-510)*.55 && v>850 && a[i]<88) {
            a[i+3]*=Math.max(0,Math.min(1,(870+(u-560)*.34-v)/14));
          }
          if(u>1045 && u<1104 && v>922-(u-1045)*.48 && a[i]<85) a[i+3]=0;
        }
        ctx.putImageData(tile,left,top);
      }
      if (id===32 || id===33) {
        // The loose strand used to include the white wedge it overlapped.
        // Complete the ruffle under the strand and remove that wedge from its tip.
        ctx.save();
        ctx.translate(left,top); ctx.scale(tw/w,th/h);
        if (id===32) {
          ctx.translate(-416,-170);
          ctx.globalCompositeOperation="destination-over";
          const silk=ctx.createLinearGradient(484,360,520,352);
          silk.addColorStop(0,"#dacde5"); silk.addColorStop(1,"#f7f2f9");
          ctx.fillStyle=silk; ctx.strokeStyle="#9375a8"; ctx.lineWidth=1.2;
          const edge=new Path2D("M509 332 Q491 353 487 381 L535 370 L534 325Z");
          ctx.fill(edge); ctx.stroke(edge);
        } else {
          const tile=ctx.getImageData(left,top,tw,th);
          for(let i=0;i<tile.data.length;i+=4) {
            tile.data[i+3]*=Math.max(0,Math.min(1,(tile.data[i+2]-tile.data[i]-17)/55));
          }
          ctx.putImageData(tile,left,top);
        }
        ctx.restore();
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
  // Keep adjacent x/y differences small before compression. The table only
  // stores lengths. Every buffer can be read back as a typed array in place.
  const buffers=[];
  function pack(data) {
    if (!data) return 0;
    if (data.some(v=>v< -32768 || v>65535)) throw Error("Pose range");
    const words = new Uint16Array(data.length);
    for(let i=0;i<data.length;i++) words[i]=data[i]-(data[i-2]||0);
    buffers.push(Buffer.from(words.buffer));
    return data.length;
  }
  for(const m of meshes){
    m.vertices=pack(m.vertices); m.coords=pack(m.coords); m.triangles=pack(m.triangles);
    for (const delta of Object.values(m.deltas)) delta[1]=pack(delta[1]);
  }
  const header=Buffer.from(JSON.stringify(meshes));
  const size=Buffer.alloc(4);
  size.writeUInt32LE(header.length);
  const packed=Buffer.concat([size,header,Buffer.alloc(header.length%2),...buffers]);
  writeFileSync("lib/xi/poses.gz", gzipSync(packed,{level:9}));
} finally { await browser.close(); }
