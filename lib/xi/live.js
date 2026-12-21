import { Temper, hitZone } from "./motion.js";
import { createRenderer, loadHead, portraitHeight } from "./render.js";

// A completed pointer gesture yields one event, independent of pointermove rate.
// Directions are screen-relative (the model's right cheek is on our left).
export function touchAction(d) {
  if (!d || d.cancelled) return;
  const tap=d.path<10;
  if (d.zone==="hair") return tap?"head":d.rub?"rub":d.stroke?"stroke":"brush";
  if (d.zone==="L" || d.zone==="R") return d.zone==="R"?"cheekLeft":"cheekRight";
  if (d.zone==="fin" || d.zone==="tuft") {
    if (tap) return d.zone;
    const dx=d.lastX-d.x;
    return d.zone+(Math.abs(dx)<10?"Pull":dx<0?"Left":"Right");
  }
}

// Use the same contain box as the PNG even when max-width limits its height.
const cut = 'url("data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1724" height="3105"><path fill="white" d="M0 758H1724V3105H0Z"/></svg>')+'") center bottom / contain no-repeat';

export async function mount(controller, life, signal, fail) {
  const {image, pair, idle, gaze}=life, base=pair.portraitBase;
  if (signal.aborted) return;
  const head=await loadHead(signal);
  if(signal.aborted) { head.close(); return; }
  const anchor=document.createElement("div"), canvas=document.createElement("canvas");
  anchor.className="dshsg-eye-anchor dshsg-xi";
  controller.layoutImage(anchor,base.portraitLayout);
  canvas.setAttribute("aria-hidden","true");
  canvas.style.cssText="position:absolute;left:0;width:100%;height:auto;aspect-ratio:1724/"+portraitHeight+";bottom:0;transform:translateY(-"+(3205-portraitHeight)*100/portraitHeight+"%)";
  anchor.append(canvas);
  pair.append(anchor);
  const tail=controller.tail;
  const scale=()=> {
    const w=Math.min(1724,Math.max(512,Math.ceil(anchor.getBoundingClientRect().width*devicePixelRatio*.66)*2));
    if (canvas.width!==w) { canvas.width=w; canvas.height=Math.round(w*portraitHeight/1724); }
  };
  let raf=0, timer, ownsFin=false, press, lastDraw=0, intro, actingUntil=0;
  const finishIntro=()=>{
    if(!intro) return;
    intro.remove(); intro=null;
    canvas.style.opacity=canvas.style.mixBlendMode="";
  };
  const events={capture:true,passive:true,signal};
  const resize=new ResizeObserver(()=>{scale(); lastDraw=-Infinity; wake();});
  signal.addEventListener("abort",()=>{
    cancelAnimationFrame(raf); clearTimeout(timer);
    resize.disconnect();
    finishIntro();
    life.perform=life.tilt=life.say=life.change=null;
    anchor.remove();
    base.style.mask=life.image.style.mask=pair.style.translate="";
    if(tail) {tail.anchor.style.mask=""; tail.release();}
    canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
  },{once:true});
  scale();
  let draw;
  try { draw=createRenderer(canvas,base,head); }
  finally { head.close(); }
  canvas.addEventListener("webglcontextlost",()=>fail(Error("WebGL context lost")),{signal});
  const now=performance.now(), pose=new Temper(now,{idle,gaze});
  pose.setPortrait(life.face||"normal",now,true);
  // Returning from a static expression should not consume a short cue
  // by replaying the cold-start tilt.
  if (controller.sceneCommand?.acting) {
    pose.start=now-1900;
    pose.roll=pose.neck.value=pose.drape.value=0;
  }
  const local=e=>{
    const r=canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return [(e.clientX-r.left)*1724/r.width,(e.clientY-r.top)*portraitHeight/r.height-100];
  };
  const end=e=>{
    if (e.type==="blur" && e.target!==window) return;
    if (!press || (e.pointerId!=null && e.pointerId!==press.id)) return;
    const action=pose.end();
    // Annoyance ends the local drag immediately. Preserve the final contact
    // but never count an aborted pointer or a synthetic tilt.
    const kind=e.type==="pointerup" && touchAction(action||press.gesture);
    if(kind) controller.recordTouch?.(kind,press.sessionId);
    if(kind==="head" && performance.now()>=pose.ignoreUntil) {
      pose.say("A",260,performance.now());
      pose.annoy(performance.now(),.86);
    }
    if(action?.zone==="fin" && action.path<9) pose.springs.fin.speed=1270;
    press=null;
    wake();
  };
  function wake() {
    if (signal.aborted || raf) return;
    clearTimeout(timer);
    raf=requestAnimationFrame(frame);
  }
  function frame(time) {
    raf=0;
    if (signal.aborted) return;
    try {
      const state=pose.frame(time);
      if (!Number.isFinite(state.roll+state.x+state.y)) throw Error('Invalid head transform');
      if (ownsFin) {
        const spring=pose.springs.fin;
        if (pose.drag?.zone!=="fin" && Math.abs(state.bend)<.3 && Math.abs(spring.speed)<4) {
          ownsFin=false; tail.release();
        } else tail.bend(state.bend);
      }
      const shift=state.content*pose.lean*6;
      pair.style.translate=Math.abs(shift)>.02 ? shift+"px 0" : "";
      const age=time-now;
      if (intro) {
        const progress=Math.max(0,Math.min(1,age/160));
        const opacity=progress*progress*(3-2*progress);
        canvas.style.opacity=opacity;
        intro.style.opacity=1-opacity;
        if(progress>=1) finishIntro();
      }
      const active=press || ownsFin || pose.action || time<actingUntil || age<2500 || time-pose.faceAt<900 || time-pose.tiltAt<2550 || time<pose.until+570 ||
        (gaze && time-pose.lastMove<4200) || time-pose.lastTouch<2100 || time<pose.ignoreUntil+2300 ||
        time-pose.rough<1850 || Math.abs(state.tuftX)+Math.abs(state.tuftY)>.1 ||
        Math.max(Math.abs(state.curlLeft),Math.abs(state.curlRight))>.008 ||
        Math.abs(pose.springs.tuftX.speed)+Math.abs(pose.springs.tuftY.speed)>2 || state.content>.002;
      // Draw idle motion at a lower rate but keep blink and touch at display speed.
      const moving=active || time-pose.blinkAt<270;
      if (moving || time-lastDraw>29) {
        draw(state);
        lastDraw=time;
      }
      if (moving) wake();
      else if (idle) timer=setTimeout(wake,Math.max(0,28-(performance.now()-lastDraw)));
    } catch(error) { fail(error); }
  }
  draw(pose.frame(now));
  // Fade two *complete* upper portraits with additive premultiplied alpha.
  // Thus neither the old eyes nor a headless body show through the transition.
  intro=document.createElement("canvas");
  intro.width=canvas.width; intro.height=canvas.height;
  intro.setAttribute("aria-hidden","true");
  intro.style.cssText=canvas.style.cssText;
  const first=intro.getContext("2d");
  first.scale(canvas.width/1724,canvas.height/portraitHeight);
  first.beginPath(); first.rect(0,0,1724,858); first.clip();
  first.drawImage(base,0,100);
  first.drawImage(image,0,100);
  anchor.style.isolation="isolate";
  anchor.append(intro);
  canvas.style.opacity="0";
  intro.style.mixBlendMode="plus-lighter";
  base.style.mask=image.style.mask=cut;
  if(tail) tail.anchor.style.mask=cut;
  resize.observe(anchor);
  document.addEventListener("selectstart",e=>{
    if (press) e.preventDefault();
  },{capture:true,signal});
  window.addEventListener("pointerdown",e=>{
    life.consumed=false;
    if (!e.isPrimary || e.button!==0 || press || !controller.canTouchPortrait(e)) return;
    const point=local(e);
    if (!point) return;
    const [x,y]=point;
    const zone=tail?.hit(e.clientX,e.clientY) ? "fin" : hitZone(x,y,pose);
    if (!zone) return;
    life.consumed=true;
    if (!pose.begin(zone,x,y,performance.now())) return;
    if (zone==="fin" && pose.drag) {
      pose.springs.fin.value=tail.hold();
      pose.drag.offset=pose.springs.fin.value;
      ownsFin=true;
    }
    press={id:e.pointerId,gesture:pose.drag||{zone,path:0},sessionId:controller.sessionId?.()};
    wake();
  },events);
  window.addEventListener("pointermove",e=>{
    if (!e.isPrimary || (press && e.pointerId!==press.id) || (!press && !gaze)) return;
    const point=local(e);
    if (!point) return;
    const t=performance.now(), [x,y]=point;
    const dx=x-890,dy=420-y, length=Math.hypot(dx,dy,450);
    pose.aim(dx/length,dy/length,t,hitZone(x,y,pose));
    if (press) {
      if (!e.buttons) end(e);
      else pose.move(x,y,t);
    }
    wake();
  },events);
  for (const event of ["pointercancel","pointerup","blur","lostpointercapture"]) window.addEventListener(event,end,events);
  window.addEventListener("pointerout",e=>{
    if (e.relatedTarget || !e.isPrimary) return;
    end(e);
    pose.aim(0,0,performance.now());
    wake();
  },events);
  window.addEventListener("dshsg:viseme",event=>{
    if (pose.say(event.detail?.vowel,event.detail?.duration,performance.now())) wake();
  },events);
  life.change=(next,name)=>{
    if (signal.aborted || !pose.setPortrait(name,performance.now())) return false;
    life.image.style.mask="";
    life.image=next;
    life.face=name;
    next.style.mask=cut;
    wake();
    return true;
  };
  life.perform=cue=>{
    const now=performance.now();
    if (signal.aborted || document.hidden || !pose.perform(cue,now)) return false;
    actingUntil=now+pose.action.durationMs+1100;
    wake();
    return true;
  };
  life.resetAction=()=>{pose.action=null;actingUntil=0;wake();};
  life.tilt=()=>{pose.tilt(performance.now());wake();};
  life.say=(vowel,duration)=>{if(pose.say(vowel,duration,performance.now())) wake();};
  wake();
}
