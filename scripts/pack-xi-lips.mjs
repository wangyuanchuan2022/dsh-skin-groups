// Build the shared facial ink texture directly from the licensed cha_*.png
// layers. The last row holds the smile lash, irises and nose highlight.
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
    sheet.width=5*112; sheet.height=3*96+112;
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
      if(name==="smile") {
        // The right lash is unobstructed by the bangs. Work in the same
        // levelled 300 px coordinates as the lip landmarks, mirrored once.
        const lash=document.createElement("canvas");
        lash.width=192; lash.height=112;
        const g=lash.getContext("2d");
        g.scale(2,2); g.translate(-24,-108);
        g.clip(new Path2D("M35 147L39 135L49 136L51 126L68 117H95L111 126L109 133L116 147L98 149L68 144L50 158L39 155Z"));
        g.translate(165,178); g.scale(-.82,.82); g.rotate(.314);
        g.drawImage(image,-842,-465);
        const strokes=g.getImageData(0,0,192,112), pixels=strokes.data;
        // Remove the peach paper, including antialiased pixels between
        // lashes. Keep the thin vermilion eyelid crease as a separate mark.
        for(let j=0;j<pixels.length;j+=4) {
          const a=Math.min(1,Math.max(0,(217-pixels[j+1])/70));
          pixels[j+3]*=a;
          if(a>0 && a<1) for(let k=0;k<3;k++)
            pixels[j+k]=([255,217,209][k]*(a-1)+pixels[j+k])/a;
        }
        dst.putImageData(strokes,0,288);
      }
      if(name==="normal") {
        // The nose mark sits off axis on the tilted drawing. Register
        // its highlight to the bridge, retaining the small red pen stroke.
        dst.save();
        dst.beginPath(); dst.rect(388,320,48,48); dst.clip();
        dst.translate(412,344);dst.scale(2,2);dst.translate(135-141,178-165.5);
        dst.rotate(.314);dst.scale(.82,.82);dst.drawImage(image,-842,-465);
        dst.restore();
      }
      if(name==="normal" || name==="greedy") {
        // The source pupils are partially covered. Keep only the visible
        // interior and blend into the complete moving iris at the edges.
        const star=name==="greedy", x=star?288:192;
        dst.save();
        dst.beginPath(); dst.rect(x,296,96,96); dst.clip();
        dst.translate(x+48,344); dst.scale(2,2);
        dst.translate(135-(star?219.5:222.5),178-(star?138:139.5));
        dst.rotate(.314); dst.scale(.82,.82); dst.drawImage(image,-842,-465);
        dst.restore();
        const tile=dst.getImageData(x,296,96,96);
        for(let j=0;j<tile.data.length;j+=4) {
          const u=((j/4)%96-47.5)/2, v=(Math.floor(j/384)-47.5)/2;
          const rim=1-Math.hypot(u/19.8,v/23);
          const top=star ? v+18-.021*u*u : v+16-.031*u*u-.22*u;
          tile.data[j+3]*=Math.max(0,Math.min(1,5*rim,top/3,(16-v)/3));
        }
        dst.putImageData(tile,x,296);
      }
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
