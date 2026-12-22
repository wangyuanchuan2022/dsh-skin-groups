// Build a completely offline viewer from the plugin modules and the local skin.
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readSkinPackage } from "../lib/store.js";
import { touchLabels } from "../lib/headpat-reports.js";
import entrance from "../lib/entrance.cjs";

const to = process.argv[2];
if (!to) throw Error("Provide a preview output folder");
mkdirSync(to,{recursive:true});
const read = file => readFileSync(file,"utf8");
const client = read("lib/client.js");
const code = client.slice(client.indexOf("// <portrait-rig>"),client.indexOf("// </portrait-life>"));
const pkg = readSkinPackage(readFileSync("skin/whale-maid-ready-for-duty-current.zip"));
const url = name => "data:image/png;base64,"+pkg.files.get(name).toString("base64");
const modules = ["motion","render","live"].map(name => read("lib/xi/"+name+".js")
  .replace(/^import .*$/gm,"").replace(/^export /gm,"")
  .replace("new URL(file,import.meta.url)", "resources[file]")).join("\n");
const resources = Object.fromEntries(["atlas.webp","shoulders.webp","lips.webp","poses.gz"].map(name=>[name,"data:"+
  (name.endsWith("webp")?"image/webp":"application/gzip")+";base64,"+readFileSync("lib/xi/"+name).toString("base64")]));
writeFileSync(join(to,"index.html"),`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>汐 · 鲸鱼女仆</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#ecf7ff;background:#0a1427;font:15px/1.7 system-ui,"Microsoft Yahei";display:grid;grid-template-columns:1fr 300px;min-height:100dvh}
main{height:100dvh;position:relative;isolation:isolate;overflow:hidden;background:radial-gradient(ellipse at 50% 38%,#4a72b5,#193762 54%,#0c203d 95%);touch-action:none;user-select:none}
main:before{content:"";position:absolute;inset:0;background:radial-gradient(circle at 30% 14%,#a0ccff35,transparent 44%),linear-gradient(118deg,transparent 28%,#7ad6ff0e 38%,transparent 48%)}
#pair{position:absolute;top:5%;left:50%;transform:translateX(-50%);width:min(169%,159dvh);aspect-ratio:1724/3105;transition:width .55s cubic-bezier(.22,.68,.26,1)}
main.full #pair{width:min(100%,51dvh)}
#pair>*{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
aside{padding:clamp(22px,6vh,70px) 28px;border-left:1px solid #7ed2ff20;align-self:center}
small{color:#8fe0ff;letter-spacing:.18em}h1{font-size:32px;letter-spacing:.08em;margin:4px 0 14px}
p{font-size:14px;color:#adc1dd;line-height:1.85;margin:0 0 18px}
.buttons{display:flex;gap:7px;margin:8px 0 22px}
button{color:inherit;background:#162a47;border:1px solid #325073;cursor:pointer;font:inherit;padding:8px 0;border-radius:9px;flex:1}
button:hover,button:focus-visible{border-color:#79e1ff}button[aria-pressed=true],button:active{color:#06223c;background:#a4e9ff}
footer{font-size:11px;color:#849ab7}a{color:inherit}
#acting{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:8px 0 18px}
#scene{width:100%;border-radius:9px;color:inherit;background:#162a47;border:1px solid #325073;font:inherit;margin:6px 0 16px;padding:7px}
#feedback{color:#d5e8fa;margin:6px 0 10px;min-height:42px;line-height:1.5}
@media(min-width:741px){aside{max-height:100dvh;overflow:auto;padding:24px}}
@media(max-width:740px){body{display:block}main{height:59dvh}main.full #pair{width:min(100%,30dvh)}#pair{width:min(156%,91dvh)}aside{padding:15px 22px}h1{font-size:22px;display:inline;margin-left:10px}.buttons,p{margin:6px 0 12px}}
</style>
<main><div id="pair" style="visibility:hidden"><img id="base" alt="" draggable="false" src="${url(pkg.manifest.characterBase)}"><img id="expression" alt="" draggable="false" src="${url("cha_normal.png")}"></div></main>
<aside><small>XI　/　溟月</small><h1>有脾气的汐</h1>
<p>鼠标停在左侧约 5 秒，等她偷看时移到脸旁。再试一次，看看她会怎么躲。</p>
<div class="buttons"><button id="zoom" aria-pressed="true">近景</button><button id="full" aria-pressed="false">全身</button><button id="again">偏头</button><button id="boot">开场</button></div>
<label for="scene"><small>原画表情</small></label>
<select id="scene">${pkg.manifest.characters.map((file,i)=>'<option value="'+file.slice(4,-4)+'">'+
  ["常态","闭眼笑","自信","坏笑","星星眼","害羞","慌张","嘟嘴","困惑","震惊","发呆","困倦","嫌弃","惊讶","调侃"][i]+'</option>').join("")}</select>
<small>试演模型动作</small>
<div id="acting">
<button data-cue="winkLeft upright">左侧单眼笑</button><button data-cue="winkRight upright">右侧单眼笑</button>
<button data-cue="smile tilt">微笑偏头</button><button data-cue="delighted nod">笑着点头</button>
<button data-cue="surprised lookLeft">惊讶左顾</button><button data-cue="winkLeft lookRight">眨眼右望</button>
<button data-cue="pout shake">鼓腮摇头</button><button data-cue="neutral upright">恢复自然</button>
<button data-cue="think">思考</button><button data-cue="read">查阅</button>
<button data-cue="answer">回答完成</button><button data-cue="correct">认错</button>
<button data-cue="praise">被夸</button><button data-cue="bright upright">张嘴笑</button>
</div>
<small>触摸反馈预览</small>
<p id="feedback" aria-live="polite">试试戳同一侧两次，再换边。也可以揉乱头发，再慢慢向下抚摸。仅在本地演示。</p>
<small>元音口型</small><div class="buttons" id="vowels">${[..."AIUEO"].map(x=>"<button>"+x+"</button>").join("")}</div>
<p id="status" role="status">正在载入本地头模…</p>
<footer>原型 上善无形 · 二创 ZipZipPipe<br>鲸鱼女仆皮肤 Rafistev · <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a><br>头部重绘、分层与互动改编 · 非官方同人</footer></aside>
<script type="module">
const resources=${JSON.stringify(resources)};
${code}
${modules}
const $=s=>document.getElementById(s), pair=$("pair"), base=$("base"), image=$("expression"), status=$("status");
const names=${JSON.stringify(touchLabels)};
let timer,counts={},recent=[];
const controller={layoutImage(){},canTouchPortrait:e=>!!e.target.closest("main"),recordTouch(kind,_session,reaction){
 counts[kind]=(counts[kind]||0)+1;
 if(reaction && recent.at(-1)!==reaction) recent=[...recent.slice(-2),reaction];
 const gestures=Object.entries(counts).map(([k,n])=>names[k]+"×"+n).join("、");
 $("feedback").textContent="本轮 · "+gestures+(recent.length?"　汐："+recent.map(k=>reactionLabels[k]).join(" → "):"");
 clearTimeout(timer);
 timer=setTimeout(()=>{counts={};recent=[];$("feedback").textContent=$("feedback").textContent.replace("本轮","上一轮");},3000);
}};
const life={pair,image,idle:true,gaze:true};pair.portraitBase=base;
if(location.hash==="#boot") {
 (${entrance.installEntrance})(true,${JSON.stringify(entrance.uprightLines)},true,async()=>({prepareHead}));
 const opening=window.__dshsgEntrance;
 const color=opening?.attach(base,image,()=>{
  controller.entrance?.release?.();
  controller.entrance=null;
 },null,"cha_normal.png");
 if(color){controller.entrance={color};color.dataset.xi="pending";}
}
await Promise.all([base.decode(),image.decode()]);
async function start(){
 const session=new AbortController();
 controller.tail=animateTail(controller,base,true);
 const fail=error=>{session.abort();status.textContent="已恢复原画 · "+error.message;console.error(error)};
 try{await mount(controller,life,session.signal,fail);status.textContent="本地互动已就绪"}catch(error){if(error.name!=="AbortError")fail(error)}
 finally{pair.style.visibility="";if(!life.tilt)window.__dshsgEntrance?.stop();}
}
$("boot").onclick=()=>{location.hash="boot";location.reload()};
$("again").onclick=()=>life.tilt?.();
$("scene").onchange=e=>life.change?.(image,e.target.value);
$("acting").onclick=e=>{
 if(!e.target.dataset.cue) return;
 const [first,second]=e.target.dataset.cue.split(" ");
 const pose=second||first;
 life.perform?.({expression:second?first:undefined,pose,durationMs:pose==="read"?2800:1800});
};
for(const mode of ["zoom","full"])$(mode).onclick=()=>{pair.parentElement.classList.toggle("full",mode==="full");for(const key of ["zoom","full"])$(key).setAttribute("aria-pressed",key===mode)};
$("vowels").onclick=e=>{if(e.target.matches("button"))life.say?.(e.target.textContent,820)};
start();
</script></html>`);
