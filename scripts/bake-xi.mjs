// Offline only. Supply a licensed Web Core and the regular, aligned Mingyue head.
// No SDK, model executable, or third-party service is needed in the plugin.
import { createRequire } from "node:module";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
const { chromium } = createRequire(import.meta.url)("playwright-core");
const [dir, core, frontFile] = process.argv.slice(2);
if (!frontFile) throw Error("Usage: node scripts/bake-xi.mjs <model_MingyueHead> <core.min.js> <front.png>");
const file = name => readFileSync(join(dir, name)).toString("base64");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ path: core });
  await page.waitForFunction(() => {
    try { return !!window.Live2DCubismCore.Version.csmGetVersion(); } catch { return false; }
  });
  const { atlas, meshes } = await page.evaluate(async ([data, image, hairImage]) => {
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
    const front=new Image();
    front.src="data:image/png;base64,"+hairImage;
    await Promise.all([src.decode(),front.decode()]);
    if(front.width!==front.height) throw Error("Expected square front hair");
    const frontSize=840;
    let frontX,frontY;
    // Crop UV islands independently so mip levels never contain adjacent eyelid ink.
    const size = 2048, canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let left = 6, top = 6, row = 0;
    const meshes = [];
    for (const id of [...D.ids.keys()].sort((a,b) => D.renderOrders[a]-D.renderOrders[b])) {
      // The original curls and neckline have separate replacement artwork.
      if ([1,4,5].includes(id)) continue;
      const base = D.vertexPositions[id].slice();
      const uv = D.vertexUvs[id].map((x,i) => (i%2 ? 1-x : x)*4096);
      const bounds = axis => {
        const values = uv.filter((_,i) => i%2 === axis);
        return [Math.round(Math.min(...values)), Math.round(Math.max(...values))];
      };
      const [x,r] = bounds(0), [y,b] = bounds(1);
      const w = r-x, h = id === 0 ? 1160 : b-y;
      const scale = id === 0 ? .51 : .83;
      const tw = id===31 ? frontSize : Math.ceil(w*scale), th = id===31 ? frontSize : Math.ceil(h*scale);
      if (left+tw+6 > size) { left = 6; top += row+12; row = 0; }
      if (top+th+6 > size) throw Error("Atlas overflow " + id + " " + top);
      if(id===31) {
        frontX=left; frontY=top;
        ctx.drawImage(front,left,top,tw,th);
      } else ctx.drawImage(src, x,y,w,h, left,top,tw,th);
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
    // Retarget the original crown motion onto one unbroken grid from part
    // to curl tips. Project source poses through the same head calibration
    // as the band. The lower rows inherit motion from the temple above.
    const hair=meshes.find(m=>m.id===31);
    const smooth=t=>{ t=Math.min(1,Math.max(0,t));return t*t*(3-2*t); };
    function project(i,delta) {
      const u=(hair.vertices[i]+(delta?.[i]||0))/16;
      const v=(hair.vertices[i+1]+(delta?.[i+1]||0))/16;
      const edge=smooth((Math.abs(u-840)-140)/130);
      const w=1-smooth((v-432-edge*215)/(309-edge*85));
      const c=Math.cos(.143*w), s=Math.sin(.143*w);
      const x=.61*(u-840)+2, y=.61*(v-1056)+200;
      return [908+x*c-y*s+15*w,390+x*s+y*c+5*w];
    }
    const samples=[];
    for(let i=0;i<hair.vertices.length;i+=2) samples.push(project(i));
    const keys=Object.entries(hair.deltas).map(([name,[,delta]])=>{
      const offsets=samples.map(([x,y],i)=>{
        const [a,b]=project(2*i,delta);
        return [a-x,b-y];
      });
      return {name,offsets,values:[]};
    });
    const vertices=[],coords=[],triangles=[];
    const cols=35,rows=40,step=cols+1;
    for(let row=0;row<=rows;row++) for(let col=0;col<=cols;col++){
      const u=col/cols,v=row/rows;
      const x=560+700*u, y=65+700*v;
      const follow=smooth((y-330)/180);
      const a=x+(705+375*smooth((x-815)/175)-x)*follow;
      const b=y+(398-y)*follow;
      // Smooth interpolation also covers the small margin outside the mesh.
      const near=[];
      let sum=0;
      for(let i=0;i<samples.length;i++){
        const [px,py]=samples[i], distance=(px-a)**2+(py-b)**2;
        if (distance>4900) continue;
        const weight=Math.exp(-distance/490);
        near.push([i,weight]); sum+=weight;
      }
      for(const {offsets,values} of keys) {
        let dx=0,dy=0;
        for(const [i,w] of near) { dx+=offsets[i][0]*w; dy+=offsets[i][1]*w; }
        values.push(Math.round(16*dx/(sum||1)),Math.round(16*dy/(sum||1)));
      }
      const i=row*step+col;
      vertices.push(Math.round(16*x),Math.round(16*y));
      coords.push(Math.round(16*(frontX+u*frontSize)),Math.round(16*(frontY+v*frontSize)));
      if(row && col) triangles.push(i-step-1,i-step,i-1,i-1,i-step,i);
    }
    Object.assign(hair,{vertices,coords,triangles,deltas:Object.fromEntries(keys.map(k=>[k.name,[0,k.values]]))});
    for (const m of meshes) delete m.base;
    return { atlas: canvas.toDataURL("image/webp",.985).split(",")[1], meshes };
  }, [file("MingyueHead.moc3"),file("MingyueHead.4096/texture_00.png"),readFileSync(frontFile,"base64")]);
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
