// The shoulder socket and pointer coordinates use the original 1724 x 3105 drawing.
// Only the upper 862 rows are animated. The rest stays in the existing portrait / tail layers.
const vertex = `#version 300 es
layout(location=0) in vec2 point;
layout(location=1) in vec2 uv;
layout(location=2) in vec2 rest;
out vec2 local;
uniform int part;
uniform vec4 pose;
uniform vec4 touch;
uniform vec2 turn;
uniform float smile;
out vec2 tex;
out float opacity;
void main() {
  tex=uv;
  local=.61*(rest-vec2(840.,893.));
  opacity=1.;
  vec2 p=point;
  if(part>=0){
    vec2 d=p-vec2(840.,1056.);
    float roll=pose.x;
    if(part==0) {
      roll*=1.-smoothstep(620.,1190.,p.y);
      opacity=1.-smoothstep(1050.,1270.,p.y);
    }
    if(part==33) {
      float weight=smoothstep(0.,360.,length(p-vec2(784.,210.)));
      d+=touch.xy*weight;
    }
    if(part==6 || part==7 || part==8) {
      float side=sign(d.x);
      float pressure=side<0.?touch.z:touch.w;
      float t=length((abs(d)-vec2(190.,220.))/vec2(95.,76.));
      d.y-=4.5*smile*(1.-smoothstep(.15,1.4,t));
      d.x+=side*(pose.w*18.-pressure*19.)*(1.-smoothstep(.02,1.3,t));
    }
    float c=cos(roll),s=sin(roll);
    p=vec2(910.,590.)+.61*mat2(c,s,-s,c)*d+pose.yz;
    if(part==0) p.x=mix(p.x,904.+d.x*.355,smoothstep(430.,960.,point.y));
    // The original drawing has a shallower crown and ear angle than the
    // eye line. Keep the facial pivot at the neck and roll those parts less.
    float tilt=smoothstep(0.,.314,-pose.x);
    if(part==2 || part==3) {
      float leaf=smoothstep(145.,396.,abs(p.x-849.));
      p+=tilt*(part==2?vec2(6.+11.*leaf,-16.-14.*leaf):vec2(5.+42.*leaf,26.+55.*leaf));
    } else if(part==0 || part>=31) {
      float edge=smoothstep(140.,270.,abs(point.x-840.));
      float weight=part>=32?1.:1.-smoothstep(432.+edge*215.,741.+edge*130.,point.y);
      vec2 r=p-vec2(846.,400.);
      float theta=tilt*weight*.175;
      p+=mat2(cos(theta)-1.,sin(theta),-sin(theta),cos(theta)-1.)*r;
      p+=tilt*weight*vec2(18.,part==33?-13.:1.);
      if(part==33) p+=tilt*vec2(3.,6.);
    } else if(part>=15 && part<=30) {
      p+=tilt*vec2(part<22 || part==29?6.:9.,-1.);
    }
  }
  if(part==-2) {
    // The lower knots travel with the original curls. The roots turn with the head.
    vec2 d=p-vec2(910.,590.);
    float w=1.-smoothstep(395.,571.,p.y);
    float c=cos(pose.x),s=sin(pose.x);
    p+=w*(mat2(c,s,-s,c)*d-d+pose.yz+turn*vec2(19.,-13.));
  }
  gl_Position=vec4(p.x/862.-1.,1.-(p.y+100.)/431.,0.,1.);
}`;
const fragment = `#version 300 es
precision highp float;
precision highp int;
uniform int part;
in vec2 local;
in vec2 tex;
in float opacity;
uniform sampler2D layer;
uniform float alpha;
uniform bool gate;
out vec4 color;
// The mouth lives in the face's undeformed coordinates. Its edges share
// both corners even when the mask narrows to a single closed lip.
uniform vec4 lips; // half width, aperture, corner lift, roundness
uniform vec2 expression; // tooth exposure, raised/lowered brow
vec3 mouth(vec3 skin,vec2 p) {
  float w=lips.x,h=lips.y,r=lips.w;
  float pout=max(-expression.y,0.), cat=max(expression.y,0.);
  p.x+=pout*3.;
  p.y+=pout*1.8;
  float x=clamp(p.x/w,-1.,1.), x2=x*x;
  float arch=max(0.,1.-x2);
  float profile=mix(arch,sqrt(arch),.30+.58*r);
  float peak=exp(-x2*16.);
  float top=-lips.z*x2-h*(.078+.21*r)*profile
           +cat*(2.1*arch-4.2*peak)+pout*(1.8*arch-2.5*peak+1.4*x);
  float bottom=top+h*profile;
  float side=abs(p.x)-w;
  float u=p.y-top, l=bottom-p.y;
  float edge=max(side,max(-u,-l));
  // Use a rounded section through the corners for pursed vowels.
  float radius=max(1.,h*.5);
  float oval=(length(vec2(p.x/w,(p.y-h*.23)/radius))-1.)*min(w,radius);
  edge=mix(edge,oval,r*r*smoothstep(6.,17.,h)*.79);
  float aa=clamp(.62*fwidth(edge),.74,2.8);
  float ink=1.-smoothstep(-aa,aa,edge);
  float t=clamp(u/max(h,1.),0.,1.);
  vec3 inside=mix(vec3(.36,.081,.137),vec3(.82,.27,.32),t);
  float tongue=top+h*(.32+.30*x2)+.5;
  vec3 pink=mix(vec3(.995,.56,.59),vec3(1.,.76,.73),smoothstep(.34,.97,t));
  inside=mix(inside,pink,smoothstep(-aa,aa,p.y-tongue));
  float teeth=expression.x*min(5.5,h*.89)*(1.-.7*x2);
  inside=mix(inside,vec3(1.,.973,.962),smoothstep(-aa,aa,teeth-u)*smoothstep(0.,1.4,teeth));
  float rim=1.-smoothstep(-aa,aa,abs(edge)-mix(1.04,.72,smoothstep(0.,7.,h))+.38*x2);
  vec3 result=mix(skin,inside,ink);
  vec3 line=mix(vec3(.53,.235,.25),vec3(.83,.39,.38),t);
  float soft=1.-smoothstep(0.,3.,abs(edge));
  result=mix(result,vec3(.90,.44,.43),soft*.13);
  return mix(result,line,rim*(.94-.30*t));
}

void main() {
  vec4 pixel=texture(layer,tex);
  if(gate && pixel.a<.42) discard;
  if(part==6 && abs(local.x)<46. && abs(local.y-10.)<40.) pixel.rgb=mouth(pixel.rgb,local);
  color=pixel*alpha*opacity;
}`;

// A quadratic patch through the nine authored keys. Rows go from closed
// to open, columns from rounded to spread. All distances are portrait px.
function through(a,b,c,t) {
  return b+.5*t*((c-a)+t*(a+c-2*b));
}

export function mouthShape({A=0,I=0,U=0,E=0,O=0,open=0,smile=0,frown=0,
  brow1=0,"brow-1":low=0}) {
  const rest=Math.max(0,1-A-I-U-E-O-open);
  const pout=Math.min(1,low*1.35), cat=Math.min(1,Math.max(0,(brow1-.18)*1.85));
  const form=Math.min(1,Math.max(-1,.21*A+I-U+.76*E-.83*O+.55*open+
    rest*.32+.42*smile-.72*frown-.36*pout));
  const opening=Math.min(1,A+.245*I+.365*U+.61*E+.82*O+.88*open);
  const v=2*opening-1;
  const width=through(through(14,21,29,form),through(12,26,34,form),through(17,30,36,form),v);
  const height=through(0,through(18,20,14,form),through(41,43,35,form),v);
  const lift=through(through(-1,3.8,7,form),through(-3,1,6,form),through(-8,1,6,form),v);
  return {width,height,lift:lift-(3.4-2.7*opening)*pout,round:Math.max(0,-form),
    teeth:Math.min(1,.71*A+I+.92*E+.36*O+.73*open),curl:cat-pout};
}

function shoulders(base) {
  const body = document.createElement("canvas");
  body.width = 1724;
  body.height = 432;
  const c = body.getContext("2d");
  c.translate(0,-330);
  const fill = (path, colors, x,y,a,b, border) => {
    const g = c.createLinearGradient(x,y,a,b);
    colors.forEach((color,i) => g.addColorStop(i/(colors.length-1),color));
    c.fillStyle = g;
    const curve = new Path2D(path);
    c.fill(curve);
    if (border) { c.strokeStyle = border; c.lineWidth = 1.5; c.stroke(curve); }
  };
  // Continue the indigo underpainting behind the jaw. Leave the dress, gem,
  // collar, both shoulder curls and the whole lower mane in their original UVs.
  fill("M626 581 Q664 480 724 327 L1057 337 Q1092 408 1130 491 L1128 633 L657 672Z",
    ["#384887","#273572","#293779","#313f7e"],600,450,1180,425);
  for (const [edge, a,b] of [
    ["M635 566 Q665 436 707 377 Q669 513 661 581Z",625,672],
    ["M657 582 Q702 474 702 400 Q698 521 680 570Z",655,708],
    ["M752 451 Q780 541 861 578 Q781 555 752 451Z",762,850],
    ["M775 438 Q801 552 828 554 Q794 511 775 438Z",783,837],
    ["M982 423 Q964 546 988 558 Q982 527 982 423Z",965,993],
    ["M1019 424 Q985 520 997 550 Q989 515 1019 424Z",985,1019],
    ["M783 442 Q796 559 836 597 Q800 536 783 442Z",790,836],
    ["M728 423 Q767 537 834 583 Q760 545 728 423Z",737,810],
    ["M766 443 Q750 510 796 556 Q758 514 766 443Z",763,797],
    ["M1001 432 Q962 525 998 561 Q975 512 1001 432Z",971,1005],
    ["M1104 527 Q1095 434 1054 370 Q1119 451 1134 516Z",1085,1124],
    ["M1103 480 L1072 379 Q1111 436 1132 491Z",1098,1130],
    ["M997 589 Q962 534 988 401 Q971 521 997 589Z",972,1010]
  ]) fill(edge,["#1d285f","#334486","#253572"],a,470,b,490);
  fill("M843 456 Q861 536 859 604 L952 624 Q952 556 976 431Z",
    ["#b94b40","#dc796b","#ffae9d","#ffbeaf"],900,499,920,605,"#a9392b");
  // Extend the two unobstructed strips of real back hair up under the ears.
  // The outside edge and the longitudinal highlight both meet the source
  // exactly at the shoulder. Let the inner edge dissolve under the curls.
  function extend(x,y,w,dx,dy,bend) {
    const strip = document.createElement("canvas");
    strip.width=w; strip.height=dy;
    const brush=strip.getContext("2d");
    for(let row=0;row<dy;row++) {
      const t=1-row/dy;
      brush.drawImage(base,x,y+10*Math.sin(t*6)**2,w,1,0,row,w,1);
    }
    const fade=brush.createLinearGradient(0,0,w,0);
    fade.addColorStop(0,dx>0?"#fff":"#fff0");
    fade.addColorStop(.32,"#fff"); fade.addColorStop(.68,"#fff");
    fade.addColorStop(1,dx>0?"#fff0":"#fff");
    brush.globalCompositeOperation="destination-in";
    brush.fillStyle=fade; brush.fillRect(0,0,w,dy);
    for(let row=0;row<dy;row++) {
      const t=1-row/dy;
      c.drawImage(strip,0,row,w,1,x+dx*t+bend*t*t,y-dy+row,w,1);
    }
  }
  extend(616,580,55,96,205,-12);
  extend(1058,491,82,-81,151,6);
  // Feather only the interior of the join. The dress contour stays sharp.
  const garment = document.createElement("canvas");
  garment.width=body.width; garment.height=body.height;
  const g=garment.getContext("2d");
  g.translate(0,-330);
  g.clip(new Path2D("M0 580 H641 Q656 576 681 548 L704 532 Q735 535 786 557 L839 575 L851 581 L873 575 L892 579 L914 579 L944 571 L962 564 L989 557 Q1024 532 1039 471 L1060 444 L1080 463 L1110 489 L1136 491 H1724 V770 H0Z"));
  g.drawImage(base,0,0);
  g.globalCompositeOperation="destination-out";
  const seam=[[630,578,582],[674,552,566],[696,537,557],[744,543,565],[786,554,576],
    [824,572,589],[846,578,587],[855,579,582],[885,578,587],[920,572,583],
    [951,563,583],[969,559,582],[987,549,574],[1010,530,564],[1035,487,536],
    [1062,451,491],[1081,465,491],[1110,486,490],[1125,488,490],[1136,488,490]];
  for(let j=1;j<seam.length;j++) {
    const [u,a,b]=seam[j-1], [v,h,k]=seam[j];
    for(let x=u;x<v;x++){
      const t=(x-u)/(v-u), first=a+(h-a)*t, last=b+(k-b)*t;
      const fade=g.createLinearGradient(0,first,0,last);
      fade.addColorStop(0,"#fff"); fade.addColorStop(1,"#fff0");
      g.fillStyle=fade; g.fillRect(x,330,1,290);
    }
  }
  c.drawImage(garment,0,330);
  return body;
}

function templeLocks() {
  const surface = document.createElement("canvas");
  surface.width = 600;
  surface.height = 270;
  const c = surface.getContext("2d");
  c.translate(-600,-340);
  for (const [path,colors] of [
    ["M688 377 Q679 468 749 516 Q769 535 823 563 C735 545 657 496 688 377Z",["#1b285d","#324a97","#5382e6"]],
    ["M680 399 Q676 497 759 526 Q701 498 692 435Z",["#283478","#4362bd"]],
    ["M1104 372 C1102 435 1047 495 1026 520 Q1094 500 1104 372Z",["#263473","#425abb","#6cb0fa"]],
    ["M703 394 C675 456 688 538 757 564 Q790 581 824 606 C785 541 726 523 744 418Z",["#29387c","#4661ba","#78b9ff","#9ad4ff"]],
    ["M697 406 C665 499 770 556 789 569 Q688 514 697 406Z",["#2b418a","#637edd","#9aceff"]],
    ["M710 419 C718 475 785 536 803 551 C752 542 704 482 710 419Z",["#304386","#4564b8","#7bbcff"]],
    ["M705 446 C717 523 801 566 842 538 C817 573 712 523 705 446Z",["#253777","#557cdb","#8fcaff"]],
    ["M698 478 C723 558 758 539 796 580 Q699 534 698 478Z",["#5069bd","#a3dbff"]],
    ["M706 455 C722 524 754 532 769 547 Q716 519 706 455Z",["#3f55a3","#65a0f1"]],
    ["M678 389 C656 502 726 545 817 543 C718 561 650 480 678 389Z",["#304294","#526dd0","#8dcaff"]],
    ["M1092 348 C1117 461 1007 477 1014 578 C1054 512 1097 511 1092 348Z",["#263980","#4761bc","#81befe","#8ecaff"]],
    ["M1094 413 Q1088 479 1029 518 Q1081 494 1094 413Z",["#354b96","#6491de","#a9daff"]],
    ["M1101 436 Q1079 514 995 561 Q1086 540 1101 436Z",["#263788","#4777d0","#79c6ff"]],
    ["M1103 394 C1085 489 1006 576 974 550 C1012 579 1094 508 1103 394Z",["#293884","#5e89df","#9ddaff"]],
    ["M683 416 Q673 508 746 530 Q675 493 683 416Z",["#3956aa","#7cbbff"]],
  ]) {
    const g = c.createLinearGradient(0,404,0,565);
    colors.forEach((v,i) => g.addColorStop(i/(colors.length-1),v));
    const curve = new Path2D(path);
    c.fillStyle = g; c.fill(curve);
    c.strokeStyle = "#2a439970"; c.lineWidth = .65; c.stroke(curve);
  }
  c.globalCompositeOperation="destination-in";
  const feather=c.createLinearGradient(0,541,0,597);
  feather.addColorStop(0,"#fff"); feather.addColorStop(1,"#fff0");
  c.fillStyle=feather; c.fillRect(600,340,600,270);
  return surface;
}

async function resource(file, signal) {
  const res = await fetch(new URL(file,import.meta.url), {signal});
  if (!res.ok) throw Error(file + " HTTP " + res.status);
  return res;
}

export function unpackHead(buffer) {
  const length=new DataView(buffer).getUint32(0,true);
  const meshes=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,length)));
  let offset=4+length+length%2;
  function unpack(Type,count) {
    const words=new Type(buffer,offset,count);
    offset+=count*2;
    for(let j=2;j<count;j++) words[j]+=words[j-2];
    return words;
  }
  for(const m of meshes) {
    m.vertices=Float32Array.from(unpack(Uint16Array,m.vertices),v=>v/16);
    m.coords=Float32Array.from(unpack(Uint16Array,m.coords),v=>v/32768);
    m.triangles=unpack(Uint16Array,m.triangles);
    for(const delta of Object.values(m.deltas)) if(delta[1]) delta[1]=unpack(Int16Array,delta[1]);
  }
  if (offset!==buffer.byteLength) throw Error("Invalid Xi mesh length");
  return meshes;
}

export async function loadHead(signal) {
  const [meshes, atlas] = await Promise.all([
    resource("poses.gz",signal).then(res => new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer().then(unpackHead)),
    resource("atlas.webp",signal).then(res => res.blob()),
  ]);
  return {meshes, atlas: await createImageBitmap(atlas,{premultiplyAlpha:"premultiply"})};
}

export function createRenderer(canvas, base, {meshes,atlas}) {
  const gl = canvas.getContext("webgl2",{alpha:true,stencil:true,premultipliedAlpha:true,antialias:true});
  if (!gl || !gl.getContextAttributes().stencil) throw Error("WebGL2 stencil unavailable");
  const program = gl.createProgram();
  for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,source); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader); gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  const loc = name => gl.getUniformLocation(program,name);
  const smile=loc("smile");
  const lips=loc("lips"), expression=loc("expression");
  const turn=loc("turn"), part=loc("part"), pose=loc("pose"), touch=loc("touch"), gate=loc("gate"), alpha=loc("alpha");
  function texture(source) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }
  const head = texture(atlas);
  const gates = new Set(meshes.map(m=>m.mask).filter(x=>x!=null));
  const layers = [];
  function add(m, tex) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buffer = (target, data, usage=gl.STATIC_DRAW) => {
      const b = gl.createBuffer();
      gl.bindBuffer(target,b); gl.bufferData(target,data,usage); return b;
    };
    const position = buffer(gl.ARRAY_BUFFER,m.vertices,gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    buffer(gl.ARRAY_BUFFER,m.coords);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1,2,gl.FLOAT,false,0,0);
    if (m.id===6) {
      buffer(gl.ARRAY_BUFFER,m.vertices);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2,2,gl.FLOAT,false,0,0);
    }
    buffer(gl.ELEMENT_ARRAY_BUFFER,m.triangles);
    const keys=Object.entries(m.deltas);
    layers.push({...m, vao, tex, position, values:m.vertices.slice(), keys, previous:new Float32Array(keys.length), alpha:m.opacity});
  }
  function sheet(id, image, x,y,rows) {
    const vertices=[], coords=[], triangles=[];
    for (let k=0;k<=rows;k++) {
      const v=k/rows, cols=rows===1?1:24, step=cols+1;
      for(let col=0;col<=cols;col++){
        const i=k*step+col;
        vertices.push(x+image.width*col/cols,y+v*image.height);
        coords.push(col/cols,v);
        if (k && col) triangles.push(i-step-1,i-step,i-1,i-1,i-step,i);
      }
    }
    add({id,vertices:new Float32Array(vertices),coords:new Float32Array(coords),triangles:new Uint16Array(triangles),
      deltas:{},opacity:255},texture(image));
  }
  for (const m of meshes) {
    if (m.id===2) sheet(-1,shoulders(base),0,330,1);
    if (m.id===6) sheet(-2,templeLocks(),600,340,28);
    // The single continuous mouth surface replaces six overlapping sprites.
    if (m.id<9 || m.id>14) add(m,head);
  }
  return function draw(state) {
    const {weights,roll,x,y,puff,tuftX,tuftY,pokeR,pokeL}=state;
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);
    const lip=mouthShape(weights);
    gl.uniform1f(smile,(weights.smile||0)+.72*(weights.I||0)+.46*(weights.E||0));
    gl.uniform4f(lips,lip.width,lip.height,lip.lift,lip.round);
    gl.uniform2f(expression,lip.teeth,lip.curl);
    gl.uniform4f(pose,roll,x,y,puff);
    gl.uniform2f(turn,state.yaw||0,state.pitch||0);
    gl.uniform4f(touch,tuftX,tuftY,pokeR,pokeL);
    for (const m of layers) {
      const writing = gates.has(m.id);
      let changed=false;
      for(let i=0;i<m.keys.length;i++) {
        const v=weights[m.keys[i][0]]||0;
        if(Math.abs(m.previous[i]-v)>.0005) { changed=true; break; }
      }
      if (changed) {
        let opacity=m.opacity;
        const points=m.values;
        points.set(m.vertices);
        for (let i=0;i<m.keys.length;i++) {
          const [key,[a,delta]]=m.keys[i];
          const w=m.previous[i]=weights[key]||0;
          if (!w) continue;
          opacity+=a*w;
          if (!delta) continue;
          const k=w/16;
          for(let j=0;j<points.length;j++) points[j]+=delta[j]*k;
        }
        m.alpha=opacity;
        gl.bindBuffer(gl.ARRAY_BUFFER,m.position);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,points);
      }
      if (!writing && m.alpha<=0) continue;
      gl.bindVertexArray(m.vao);
      gl.uniform1i(part,m.id);
      gl.uniform1f(alpha,Math.min(1,m.alpha/255));
      gl.uniform1i(gate,writing);
      if (writing || m.mask!=null) {
        gl.enable(gl.STENCIL_TEST);
        gl.stencilFunc(writing?gl.ALWAYS:gl.EQUAL,writing?m.id:m.mask,255);
        gl.stencilOp(gl.KEEP,gl.KEEP,writing?gl.REPLACE:gl.KEEP);
        if(writing) gl.colorMask(false,false,false,false);
      }
      gl.bindTexture(gl.TEXTURE_2D,m.tex);
      gl.drawElements(gl.TRIANGLES,m.triangles.length,gl.UNSIGNED_SHORT,0);
      if(writing) gl.colorMask(true,true,true,true);
      if(writing || m.mask!=null) gl.disable(gl.STENCIL_TEST);
    }
  };
}
