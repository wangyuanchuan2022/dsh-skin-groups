// Offline packing of the three 10:7 painted layers. Author the silhouettes
// in the same 1724 x 3105 coordinates as the shoulder rig in render.js.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const { chromium }=createRequire(import.meta.url)("playwright-core");
const folder=process.argv[2];
if (!folder) throw Error("Supply a folder with back.png, body.png and locks.png");
const files=["back","body","locks"];
const sources=files.map(name=>"data:image/png;base64,"+readFileSync(join(folder,name+".png")).toString("base64"));
const browser=await chromium.launch({channel:"chrome"});
try {
  const page=await browser.newPage();
  const data=await page.evaluate(async urls=>{
    const images=await Promise.all(urls.map(async url=>{
      const image=new Image();
      image.src=url;
      await image.decode();
      if(Math.abs(image.width/image.height-10/7)>.02) throw Error("Layer aspect ratio");
      return image;
    }));
    const canvas=document.createElement("canvas");
    canvas.width=900; canvas.height=1920;
    const c=canvas.getContext("2d");
    c.imageSmoothingQuality="high";
    for (const [i,image] of images.entries()) {
      c.save();
      c.translate(0,640*i+5);
      c.scale(1.5,1.5);
      c.translate(-600,-330);
      c.beginPath(); c.rect(600,330,600,420); c.clip();
      if (i===0) {
        c.clip(new Path2D("M600 620 C650 523 682 411 718 330 H1052 Q1114 451 1145 515 L1189 592 Q1156 554 1127 509 Q1155 570 1200 628 L1200 700 H600Z"));
      } else if (i===1) {
        // Leave 1-2 pixels of shadow around the clothing contour.
        c.clip(new Path2D("M628 685 L632 653 L644 593 L664 592 Q680 546 715 558 L768 585 L802 620 L831 627 L846 611 L843 587 L858 581 Q849 477 839 454 L979 426 Q957 536 955 585 L970 589 L968 623 L974 633 L1044 630 L1082 610 L1102 599 L1136 604 L1165 632 L1187 750 H614Z"));
      }
      c.drawImage(image,600,330,600,420);
      c.globalCompositeOperation="destination-in";
      function fade(x,y,a,b,stops) {
        const gradient=c.createLinearGradient(x,y,a,b);
        for (const [pos,opacity] of stops) gradient.addColorStop(pos,"rgba(255,255,255,"+opacity+")");
        c.fillStyle=gradient; c.fillRect(600,330,600,420);
      }
      if (i===0) fade(0,330,0,685,[[0,0],[.23,1],[.92,1],[1,0]]);
      if (i===1) fade(0,728,0,749,[[0,1],[1,0]]);
      if (i===2) fade(0,340,0,380,[[0,0],[1,1]]);
      if (i===1) fade(600,0,1200,0,[[0,0],[.06,1],[.935,1],[.993,0]]);
      if (i===0) {
        // Only the outer highlights meet the original silhouette. Feather
        // along those strands without thinning the fill below the chin.
        c.save();
        c.beginPath(); c.rect(600,330,58,420); c.clip();
        fade(0,578,0,617,[[0,1],[1,0]]);
        c.restore();
        c.save();
        c.beginPath(); c.rect(1126,485,74,265); c.clip();
        fade(1126,491,1170,495,[[0,1],[1,0]]);
        c.restore();
      }
      c.restore();
    }
    return canvas.toDataURL("image/webp",.965).split(",")[1];
  },sources);
  writeFileSync("lib/xi/shoulders.webp",Buffer.from(data,"base64"));
} finally { await browser.close(); }
