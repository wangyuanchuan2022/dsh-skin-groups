const clamp=(n,lo=-1,hi=1)=>Math.max(lo,Math.min(n,hi));
const smooth=n=>{ const t=clamp(n,0,1); return t*t*(3-2*t); };
const ease=(a,b,rate,dt)=>a+(b-a)*(1-Math.exp(-rate*dt));
const pulse=(t,attack,hold,end,from=0)=>(from+(1-from)*smooth(t/attack))*smooth((end-t)/(end-hold));

// Keys match the original skin's cha_*.png layers. Aperture and width
// use the same portrait pixels as the articulated mouth.
// Stable tile order shared by the renderer and the offline atlas packer.
export const portraitKeys=["normal","smile","confident","mischievous_smile","greedy",
  "shy","flustered","pouting","puzzled","shock","buffering","sleepy",
  "intense_disgust","surprised","Yandere_mock_disgust"];
const restingFace={smile:0,squint:0,pout:0,brow:0,wide:0,iris:1,blush:0,shade:0,star:0,
  width:24,height:0,lift:4,round:0,teeth:0,glance:0,daze:0,slant:0,lookY:0,roll:0};
const faces={
  normal:{width:32,height:36,lift:1,teeth:.88},
  smile:{smile:1,squint:1,brow:.5,width:29,lift:6,blush:.4,roll:-.026},
  confident:{smile:.35,brow:-.25,width:30,lift:3,lookY:.13,roll:.036},
  mischievous_smile:{smile:.76,squint:.18,brow:-1,slant:-.8,width:31,height:32,lift:2,teeth:.8,roll:.055},
  greedy:{smile:.94,wide:.18,star:1,blush:1.6,width:35,height:43,lift:1,teeth:.88,lookY:.15},
  shy:{smile:.68,squint:.15,brow:.75,slant:.52,blush:1.8,width:30,height:31,teeth:.8,glance:-.22,lookY:-.22,roll:-.058},
  flustered:{wide:.07,brow:1,slant:.94,blush:1.6,width:26,height:28,lift:-5,teeth:.45,glance:-.9,roll:.043},
  pouting:{pout:1,squint:.13,brow:.75,slant:.7,blush:1.1,width:11,lift:.7,roll:.028},
  puzzled:{brow:.83,slant:.75,width:17,height:18,lift:-2,round:.56,roll:-.108},
  surprised:{wide:.18,brow:.42,width:11,height:16,lift:0,round:.86},
  shock:{wide:.24,iris:.5,brow:1,width:24,height:49,lift:0,round:1},
  buffering:{iris:.92,daze:1,width:10,height:14,lift:0,round:.95},
  sleepy:{squint:.47,brow:-.15,width:16,height:13,lift:-2,round:.54,lookY:-.18,roll:-.07},
  intense_disgust:{squint:.51,shade:.95,brow:-.98,slant:-1,width:28,height:14,lift:-6,teeth:.84,lookY:-.2},
  Yandere_mock_disgust:{smile:.82,squint:.66,brow:.85,slant:1,shade:.58,blush:1.9,width:30,height:31,teeth:.75,roll:-.062},
  delighted:{smile:1,squint:1,brow:.66,blush:.65,width:31,height:21,lift:6,teeth:.45},
  winkLeft:{smile:.6,brow:.35},winkRight:{smile:.6,brow:.35},
  pout:{pout:1,squint:.34,brow:-.75,blush:.88,width:12,lift:-3},
  neutral:{}
};
export const expressions=Object.keys(faces);
// Sparse weights keep the two phases independent, including when a cue
// is interrupted. The resting smile borrows the confident portrait's lips.
const drawings={delighted:"smile",winkLeft:"normal",winkRight:"normal",pout:"pouting",neutral:"normal"};
for (const name of expressions) {
  const i=portraitKeys.indexOf(drawings[name]||name);
  faces[name]={...restingFace,...faces[name],["eye"+i]:1};
  if (!drawings[name]) faces[name]["lip"+i]=1;
}
restingFace.eye0=restingFace.lip2=1;
// Eyes lead the lips. Blush and shadow settle last. Interruption samples
// the current value of each channel, even halfway through a reaction.
function blendFace(from,to,t) {
  if (t<=0 || from===to) return from;
  if (t>=1) return to;
  const out={};
  const eyes=1-(1-t)*(1-t), lips=t*t*(2-t);
  for (const k of new Set([...Object.keys(from),...Object.keys(to)])) {
    let phase=t;
    if (k==="wide" || k==="iris" || k==="squint" || k==="glance" || k==="lookY" || k==="slant" || k==="brow") phase=eyes;
    if (k==="height" || k==="lift" || k==="teeth" || k==="round" || k==="width") phase=lips;
    if (k==="blush" || k==="shade") phase=t*t;
    if (k.startsWith("eye")) phase=eyes;
    if (k.startsWith("lip")) phase=lips;
    const a=from[k]||0, b=to[k]||0;
    out[k]=a+phase*(b-a);
  }
  return out;
}
export const poses=["tilt","nod","shake","lookLeft","lookRight","upright"];
export function actingCue({expression,pose,durationMs=1800}) {
  if ((expression===undefined && pose===undefined) ||
      (expression!==undefined && !expressions.includes(expression)) ||
      (pose!==undefined && !poses.includes(pose)) ||
      !Number.isInteger(durationMs) || durationMs<600 || durationMs>5000) return null;
  return {expression,pose,durationMs};
}

// Repeated contact continues from the pressure already on that cheek.
class Cheek {
  at=-Infinity;
  from=0;
  pressure(now) { return pulse(now-this.at,96,218,501,this.from); }
  press(now) {
    this.from=this.pressure(now);
    this.at=now;
  }
}

export class Spring {
  value=0;
  speed=0;
  step(target,dt,rate,damping) {
    if (!dt) return this.value;
    // Under-damped oscillator with an analytic step, independent of display refresh.
    const a=damping*rate, w=rate*Math.sqrt(1-damping*damping);
    const x=this.value-target, b=(this.speed+a*x)/w;
    const decay=Math.exp(-a*dt), c=Math.cos(w*dt), s=Math.sin(w*dt);
    this.value=target+decay*(x*c+b*s);
    this.speed=decay*((b*w-a*x)*c-(x*w+a*b)*s);
    return this.value;
  }
}

export class Temper {
  constructor(now, {idle,gaze}) {
    this.start=now;
    this.last=now;
    this.idle=idle;
    this.gaze=gaze;
    this.lastMove=now;
    this.lastTouch=this.protect=this.rough=this.lastClosure=-Infinity;
    this.cheeks={L:new Cheek(),R:new Cheek()};
    this.guardFrom=this.roughFrom=0;
    this.ignoreUntil=this.memoryUntil=-Infinity;
    this.avert=1;
    this.friction=-Infinity;
    this.pleasure=this.irritation=this.calm=0;
    this.roll=-.314;
    this.headX=this.headY=this.eyeX=this.eyeY=this.targetX=this.targetY=0;
    this.x=this.y=this.lean=0;
    this.springs={tuftX:new Spring(),tuftY:new Spring(),fin:new Spring(),fringe:new Spring(),
      leftCurl:new Spring(),rightCurl:new Spring()};
    this.neck=new Spring();
    this.neck.value=this.roll;
    this.drape=new Spring();
    this.drape.value=this.roll;
    this.turnX=new Spring();
    this.turnY=new Spring();
    this.tiltAt=this.blinkAt=-Infinity;
    this.tiltWeight=this.tiltFrom=0;
    this.faceFrom=this.faceTarget=restingFace;
    this.faceAt=-Infinity;
    this.vowels={A:0,I:0,U:0,E:0,O:0};
    this.targets={...this.vowels};
    this.brow=this.browMotion=0;
    this.articulated=this.until=now;
  }

  // Keep the same head, springs and active phoneme on a scene change.
  setPortrait(name,now,initial=false) {
    if (!Object.hasOwn(faces,name)) return false;
    const target=faces[name];
    if (target===this.faceTarget) return true;
    this.faceFrom=this.portrait(now);
    this.faceTarget=target;
    this.faceAt=initial?-Infinity:now;
    return true;
  }

  portrait(now) {
    const to=this.faceTarget===restingFace ? blendFace(faces.normal,restingFace,
      smooth(((now-this.start)/1000-.46)/.83)) : this.faceTarget;
    return blendFace(this.faceFrom,to,smooth((now-this.faceAt)/340));
  }

  // Temporary model cues do not synthesize pointers or modify touch history.
  perform(cue,now) {
    const action=actingCue(cue);
    if (!action) return false;
    // A new cue can redirect a gesture partway through its release.
    this.action={...action,start:now,from:this.acting(now) || {face:this.portrait(now)}};
    return true;
  }

  acting(now) {
    const action=this.action;
    if (!action) return null;
    const {start,durationMs,expression,pose,from}=action;
    const elapsed=now-start;
    if (elapsed>=durationMs) { this.action=null; return null; }
    const blend=smooth(elapsed/Math.min(260,durationMs*.30));
    const release=smooth((durationMs-elapsed)/Math.min(400,durationMs*.33));
    const mix=(key,value)=>((from?.[key]||0)*(1-blend)+value*blend)*release;
    const beat=clamp((elapsed-55)/Math.min(pose==="shake"?1350:990,durationMs*.86),0,1);
    const wink=pulse(elapsed,130,310,Math.min(durationMs,530));
    const scene=this.portrait(now);
    return {
      face:blendFace(scene,blendFace(from.face,expression?faces[expression]:scene,blend),release),
      winkL:mix("winkL",expression==="winkRight"?wink:0),
      winkR:mix("winkR",expression==="winkLeft"?wink:0),
      center:mix("center",pose?1:0),
      tilt:mix("tilt",pose==="tilt"?1:0),
      yaw:mix("yaw",pose==="lookLeft" ? -.82 : pose==="lookRight" ? .82 :
        pose==="shake" ? .94*Math.sin(beat*2*Math.PI) : 0),
      pitch:mix("pitch",pose==="nod" ? -.98*Math.sin(beat*Math.PI)**2 : 0)
    };
  }

  tilt(now) {
    if (this.action) this.perform({expression:"neutral",durationMs:600},now);
    // Preserve velocity on a second click, including during the return.
    this.tiltFrom=this.tiltWeight;
    this.tiltAt=now;
  }

  say(vowel,ms,now) {
    if (typeof vowel !== "string" || !Object.hasOwn(this.vowels,vowel)) return false;
    this.articulate(now);
    this.vowel=vowel;
    this.until=now+clamp(Number.isFinite(ms)?ms:440,60,2500);
    return true;
  }

  // Advance the old sound up to its deadline before replacing it. A host
  // may supply more than one sample between two animation frames.
  articulate(now) {
    if (now<=this.articulated) return;
    const blend=(end,rate,vowel)=>{
      if (end<=this.articulated) return;
      // Analytic response of two cascaded low-pass filters. The first one
      // carries the lip velocity through the transition between phonemes.
      const t=rate*(end-this.articulated)/1000, decay=Math.exp(-t);
      for(const k of "AIUEO") {
        const goal=k===vowel?1:0, offset=this.targets[k]-goal;
        this.targets[k]=goal+offset*decay;
        const value=goal+(this.vowels[k]-goal+offset*t)*decay;
        this.vowels[k]=value<.00001?0:value;
      }
      this.articulated=end;
    };
    blend(Math.min(this.until,now),38,now<this.ignoreUntil?null:this.vowel);
    blend(now,27,null);
  }

  guard(now) { return pulse(now-this.protect,110,250,490,this.guardFrom); }
  protest(now) { return pulse(now-this.rough,125,645,1380,this.roughFrom); }

  aim(x,y,now,zone) {
    this.targetX=clamp(x); this.targetY=clamp(y); this.lastMove=now;
    if (zone==="hair" && this.hover!=="hair" && now<this.memoryUntil && now>this.ignoreUntil && !this.drag) {
      this.guardFrom=this.guard(now);
      this.protect=now;
    }
    this.hover=zone;
  }

  annoy(now,amount) {
    this.irritation=Math.max(0,this.irritation-(now-this.lastTouch)/2200)+amount;
    this.lastTouch=now;
    if (this.irritation>=3.7) {
      this.ignoreUntil=now+3400;
      this.avert=-(Math.sign(this.targetX)||1);
      this.memoryUntil=now+9500;
      this.irritation=0;
      this.pleasure=0;
      this.end();
    }
  }

  begin(zone,x,y,now) {
    if (!zone || this.drag || now<this.ignoreUntil) return false;
    if (this.action) this.perform({expression:"neutral",durationMs:600},now);
    this.drag={zone,x,y,lastX:x,lastY:y,time:now,path:0,fast:0,direction:0};
    if (zone==="R" || zone==="L") {
      this.cheeks[zone].press(now);
      this.say("U",200,now);
      this.annoy(now,1);
    } else if (zone==="tuft" || zone==="fin") {
      this.annoy(now,.74);
    }
    return true;
  }

  move(x,y,now) {
    const d=this.drag;
    if (!d) return;
    const dx=x-d.lastX, dy=y-d.lastY, distance=Math.hypot(dx,dy);
    const speed=distance/Math.max(8,now-d.time);
    d.path+=distance; d.time=now; d.lastX=x; d.lastY=y;
    if (d.zone!=="hair" || distance<.3) return;
    if (Math.abs(x-d.x)>465 || Math.abs(y-d.y)>330) { d.cancelled=true; this.end(); return; }
    const direction=Math.sign(dx);
    if (speed>1.05 && Math.abs(dx)>3 && Math.abs(dx)>Math.abs(dy)*.7) {
      if (d.direction && direction!==d.direction && d.fast>23) {
        d.rub=true;
        this.roughFrom=this.protest(now);
        this.rough=now;
        this.memoryUntil=now+8000;
        this.pleasure=0;
        this.springs.fringe.speed=direction*27;
        this.say("E",150,now);
        this.annoy(now,1.23);
        d.fast=0;
      }
      d.fast+=Math.abs(dx); d.direction=direction;
    } else if (speed<.86 && dy>=-1 && now-this.rough>650) {
      d.stroke=true;
      this.friction=now;
      this.pleasure=clamp(this.pleasure+(Math.max(dy,0)+Math.abs(dx)*.34)/108,0,1);
      this.lean=clamp((x-885)/155);
    }
  }

  end() {
    const action=this.drag;
    this.drag=null;
    return action;
  }

  frame(now) {
    const dt=clamp((now-this.last)/1000,0,.06);
    this.last=now;
    const t=(now-this.start)/1000, quiet=now-this.lastMove;
    const ignore=pulse(now-this.ignoreUntil+3400,160,2780,3400);
    const peek=pulse(now-this.ignoreUntil,360,960,1890);
    const curious=this.idle && quiet>4800 && now-this.ignoreUntil>2200 ? pulse((quiet-4800)%11800,370,1000,1900) : 0;
    const attention=this.gaze ? Math.max(smooth((3700-quiet)/750),curious,peek) : 0;
    const guard=this.guard(now), annoyed=this.protest(now);
    const pokeR=this.cheeks.R.pressure(now), pokeL=this.cheeks.L.pressure(now);
    const poke=Math.max(pokeL,pokeR);
    const d=this.drag;
    const held=d?.zone==="hair" && now-this.friction<420;
    if (!held) this.pleasure*=Math.exp(-dt*2.3);
    const content=this.calm=ease(this.calm,this.pleasure,16,dt);
    const cue=this.acting(now);
    const face=cue?.face||this.portrait(now);
    const track=attention*(1-(cue?.center||0));
    const focus=1-(cue?.center||0);
    const attentionScale=1-face.daze;
    const aimX=clamp(this.targetX*track*attentionScale+(cue?.yaw||0)+face.glance*focus)*(1-ignore)+this.avert*ignore;
    const aimY=clamp(this.targetY*track*attentionScale+(cue?.pitch||0)+face.lookY*focus)*(1-ignore)+.34*ignore;
    const elapsed=now-this.tiltAt;
    const enter=smooth((t-.45)/.48);
    const request=this.tiltWeight=(this.tiltFrom+(1-this.tiltFrom)*smooth(elapsed/425))*smooth((1420-elapsed)/540);
    const glance=pulse(elapsed,390,880,1410);
    this.eyeX=ease(this.eyeX,aimX*enter,21,dt);
    this.eyeY=ease(this.eyeY,aimY*enter,19,dt);
    this.headX=this.turnX.step(aimX*(peek ? .18 : .76)*enter*(1-.46*glance),dt,11,.91);
    this.headY=this.turnY.step(aimY*.63*enter+.1*glance,dt,10,.92);
    const resting=this.idle ? -.029+.017*Math.sin(t*1.08)+.024*Math.sin(t*.63) : 0;
    const neutral=resting+face.roll+.069*this.headX+.1*this.lean*content-.064*annoyed;
    const baseRoll=neutral*focus+.065*(cue?.yaw||0);
    const tilt=baseRoll+(-.309-baseRoll)*Math.max(request,cue?.tilt||0);
    const target=-.314+(.314+tilt)*smooth((t-.45)/.61);
    this.roll=clamp(this.neck.step(target,dt,8.9,.82),-.32,.18);
    // Start with hair already settled on the shoulder. Carry its velocity
    // through reversals, including another tilt before the tips settle.
    const drapeRoll=this.drape.step(this.roll,dt,13,.77);
    this.x=ease(this.x,content*this.lean*12+this.headX*4+12*(cue?.yaw||0),7,dt);
    this.y=ease(this.y,annoyed*5+content*4-19*(cue?.pitch||0),10,dt);
    const s=this.springs;
    const tuft=d?.zone==="tuft", fin=d?.zone==="fin";
    const tuftX=s.tuftX.step(tuft?clamp((d.lastX-d.x)/.61,-200,200):0,dt,tuft?34:18,tuft ? .76 : .25);
    const tuftY=s.tuftY.step(tuft?clamp((d.lastY-d.y)/.61,-128,91):0,dt,tuft?32:16,tuft ? .8 : .28);
    const bend=s.fin.step(fin?clamp((d.offset||0)+(d.lastX-d.x)*2.45,-203,203):0,dt,fin?31:13,fin ? .8 : .33);
    const swing=s.fringe.step(clamp(-this.turnX.speed*.082-this.neck.speed*.44),dt,15,.43);
    // Each side trails the temples with a slightly different period.
    const pull=clamp(.55*swing-.10*this.turnX.speed-.50*this.neck.speed);
    const curlLeft=s.leftCurl.step(pull,dt,11,.54);
    const curlRight=s.rightCurl.step(pull,dt,13,.58);
    const weights={};
    const axis=(name,v)=>{if(Math.abs(v)>.001) weights[name+Math.sign(v)]=Math.min(1,Math.abs(v));};
    const u=Math.abs(this.headX), v=Math.abs(this.headY);
    const a=Math.sign(this.headX), b=Math.sign(this.headY);
    if (a) weights["turn"+a+",0"]=u*(1-v);
    if (b) weights["turn0,"+b]=(1-u)*v;
    if (a && b) weights["turn"+a+","+b]=u*v;
    axis("lookX",this.eyeX*.73); axis("lookY",this.eyeY*.58);
    axis("tuft",tuftX/190+swing+(this.idle ? .17*Math.sin(t*2.6):0));
    axis("hair",swing+(this.idle ? .12*Math.sin(1.72*t):0));
    this.articulate(now);
    let talking=0;
    for (const k of "AIUEO") talking+=(weights[k]=this.vowels[k]);
    const quietMouth=Math.max(0,1-talking);
    const pout=Math.max(annoyed,ignore,face.pout);
    const joy=Math.max(content,face.smile*(1-pout));
    weights.frown=pout*quietMouth;
    weights.smile=joy*quietMouth;
    weights.emotion=quietMouth*(1-Math.max(content,annoyed,ignore,poke));
    weights.open=weights.emotion*face.height/43;
    for(const k of ["width","height","lift","round","teeth","iris","wide","blush","star","shade","slant","daze"]) weights[k]=face[k];
    weights.sparkle=face.star*(this.idle ? .5+.5*Math.sin(7.5*t) : .5);
    weights.glance=face.glance;
    const lift=.32*weights.A+.17*weights.E+.29*weights.O-.12*weights.U;
    const response=lift+.78*content-.92*Math.max(annoyed,ignore)+.4*poke+.28*glance;
    this.browMotion=ease(this.browMotion,clamp(response),15,dt);
    this.brow=ease(this.brow,clamp(face.brow+response),15,dt);
    axis("brow",this.brow);
    for (const key in face) if (key.startsWith("eye") || key.startsWith("lip")) weights[key]=face[key];
    weights.browMotion=this.browMotion;
    const squint=.14*weights.I+.075*weights.E;
    const beat=(t*1000+1640)%5110;
    const relaxed=smooth((content-.32)/.50);
    if (Math.max(relaxed,guard,poke)>.12) this.lastClosure=now;
    if (now-this.blinkAt>1800 && now-this.lastClosure>720) {
      if (elapsed>=885 && elapsed<1149) this.blinkAt=this.tiltAt+885;
      else if (this.idle && beat<258) this.blinkAt=now-beat;
    }
    const blink=pulse(now-this.blinkAt,95,119,258);
    for (const side of ["L","R"]) {
      const pressure=side==="R"?pokeR:pokeL;
      const blinkAmount=Math.max(blink,squint,guard*.88,relaxed,Math.max(ignore,annoyed)*(side==="R"?.38:.43),
        cue?.["wink"+side]||0,
        pressure*.98,poke*.085,ignore*.22);
      // The original drawing already contains its own squint.
      weights["blink"+side]=blinkAmount;
      const close=Math.max(blinkAmount,face.squint);
      weights["half"+side]=1-Math.abs(2*close-1);
      weights["shut"+side]=Math.max(0,2*close-1);
    }
    return {weights,yaw:this.headX,pitch:this.headY,roll:this.roll,x:this.x,y:this.y,tuftX,tuftY,puff:Math.max(ignore,face.pout),bend,content,
      pokeR,pokeL,curlLeft,curlRight,drapeRoll};
  }
}

// Invert the neck pivot and current roll. Layout scaling / mirroring is
// resolved before this step by the element's physical bounding rectangle.
export function hitZone(px,py,pose) {
  const a=pose.roll, c=Math.cos(a), s=Math.sin(a);
  const u=px-910-pose.x,v=py-590-pose.y;
  const x=840+(u*c+v*s)/.61-pose.headX*39;
  const y=1056+(-u*s+v*c)/.61+pose.headY*32;
  const inside=(cx,cy,rx,ry)=>((x-cx)/rx)**2+((y-cy)/ry)**2<1;
  if (inside(601,198,259,157) && (y<204 || x<480)) return "tuft";
  if (inside(682,830,84,73)) return "R";
  if (inside(994,830,84,73)) return "L";
  if (inside(837,494,425,334) && (y<640 || x<593 || x>1084)) return "hair";
}
