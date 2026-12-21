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
uniform float sway;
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
    // Fit the asymmetric character design once in head space. All fixtures
    // then rotate with the same neck, including the tips of both ears.
    vec2 rigid=.61*d;
    if(part==2 || part==3) {
      float leaf=smoothstep(209.,389.,abs(rigid.x));
      rigid+=part==2?mix(vec2(21.,-9.),vec2(25.,-22.),leaf)
                    :mix(vec2(-21.,25.),vec2(18.,87.),leaf);
      rigid.y+=(pose.x+.314)*leaf*(part==2?65.:-98.);
    } else if(part==0 || part>=31) {
      float edge=smoothstep(140.,270.,abs(point.x-840.));
      float w=part>=32?1.:1.-smoothstep(432.+edge*215.,741.+edge*130.,point.y);
      vec2 r=rigid+vec2(2.,200.);
      float theta=.143*w;
      rigid+=mat2(cos(theta)-1.,sin(theta),-sin(theta),cos(theta)-1.)*r;
      rigid+=w*vec2(15.,part==33?-2.:5.);
    } else if(part>=15 && part<=30) {
      rigid+=vec2(3.,.85);
    }
    float c=cos(roll),s=sin(roll);
    p=vec2(910.,590.)+mat2(c,s,-s,c)*rigid+pose.yz;
    if(part==0) p.x=mix(p.x,904.+d.x*.355,smoothstep(430.,960.,point.y));
  }
  if(part==-2) {
    // The lower knots travel with the original curls. The roots turn with the head.
    vec2 d=p-vec2(910.,590.);
    float end=p.x<900.?556.:522.;
    float w=1.-smoothstep(360.,end,p.y);
    float c=cos(pose.x),s=sin(pose.x);
    vec2 delta=mat2(c,s,-s,c)*d-d+pose.yz+turn*vec2(21.,-13.);
    p+=w*delta*vec2(1.,.68);
    p.x+=sway*w*(1.-w)*38.;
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
  // A low brow must still turn the corners down while a syllable is active.
  const protest=pout*Math.min(1,2*opening);
  return {width:width-4*protest,height:height*(1-.24*protest),
    lift:lift-3.4*pout-6*protest,round:Math.max(0,-form),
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
  const surface=document.createElement("canvas");
  surface.width=600;
  surface.height=300;
  const c=surface.getContext("2d");
  c.translate(-600,-340);
  // Draw each lock as one ribbon from inside the fringe to the original
  // shoulder curl. Highlights and fine contours share the same deformation.
  function strand(path, colors, edge) {
    const gradient=c.createLinearGradient(0,373,0,573);
    colors.forEach((color,i)=>gradient.addColorStop(i/(colors.length-1),color));
    const curve=new Path2D(path);
    c.fillStyle=gradient;
    c.fill(curve);
    if(edge) {c.strokeStyle=edge; c.lineWidth=1.15; c.stroke(curve);}
  }
  strand("M718 350 C647 441 701 510 796 567 Q830 589 838 627 C810 579 765 578 715 552 Q636 481 718 350Z",
    ["#283471","#374b9e","#4765ba","#80acff","#5d8fea"],"#32438d94");
  strand("M711 375 C684 472 719 495 787 562 C806 580 815 589 827 619 C808 584 772 575 744 562 C684 518 663 449 711 375Z",
    ["#283575","#384ba3","#6086e0","#8cbfff","#93bfff"]);
  strand("M695 369 C636 502 763 527 822 605 C783 565 729 570 700 521 Q650 465 695 369Z",
    ["#233275","#415ab3","#658ceb","#77a9fa","#99c5ff"]);
  strand("M679 429 C670 513 753 540 789 576 C760 554 673 542 679 429Z",
    ["#263675","#3651aa","#5c88ed","#8ec5ff","#a6d9ff"]);
  strand("M681 440 Q682 516 758 554 Q687 528 681 440Z",["#263780","#4666be","#668fe6","#b5eaff"]);
  strand("M694 426 C687 489 774 574 832 534 C799 575 686 509 694 426Z",
    ["#232f72","#3c58b3","#6794ed","#9adaff"],"#253883aa");
  strand("M689 385 C652 475 680 529 743 561 C669 532 644 468 689 385Z",["#263679","#5273d8","#96d9ff"],"#2538795e");
  strand("M711 415 C711 480 764 538 818 556 C770 548 711 487 711 415Z",["#2b397b","#3852a2","#5a79d6","#8cc1ff"]);
  strand("M1043 347 C1071 447 1011 478 1004 538 Q996 559 974 571 C1046 566 1108 466 1106 366Z",
    ["#222e6b","#324798","#526ed0","#78afff","#a1d6ff"],"#233378");
  strand("M1077 350 C1113 441 1041 497 993 559 C1014 504 1077 444 1077 350Z",
    ["#2a367a","#4962bb","#6996ef","#91caff","#8cd4ff"]);
  strand("M1096 373 C1114 467 1053 529 980 574 C1045 532 1094 467 1096 373Z",
    ["#283779","#455ab4","#5b8ce7","#89bfff","#85c5ff"],"#2d429485");
  strand("M1087 377 C1089 452 1067 472 1040 489 C1071 462 1087 425 1087 377Z",
    ["#314495","#4b69c1","#83b6ff","#9fdfff"]);
  strand("M1095 400 Q1082 499 1006 524 Q1086 509 1095 400Z",["#263685","#4767bf","#8ac7ff","#c1eaff"]);
  strand("M1095 382 C1118 464 1075 534 1020 558 C1078 518 1104 443 1095 382Z",
    ["#20296a","#384fb0","#6498ec","#a4d6ff"],"#293985ac");
  // Only blend where the painted strand already lies over the matching
  // blue curl. Preserve the original highlight and outline below the join.
  c.globalCompositeOperation="destination-in";
  for (const [x,y,end] of [[600,566,604],[900,496,550]]) {
    const alpha=c.createLinearGradient(0,y,0,end);
    alpha.addColorStop(0,"white"); alpha.addColorStop(1,"#fff0");
    c.save();
    c.beginPath(); c.rect(x,340,300,300); c.clip();
    c.fillStyle=alpha; c.fillRect(x,340,300,300);
    c.restore();
  }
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
  const smile=loc("smile"), sway=loc("sway");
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
    gl.uniform1f(sway,(weights.hair1||0)-(weights["hair-1"]||0));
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
