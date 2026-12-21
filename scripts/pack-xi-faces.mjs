// Register the skin's facial drawings in a shared upright coordinate system.
// This runs offline. The plugin only needs one compact, mipmapped eye / lip atlas.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { readSkinPackage } from "../lib/store.js";
import { portraitKeys } from "../lib/xi/motion.js";

const {chromium}=createRequire(import.meta.url)("playwright-core");
const skin=readSkinPackage(readFileSync("skin/whale-maid-ready-for-duty-current.zip"));
const browser=await chromium.launch({channel:"chrome"});
try {
  const page=await browser.newPage();
  await page.route("**/*",route=>{
    const file=new URL(route.request().url()).pathname.slice(1);
    if (!file) return route.fulfill({contentType:"text/html",body:"<canvas></canvas>"});
    const body=skin.files.get(file);
    return body ? route.fulfill({contentType:"image/png",body}) : route.abort();
  });
  await page.goto("http://localhost/");
  const bytes=await page.evaluate(async keys=>{
    const sheet=document.querySelector("canvas");
    sheet.width=5*336; sheet.height=3*208;
    const dest=sheet.getContext("2d");
    const tile=document.createElement("canvas");
    tile.width=336; tile.height=208;
    const c=tile.getContext("2d");
    // Exclude the baked bangs, side locks, brow strokes and jaw. The
    // silhouette follows the longest lashes and the tips of the fringe.
    const features=new Path2D(`
      M50 132 L52 128 L55 116 Q62 122 73 121 L72 116 Q71 107 75 98
      L96 98 Q104 116 114 123 L119 138 L120 145
      Q130 144 140 142 L151 145 L162 144 L180 144 L193 138 L184 131
      Q186 122 192 105 L197 98 L227 98 Q244 123 257 125
      L265 134 L269 144 L261 151 L252 172 L235 186 L222 185
      L207 206 L194 212 L190 248 L112 248 L108 210 L87 193
      L79 176 L65 176 L57 154 L48 136 Z`);
    for(const [i,key] of keys.entries()) {
      const image=new Image();
      image.src="cha_"+key+".png";
      await image.decode();
      if (image.width!==1724 || image.height!==3105) throw Error(key);
      c.clearRect(0,0,336,208);
      c.save();
      c.scale(1.2,1.2); c.translate(-10,-85);
      c.save();
      c.translate(135,178); c.rotate(.314); c.scale(.82,.82);
      c.drawImage(image,-842,-465);
      c.restore();
      c.globalCompositeOperation="destination-in";
      c.filter="blur(1.2px)";
      c.fill(features);
      if (key==="intense_disgust" || key==="Yandere_mock_disgust" || key==="mischievous_smile") {
        c.fillRect(10,key==="intense_disgust"?112:105,280,160);
      }
      c.restore();
      dest.drawImage(tile,(i%5)*336,Math.floor(i/5)*208);
    }
    return sheet.toDataURL("image/webp",.98).split(",")[1];
  },portraitKeys);
  writeFileSync("lib/xi/faces.webp",Buffer.from(bytes,"base64"));
} finally { await browser.close(); }
