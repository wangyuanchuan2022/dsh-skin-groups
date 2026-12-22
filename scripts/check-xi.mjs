// Standalone Chrome regression for the same ES modules loaded by the client.
// Supply playwright-core in the developer environment. No network or user profile.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { readSkinPackage } from "../lib/store.js";

const { chromium }=createRequire(import.meta.url)("playwright-core");
const out=process.argv[2];
if (out) mkdirSync(out,{recursive:true});
const pkg=readSkinPackage(readFileSync("skin/whale-maid-ready-for-duty-current.zip"));
const browser=await chromium.launch({channel:"chrome",headless:true});
try {
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",route=>{
    const path=new URL(route.request().url()).pathname;
    if (path==="/") return route.fulfill({contentType:"text/html",
      body:'<canvas width="1724"></canvas><img src="/original.png">'});
    if (path==="/original.png") return route.fulfill({body:pkg.files.get(pkg.manifest.characterBase),contentType:"image/png"});
    if (pkg.manifest.characters.includes(path.slice(1))) return route.fulfill({body:pkg.files.get(path.slice(1)),contentType:"image/png"});
    if (["/render.js","/motion.js","/poses.gz","/atlas.webp","/shoulders.webp","/lips.webp"].includes(path)) return route.fulfill({path:"lib/xi"+path});
    return route.abort();
  });
  await page.goto("http://localhost/");
  const report=await page.evaluate(async sceneNames=>{
    const {loadHead,createRenderer,portraitHeight}=await import("/render.js");
    const {Temper}=await import("/motion.js");
    const canvas=document.querySelector("canvas"), image=document.querySelector("img");
    canvas.height=portraitHeight;
    const model=await loadHead();
    const atlas=document.createElement("canvas");
    atlas.width=model.atlas.width; atlas.height=model.atlas.height;
    const surface=atlas.getContext("2d",{willReadFrequently:true});
    surface.drawImage(model.atlas,0,0);
    // The two flat painted ear tabs are opaque. The shoulder alpha test alone
    // cannot tell whether one reappears when the face turns away.
    function tabAlpha(id,x,y) {
      const {coords,vertices}=model.meshes.find(m=>m.id===id);
      function map(pos,axis) {
        const bounds=list=>list.filter((_,i)=>i%2===axis);
        const v=bounds(vertices), uv=bounds(coords);
        const t=(pos-Math.min(...v))/(Math.max(...v)-Math.min(...v));
        return Math.round((Math.min(...uv)+t*(Math.max(...uv)-Math.min(...uv)))*atlas.width);
      }
      const pixels=surface.getImageData(map(x,0)-5,map(y,1)-10,10,20).data;
      return pixels.filter((_,i)=>i%4===3).reduce((a,b)=>a+b,0)/200;
    }
    const tabs=[tabAlpha(2,465,741),tabAlpha(3,1154,775)];
    // A front lock can hide missing fabric in the composite. Sample the
    // underpainting on its own, then check both loose ends and the gap.
    surface.clearRect(0,0,600,420);
    for (const y of [4,432]) surface.drawImage(model.layers,0,y,600,420,0,0,600,420);
    const bare=surface.getImageData(106,130,360,265).data;
    const gaps=bare.filter((a,i)=>i%4===3 && a<250).length;
    // Read the actual hair island. Empty space between the tips must
    // remain transparent even with the opaque collar underneath.
    const hair=model.meshes.find(m=>m.id===31);
    const bounds=axis=>{
      const uv=hair.coords.filter((_,i)=>i%2===axis);
      return [Math.min(...uv)*atlas.width,Math.max(...uv)*atlas.width];
    };
    const [u,r]=bounds(0), [v,b]=bounds(1);
    surface.clearRect(0,0,700,700);
    surface.drawImage(model.atlas,u,v,r-u,b-v,0,0,700,700);
    const ink=(x,y,w,h)=>surface.getImageData(x-560,y-65,w,h).data.filter((a,i)=>i%4===3 && a>128).length;
    const tips=[ink(720,640,122,100),ink(994,640,122,100)];
    const stray=ink(865,580,100,150);
    const view=canvas.cloneNode();
    const width=1000, height=900;
    const rgba=new Uint8Array(width*height*4);
    const queue=new Uint32Array(width*height);
    const seen=new Uint8Array(queue.length);
    const neutral=new Temper(0,{gaze:false,idle:false}).frame(0);
    // Measure the blush independently of the eyelashes, hair and jaw.
    // The same pointer pressure moves the cheek mesh and blush layer.
    const blush=createRenderer(view,image,{...model,meshes:model.meshes.filter(m=>m.id===7 || m.id===8)});
    const context=view.getContext("webgl2");
    function cheek(pokeR,pokeL) {
      blush({...neutral,weights:{},roll:0,pokeR,pokeL});
      const pixels=new Uint8Array(320*120*4);
      context.readPixels(750,canvas.height-610,320,120,context.RGBA,context.UNSIGNED_BYTE,pixels);
      const centers=[[0,0,0],[0,0,0]];
      for (let i=0;i<pixels.length/4;i++) {
        const alpha=pixels[4*i+3], x=i%320, group=centers[x<160?0:1];
        group[0]+=x*alpha; group[1]+=(119-Math.floor(i/320))*alpha; group[2]+=alpha;
      }
      return centers.map(([x,y,n])=>[x/n,y/n]);
    }
    const rest=cheek(0,0);
    const presses=[cheek(1,0),cheek(0,1)].map(sidesToOffsets);
    function sidesToOffsets(sides,i) {
      return sides.map(([x,y],k)=>{
        const dx=x-rest[k][0], dy=y-rest[k][1];
        if (!(Math.abs(dx)<.4 && (i===k ? dy>1 && dy<5 : Math.abs(dy)<.1))) throw Error("Unexpected cheek movement "+[i,k,dx,dy]);
        return +dy.toFixed(2);
      });
    }
    const paint=createRenderer(view,image,{...model,meshes:[hair]});
    // Inspect the overlap in head space. Back hair and the collar can
    // hide a cut edge in the composite even when it misses the temple.
    const earView=canvas.cloneNode(), blank=canvas.cloneNode();
    const ears=createRenderer(earView,blank,{...model,layers:blank,meshes:model.meshes.filter(m=>m.id===2 || m.id===3)});
    const earGL=earView.getContext("webgl2");
    const fins=new Uint8Array(width*400*4);
    const roots={rows:0,minimum:[Infinity,Infinity],missed:[0,0]};
    function checkRoots(state) {
      ears(state);
      const bottom=canvas.height-740;
      earGL.readPixels(400,bottom,width,400,earGL.RGBA,earGL.UNSIGNED_BYTE,fins);
      if (earGL.getError()) throw Error("Failed to read ear coverage");
      const c=Math.cos(state.roll),s=Math.sin(state.roll);
      // The left fin starts higher. Include both blue and white rows.
      for(const side of [0,1]) for(let y=side?410:370;y<=475;y++) {
        let run=0,best=0;
        for(let d=120;d<=280;d++) {
          const dx=side?d:-d, dy=y-590;
          const x=Math.round(510+state.x+dx*c-dy*s);
          const row=canvas.height-101-Math.round(590+state.y+dx*s+dy*c);
          const i=4*(row*width+x)+3;
          run=fins[i-4*bottom*width]>=200 && rgba[i]>=200 ? run+1 : 0;
          best=Math.max(best,run);
        }
        roots.rows++;
        roots.minimum[side]=Math.min(roots.minimum[side],best);
        if (best<5) roots.missed[side]++;
      }
    }
    let minConnected=1, lowest=0;
    function probe(roll,yaw,pitch) {
      const state={...neutral,roll,drapeRoll:roll,yaw,pitch,weights:{["turn"+yaw+","+pitch]:1}};
      // The viewport flips y. A correctly oriented triangle therefore
      // winds clockwise. Draw only reversed triangles to catch folds.
      context.enable(context.CULL_FACE);
      context.cullFace(context.BACK);
      paint(state);
      context.readPixels(400,0,width,height,context.RGBA,context.UNSIGNED_BYTE,rgba);
      context.disable(context.CULL_FACE);
      for(let i=3;i<rgba.length;i+=4) if (rgba[i]>=110) throw Error("Fold in visible hair mesh");
      return measure(state);
    }
    function measure(state) {
      const {roll}=state;
      paint(state);
      context.readPixels(400,0,width,height,context.RGBA,context.UNSIGNED_BYTE,rgba);
      if (context.getError()) throw Error("Failed to read hair coverage");
      checkRoots(state);
      // Flood from the crown, ignoring soft shadows, fine flyaways and
      // antialiasing. Count the connected fraction of each hanging lock.
      seen.fill(0);
      let count=0;
      function visit(i) {
        if (i>=0 && i<seen.length && !seen[i] && rgba[i*4+3]>=110) { seen[i]=1; queue[count++]=i; }
      }
      const center=Math.round(510+370*Math.sin(roll));
      const row=width*Math.round(canvas.height-101-590+370*Math.cos(roll));
      visit(row+center);
      if (!count) throw Error("Missing crown");
      for(let j=0;j<count;j++) {
        const i=queue[j];
        if (i%width) visit(i-1);
        if (i%width!==width-1) visit(i+1);
        visit(i-width); visit(i+width);
      }
      const total=[0,0], connected=[0,0], bottom=[0,0], sum=[0,0], band=[0,0], shoulder=[0,0];
      for(let i=0;i<width*320;i++) {
        if (rgba[i*4+3]<128) continue;
        const x=400+i%width, y=canvas.height-101-Math.floor(i/width);
        const side=x<910?0:1;
        if (!bottom[side]) bottom[side]=y;
        total[side]++;
        connected[side]+=seen[i];
        if(y>=625 && y<=700) {
          band[side]++; sum[side]+=x;
          if(x>=680 && x<=1133) shoulder[side]++;
        }
      }
      for(const side of [0,1]) {
        if (total[side]<400 || !bottom[side]) throw Error("Missing shoulder curl");
        minConnected=Math.min(minConnected,connected[side]/total[side]);
        lowest=Math.max(lowest,bottom[side]);
      }
      return {bottom,shoulder,centers:sum.map((x,i)=>Math.round(x/band[i]))};
    }
    const front=probe(0,0,0), tilt=probe(-.314,0,0);
    const left=probe(0,-1,0), right=probe(0,1,0);
    for(const roll of [-.32,0,.18]) for(const yaw of [-1,0,1]) for(const pitch of [-1,0,1]) {
      probe(roll,yaw,pitch);
    }
    // Track both tips as they settle beside the straps. Static poses
    // alone would miss a snap between two good keys.
    const returnPose=new Temper(0,{idle:false,gaze:false});
    const opening=measure(returnPose.frame(0));
    if (opening.centers.some((x,i)=>x!==front.centers[i])) throw Error("Opening hair is not upright");
    returnPose.tilt(0);
    let previous=front.centers, maxStep=0;
    for(let i=0;i<=150;i++) {
      const state=returnPose.frame(i*1000/60);
      const x=measure(state).centers;
      maxStep=Math.max(maxStep,...x.map((v,k)=>Math.abs(v-previous[k])));
      previous=x;

    }
    const release=previous;
    const draw=createRenderer(canvas,image,model);
    model.close();
    const gl=canvas.getContext("webgl2");
    // Register the actual PNG and the animated head to the same 300px
    // face. Measure brow height and lash position separately, so moving
    // both together cannot accidentally pass a spacing check.
    const crop=document.createElement("canvas");
    crop.width=crop.height=300;
    const ctx=crop.getContext("2d",{willReadFrequently:true});
    function rows(x) {
      const data=ctx.getImageData(x-2,0,5,160).data;
      // Detect the first solid run of lash ink. The darkest row may
      // instead be a pupil or a highlight reflecting its surroundings.
      const avg=(y,c=0)=>{
        let sum=0;
        for(let n=0;n<5;n++) sum+=data[20*y+4*n+c];
        return sum/5;
      };
      let lash=100;
      while(lash<140 && !(avg(lash,1)<86 && avg(lash+1,1)<86 && avg(lash+4,1)<86 && avg(lash,2)<132)) lash++;
      let best=-Infinity,brow=0;
      for(let y=54;y<Math.min(112,lash-9);y++) {
        const contrast=Math.min(avg(y-6),avg(y+6))-avg(y);
        const score=contrast+.4*(avg(y,2)-avg(y));
        if (score>best) {best=score;brow=y;}
      }
      return [brow,lash];
    }
    function eyes(){
      return [80,211].map(x=>({lines:rows(x),rgb:ctx.getImageData(x-4,108,39,52).data}));
    }
    function frontView(state) {
      draw(state);
      ctx.clearRect(0,0,300,300);
      ctx.drawImage(canvas,730,338,360,360,0,0,300,300);
    }
    // Sample the outer corner, arch and inner corner in a 300 px crop.
    // The reference is a three-quarter view. Average left and right after
    // levelling, and skip the far corner where the fringe hides the ink.
    function lidProfile() {
      const data=ctx.getImageData(0,0,300,300).data;
      return [64,72,80,90,98,104].map(x=>{
        const upper=[],lower=[];
        for(const column of [x,299-x]) {
          const channel=(y,c)=>data[4*(y*300+column)+c];
          let top=0,bottom=0;
          for(let y=99;y<169;y++) {
            const r=channel(y,0),g=channel(y,1),b=channel(y,2);
            if(!top && g<84 && b<124 && channel(y+1,1)<94 &&
               channel(y+4,1)<94 && channel(y+4,2)<145) top=y;
            // The white or blue surface below the upper lash ends at the rim.
            if(top && ((b>r+14 && b>g+6) || (r>215 && g>213 && b>=r-4))) bottom=y;
          }
          if(top) upper.push(top);
          if(bottom>top+8 && bottom<168) lower.push(bottom);
        }
        const mean=values=>values.length?values.reduce((a,b)=>a+b)/values.length:null;
        return {upper:mean(upper),lower:mean(lower)};
      });
    }
    const shapeErrors={upper:[],lower:[]};
    const differences=[], mirror=[],eyeErrors=[],restErrors=[];
    function rgbError(a,b) {
      let sum=0;
      for(let i=0;i<a.length;i++) if(i%4!==3) sum+=Math.abs(a[i]-b[i]);
      return sum*4/(3*a.length);
    }
    const axis={},winkTests=[];
    function centre(x,y,width,height,match) {
      const data=ctx.getImageData(x,y,width,height).data;
      let sumX=0,sumY=0,count=0;
      for(let i=0;i<data.length;i+=4) {
        if(!match(data[i],data[i+1],data[i+2])) continue;
        count++;
        sumX+=x+((i/4)%width)+.5;
        sumY+=y+Math.floor(i/(width*4))+.5;
      }
      if(!count) throw Error("Missing landmark at "+[x,y]);
      return [sumX/count,sumY/count].map(n=>+n.toFixed(2));
    }
    let seam=0, scans=0;
    for(const name of sceneNames) {
      const ref=new Image();
      ref.src="/cha_"+name+".png";
      await ref.decode();
      ctx.clearRect(0,0,300,300);
      ctx.save(); ctx.translate(135,178);ctx.rotate(.314);ctx.scale(.82,.82);
      ctx.drawImage(ref,-842,-465);ctx.restore();
      const original=eyes();
      // Score the actual resting expression separately from the forced
      // centred gaze used below for geometry and reflection checks.
      const lips=()=>ctx.getImageData(110,184,80,64).data;
      const refLips=lips(),refLids=lidProfile();
      const resting=new Temper(0,{idle:false,gaze:false});
      // The original open smile remains available as bright.
      resting.setPortrait(name==="normal"?"bright":name,0,true);
      for(let i=0;i<150;i++) resting.frame(i*1000/60);
      frontView(resting.frame(2500));
      for(const [i,lid] of lidProfile().entries()) {
        for(const key of ["upper","lower"]) {
          if(key==="lower" && name==="smile") continue;
          if(lid[key]!=null && refLids[i][key]!=null)
            shapeErrors[key].push(Math.abs(lid[key]-refLids[i][key]));
        }
      }
      const eyesMAE=eyes().reduce((n,e,i)=>n+rgbError(e.rgb,original[i].rgb),0)/2;
      restErrors.push({name,eyes:eyesMAE,lips:rgbError(lips(),refLips)});
      if(name==="smile") {
        // Check the actual composited ink. A blink weight alone cannot
        // detect a missing crease, transparent lashes or a fading pupil.
        const patches=()=>[58,186].map(x=>ctx.getImageData(x,114,56,43).data);
        const closed=patches();
        const normal=new Temper(0,{idle:false,gaze:false});
        normal.setPortrait("normal",0,true);
        frontView(normal.frame(0));
        const opened=patches();
        for(const [side,expression] of ["winkLeft","winkRight"].entries()) {
          const model=new Temper(0,{idle:false,gaze:false});
          model.perform({expression},0);
          for(let t=0;t<280;t+=10) model.frame(t);
          frontView(model.frame(280));
          const live=patches();
          let crease=0,blue=0;
          for(let j=0;j<live[side].length;j+=4) {
            const [r,g,b]=live[side].subarray(j,j+3);
            if(j<56*11*4 && r-g>50 && r-b>50 && r>180) crease++;
            if(b-r>65 && b>150) blue++;
          }
          winkTests.push({expression,crease,blue,
            closed:+rgbError(live[side],closed[side]).toFixed(2),
            open:+rgbError(live[1-side],opened[1-side]).toFixed(2)});
        }
      }
      const modelPose=new Temper(0,{idle:false,gaze:false});
      modelPose.setPortrait(name==="normal"?"bright":name,0,true);
      modelPose.perform({pose:"upright",durationMs:5000},0);
      for(let i=0;i<150;i++) modelPose.frame(i*1000/60);
      const state=modelPose.frame(2500);
      frontView(state);
      const live=eyes();
      // The source is a three-quarter drawing. A frontal rig should
      // match its mean height, without reproducing its lateral tilt.
      const [upper,lower]=original[0].lines.map((v,k)=>(v+original[1].lines[k])/2);
      live.forEach(({lines,rgb},i)=>{
        const brow=lines[0]-upper, lash=lines[1]-lower;
        differences.push({name,side:i,brow,lash,gap:lash-brow,mae:+rgbError(rgb,original[i].rgb).toFixed(1)});
      });
      // Test both sides at mirrored positions. Side glances deliberately
      // move both pupils in one direction, so compare the lid heights only.
      const left=rows(82),right=rows(217);
      mirror.push(Math.abs(left[0]-right[0]),Math.abs(left[1]-right[1]));
      // Compare the two independent live eye meshes under the same
      // gaze. Never require a frontal pupil to match a tilted bitmap.
      if(!state.weights.glance) {
        const strip=ctx.getImageData(68,108,164,52).data;
        let error=0;
        for(let y=0;y<52;y++) for(let x=0;x<39;x++) for(let k=0;k<3;k++) {
          error+=Math.abs(strip[(y*164+x)*4+k]-strip[(y*164+163-x)*4+k]);
        }
        eyeErrors.push(+(error/(52*39*3)).toFixed(2));
      }
      if(name!=="normal") continue;
      const pupil=(r,g,b)=>r<65 && g<62 && b<120;
      axis.left=centre(80,135,16,15,pupil);
      axis.right=centre(204,135,16,15,pupil);
      axis.nose=centre(132,157,36,21,(r,g,b)=>r>248 && g>244 && b>240);
      axis.mouth=centre(108,196,84,45,(r,g,b)=>r-g>55 && r-b>45);
      axis.chin=centre(131,271,38,10,(r,g,b)=>r>238 && g>205 && b>192);
      for(const drift of [-.7,0,.7]) for(let j=0;j<=10;j++) {
        Object.assign(state.weights,{blinkL:j/20,blinkR:j/20,halfL:j/10,halfR:j/10,lookX1:drift,lookY1:-drift});
        frontView(state);
        // No warm skin pixels sandwiched between the dark upper lash
        // and blue iris, even while the lid is moving or looking down.
        for(const center of [88,212]) {
          const pixels=ctx.getImageData(center-8,108,16,48).data;
          for(let x=0;x<16;x++) {
            let lash=false, gap=false;
            for(let y=0;y<48;y++) {
              const k=4*(y*16+x), r=pixels[k], g=pixels[k+1], b=pixels[k+2];
              if (r<95 && g<80 && b<115) lash=true;
              if (lash && r>195 && r-g>13 && r-b>15) gap=true;
              if (lash && b-r>60 && b>140) {
                scans++;
                if (gap) seam++;
                break;
              }
            }
          }
        }
      }
    }
    const meanRGB=+(differences.reduce((sum,d)=>sum+d.mae,0)/differences.length).toFixed(2);
    const worst=key=>Math.max(...differences.map(d=>Math.abs(d[key])));
    const average=key=>+(restErrors.reduce((n,row)=>n+row[key],0)/restErrors.length).toFixed(2);
    const natural={count:restErrors.length,eyes:average("eyes"),lips:average("lips")};
    const contours=Object.fromEntries(Object.entries(shapeErrors).map(([key,errors])=>
      [key,{samples:errors.length,mae:+(errors.reduce((a,b)=>a+b,0)/errors.length).toFixed(2)}]));
    const facial={contours,natural,axis,winkTests,mirror:Math.max(...mirror),meanRGB,seam,scans,brow:worst("brow"),lash:worst("lash"),gap:worst("gap"),mae:worst("mae"),
      eyeErrors};
    const pixels=new Uint8Array(360*265*4);
    const sheet=document.createElement("canvas");
    sheet.width=1620;sheet.height=1320;
    const c=sheet.getContext("2d");
    c.fillStyle="#182d50"; c.fillRect(0,0,sheet.width,sheet.height);
    const pose=new Temper(0,{gaze:true,idle:true});
    let frames=0, holes=0, first;
    function render(state,label) {
      draw(state);frames++;
      // Below the jaw the hair, nape and shoulders should overlap in every pose.
      gl.readPixels(706,canvas.height-825,360,265,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      for(let i=3;i<pixels.length;i+=4) if(pixels[i]<250) {
        holes++;
        first ||= [label,706+((i>>2)%360),724-Math.floor(i/1440),pixels[i]];
      }
    }
    function cell(index) {
      c.drawImage(canvas,416,54,972,792,540*(index%3),440*Math.floor(index/3),540,440);
    }
    const keys=[0,925,1900,2750,3525,4490,5275,6300,7375];
    for(let now=0;now<=7650;now+=5) {
      if (now===1950) pose.aim(1,.95,now);
      if (now===2680) pose.say("A",330,now);
      if (now===3130) pose.aim(-1,-.9,now);
      if (now===3370) pose.say("I",330,now);
      if (now===3910) pose.aim(.84,-1,now);
      if (now===4350) pose.say("U",330,now);
      if (now===4625) pose.aim(-.86,1,now);
      if (now===5100) pose.say("E",330,now);
      if (now===5410) pose.aim(0,0,now);
      if (now===6030) pose.say("O",470,now);
      if (now===6810) pose.begin("hair",760,211,now);
      if (now>=6830 && now<=7370 && now%20===0)pose.move(760,211+(now-6810)*.24,now);
      const state=pose.frame(now);
      const index=keys.indexOf(now);
      if (index>=0 || now%50===0) render(state,now);
      if(index>=0) cell(index);
    }
    for(const roll of [-.32,-.16,0,.18]) for(const yaw of [-1,0,1]) for(const pitch of [-1,0,1]) {
      const state=pose.frame(7670);
      Object.assign(state,{roll,drapeRoll:roll,yaw,pitch});
      for(const key of ["A","I","U","E","O","shutR","frown"]) {
        state.weights={["turn"+yaw+","+pitch]:1,[key]:1};
        state.tuftX=yaw*180;state.tuftY=pitch*95;state.puff=key==="frown"?1:0;
        render(state,[roll,yaw,pitch,key]);
      }
    }
    const actor=new Temper(0,{idle:true,gaze:true});
    const actions=[["smile","tilt"],["delighted","nod"],["surprised","lookLeft"],
      ["winkLeft","lookRight"],["pout","shake"],["winkRight","upright"]];
    for(let i=0;i<120+actions.length*150;i++) {
      const now=i*1000/60;
      if (i>=120 && (i-120)%150===0) {
        const [expression,pose]=actions[(i-120)/150];
        if (!actor.perform({expression,pose},now)) throw Error("Invalid test gesture");
      }
      const state=actor.frame(now);
      if (i>=120 && i%4===0) {
        render(state,"actor "+i);
        measure(state);
      }
    }
    const scenes=new Temper(0,{idle:false,gaze:false});
    let t=2200;
    for (const [index,name] of sceneNames.entries()) {
      if (!scenes.setPortrait(name,t)) throw Error("Missing face "+name);
      for(let j=0;j<30;j++,t+=1000/60) {
        if(j===9 && index%3===1) { scenes.begin(index%2?"R":"L",0,0,t); scenes.end(); }
        render(scenes.frame(t),name);
      }
    }
    return {roots,facial,frames,holes,first,tabs,gaps,tips,stray,front,tilt,left,right,minConnected,lowest,maxStep,release,presses,error:gl.getError(),url:sheet.toDataURL()};
  },pkg.manifest.characters.map(file=>file.slice(4,-4)));
  const {url,...stats}=report;
  if(out)writeFileSync(join(out,"poses.png"),Buffer.from(url.split(",")[1],"base64"));
  console.log(browser.version(),stats,stats.facial.contours,stats.facial.axis,stats.facial.winkTests);
  assert.deepEqual(errors,[]);
  assert.equal(stats.error,0);
  const {facial}=stats;
  assert.equal(facial.natural.count,15);
  const {upper,lower}=facial.contours;
  assert.ok(upper.samples>=84 && lower.samples>=75,"visible eye contours");
  assert.ok(upper.mae<2 && lower.mae<3,"lid curvature and corner height");
  // The previous rig scored 56.62 / 10.03 on these registered RGB patches.
  assert.ok(facial.natural.eyes<45 && facial.natural.lips<8,"resting expression drift");
  assert.equal(facial.winkTests.length,2);
  for(const wink of facial.winkTests) {
    assert.ok(wink.crease>25 && wink.blue===0,"missing eyelid crease or visible iris in "+wink.expression);
    assert.ok(wink.closed<5 && wink.open<5,"wink must match smile and normal eye materials");
  }
  assert.ok(facial.scans>950,"enough lash-to-iris columns to judge continuity");
  assert.equal(facial.seam,0,"no exposed skin between upper lashes and irises");
  assert.ok(facial.gap<=3 && facial.brow<=3 && facial.lash<=2,"original brow and lid placement");
  // Keep reporting raw error relative to the artwork. Its off-axis
  // eye positions are intentionally different from the frontal rig.
  assert.ok(facial.mae<80 && facial.meanRGB<55,"eye colour drift from the source drawing");
  assert.ok(facial.eyeErrors.length>=13 && Math.max(...facial.eyeErrors)<20 &&
    facial.eyeErrors.reduce((n,e)=>n+e,0)/facial.eyeErrors.length<11,
    "matching left and right eye shapes and colours in front view");
  assert.ok(facial.mirror<=2,"paired lid and brow heights");
  const {left,right,nose,mouth,chin}=facial.axis;
  assert.ok(Math.abs(left[1]-right[1])<1,"level pupils");
  assert.ok(left[0]<96 && right[0]>204,"preserve interocular distance");
  for(const x of [(left[0]+right[0])/2,nose[0],mouth[0],chin[0]]) {
    assert.ok(Math.abs(x-150)<1,"frontal features centred on the chin");
  }
  assert.equal(stats.holes,0);
  assert.deepEqual(stats.tabs,[0,0]);
  assert.deepEqual(stats.roots.missed,[0,0],"both fins must tuck under the front hair");
  assert.equal(stats.gaps,0);
  assert.ok(stats.tips.every(n=>n>500));
  assert.equal(stats.stray,0);
  assert.ok(stats.minConnected>.95,"both hanging locks should be continuous with the crown");
  const {front,tilt}=stats;
  assert.ok(Math.abs(front.centers[0]+front.centers[1]-1820)<24,"balanced upright hair");
  assert.ok(Math.abs(front.bottom[0]-front.bottom[1])<18,"tips rest at similar heights");
  assert.ok(stats.maxStep<=6 && stats.release.every((x,i)=>Math.abs(x-front.centers[i])<=2),"smooth return to rest");
  for (const key of [front,tilt,stats.left,stats.right]) {
    assert.ok(key.shoulder.every(n=>n>500),"both locks stay inside the shoulder line");
    const [l,r]=key.centers;
    assert.ok(l>=740 && l<=835 && r>=990 && r<=1095,"tips fall near the neck and straps");
  }
  assert.ok(tilt.shoulder[0]>tilt.shoulder[1],"lower lock rests farther onto the shoulder");
  assert.ok(stats.tilt.bottom[0]-stats.front.bottom[0]>22 && stats.front.bottom[1]-stats.tilt.bottom[1]>16,
    "tilt carries the two locks in opposite vertical directions");
  assert.ok(stats.left.bottom[0]>stats.right.bottom[0] && stats.left.bottom[1]<stats.right.bottom[1],
    "the shoulder ends follow yaw even with the neck held upright");
  assert.ok(stats.lowest<850,"no clipping at the lower edge");
} finally { await browser.close(); }
