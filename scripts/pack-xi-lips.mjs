// Build 15 material keys for a single deformable lip surface. Work directly
// from the licensed cha_*.png layers. No rendered head or skin is included.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { readSkinPackage } from "../lib/store.js";
import { portraitKeys, Temper } from "../lib/xi/motion.js";

const {chromium}=createRequire(import.meta.url)("playwright-core");
const skin=readSkinPackage(readFileSync("skin/whale-maid-ready-for-duty-current.zip"));
const keys=portraitKeys.map(name=>{
  const pose=new Temper(0,{idle:false,gaze:false});
  pose.setPortrait(name==="normal"?"bright":name,0,true);
  const {width,height}=pose.frame(0).weights;
  return {name,width,height};
});
const browser=await chromium.launch({channel:"chrome"});
try {
  const page=await browser.newPage();
  await page.route("**/*",route=>{
    const file=new URL(route.request().url()).pathname.slice(1);
    if(!file) return route.fulfill({contentType:"text/html",body:"<canvas></canvas>"});
    const body=skin.files.get(file);
    return body ? route.fulfill({contentType:"image/png",body}) : route.abort();
  });
  await page.goto("http://localhost/");
  const bytes=await page.evaluate(async keys=>{
    const sheet=document.querySelector("canvas"),tile=document.createElement("canvas");
    sheet.width=5*112; sheet.height=3*96;
    tile.width=112; tile.height=96;
    const dst=sheet.getContext("2d"),ctx=tile.getContext("2d",{willReadFrequently:true});
    // X of the mouth centre, upper and lower bounds in the registered
    // 300-pixel drawing. Allow the corner drop only on the hungry key.
    const landmarks=[
      [151,201,237],[152,203,218],[151,201,213],[153,199,233],[152,192,238],
      [153,199,233],[151,198,230],[148,197,210],[148,201,227],[154,186,247],
      [148,203,223],[149,205,226],[153,199,223],[147,205,227],[151,197,233]
    ];
    for(const [i,{name,width,height}] of keys.entries()) {
      const image=new Image();
      image.src="cha_"+name+".png";
      await image.decode();
      if(image.width!==1724 || image.height!==3105) throw Error(name);
      const [cx,a,b]=landmarks[i];
      // Normalize each mouth to the same UV square so a change of
      // expression moves the corners and the paint together.
      const sx=40*1.2/width,sy=32*1.2/(height+10);
      ctx.clearRect(0,0,112,96);
      ctx.save();
      ctx.translate(56,48);ctx.scale(sx,sy);
      ctx.translate(135-cx,178-(a+b)/2);ctx.rotate(.314);ctx.scale(.82,.82);
      ctx.drawImage(image,-842,-465);
      ctx.restore();
      const ink=ctx.getImageData(0,0,112,96),p=ink.data;
      let area=0;
      const contours=[];
      for(let x=0;x<112;x++) {
        let top=96, bottom=-1;
        for(let y=0;y<96;y++){
          const offset=4*(y*112+x);
          if(Math.abs(y+.5-48)>sy*(b-a)/2 || Math.abs(x+.5-56)>51) continue;
          const red=p[offset]-p[offset+1],pink=p[offset]-p[offset+2];
          if(red>44 && pink>33) {top=Math.min(y,top);bottom=y;}
        }
        contours.push([top,bottom]);
      }
      for(let x=0;x<112;x++) {
        let [top,bottom]=contours[x];
        // The white tooth and reflected light can split the red rim.
        // Bridge those columns without widening the corners.
        if(x>37 && x<75) {
          const near=contours.slice(x-7,x+8).filter(([a,b])=>b>=a);
          if(near.length) {
            const upper=near.map(e=>e[0]).sort((a,b)=>a-b);
            if(top>upper[0]+1 && i!==1 && i!==2 && i!==7) top=upper[0]+1;
            if(bottom<0 && i!==7) {
              top=Math.min(top,upper.at(-1));
              bottom=Math.max(...near.map(e=>e[1]));
            }
          }
        }
        for(let y=0;y<96;y++){
          const offset=4*(y*112+x),edge=Math.min(y-top,bottom-y);
          p[offset+3]*=Math.min(1,Math.max(0,1+edge/2));
          if(p[offset+3])area++;
        }
      }
      if(area<160) throw Error("Missing lip material "+name);
      ctx.putImageData(ink,0,0);
      dst.drawImage(tile,i%5*112,Math.floor(i/5)*96);
    }
    return sheet.toDataURL("image/webp",.985).split(",")[1];
  },keys);
  writeFileSync("lib/xi/lips.webp",Buffer.from(bytes,"base64"));
}finally{await browser.close()}
