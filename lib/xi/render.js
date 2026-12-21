// The shoulder socket and pointer coordinates use the original 1724 x 3105 drawing.
// Include room for the hanging curls below the original y=758 dress seam.
export const portraitHeight=962;
const vertex = `#version 300 es
layout(location=0) in vec2 point;
layout(location=1) in vec2 uv;
layout(location=2) in vec2 rest;
out vec2 local;
uniform int part;
uniform vec4 pose;
uniform vec4 touch;
uniform vec4 pinLeft, pinRight;
uniform float smile;
uniform float sway;
uniform vec2 curls;
out vec2 tex;
out float opacity;
mat2 rotation(float a) {
  float c=cos(a),s=sin(a);
  return mat2(c,s,-s,c);
}
vec2 crown(vec2 v,int id) {
  vec2 r=.61*(v-vec2(840.,1056.));
  float edge=smoothstep(140.,270.,abs(v.x-840.));
  float w=id>=32?1.:1.-smoothstep(432.+edge*215.,741.+edge*130.,v.y);
  vec2 axis=vec2(2.,200.);
  return rotation(.143*w)*(r+axis)-axis+w*vec2(15.,id==33?-2.:5.);
}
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
      rigid=crown(part==33?d+vec2(840.,1056.):point,part);
    } else if(part>=15 && part<=30) {
      rigid+=vec2(3.,.85);
    }
    p=vec2(910.,590.)+rotation(roll)*rigid+pose.yz;
    if(part==0) p.x=mix(p.x,904.+d.x*.355,smoothstep(430.,960.,point.y));
  }
  if(part==-2) {
    // Two deforming crown vertices are the actual parents. In the neutral
    // pose their offsets cancel, preserving the painted shoulder placement.
    bool left=point.x<900.;
    vec4 pin=left?pinLeft:pinRight;
    vec2 joint=crown(pin.xy,31);
    mat2 head=rotation(pose.x);
    vec2 bend=left?vec2(696.,461.):vec2(1078.,461.);
    vec2 shoulder=left?vec2(778.,565.):vec2(1035.,565.);
    float lag=left?curls.x:curls.y;
    mat2 middle=rotation(.43*pose.x-.061*sway);
    mat2 tip=rotation(.08*pose.x-.098*lag);
    // Tuck the wide edge of the left lock under the sweeping side bangs.
    float tucked=left?1.-smoothstep(381.,510.,point.y):0.;
    vec2 root=point+vec2(tucked*(29.+.27*(695.-point.x)),0.);
    // Blend rotations across the bends. Downstream segments always inherit
    // the translated root, even when the tip is at rest.
    p=vec2(910.,590.)+pose.yz+head*(crown(pin.zw,31)+root-vec2(910.,590.)-joint);
    p+=smoothstep(408.,511.,point.y)*(middle-head)*(point-bend);
    p+=smoothstep(512.,622.,point.y)*(tip-middle)*(point-shoulder);
    // The dress supports the hanging length. It can still slide over the
    // ruffle, but the lifted side should not swing as far as the temple.
    float contact=smoothstep(443.,630.,point.y);
    p-=contact*clamp((p-point)*vec2(.16,.26),vec2(-12.,-15.),vec2(12.,15.));
    local=p;
  }
  gl_Position=vec4(p.x/862.-1.,1.-(p.y+100.)/${portraitHeight/2}.,0.,1.);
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
  float peak=exp(-x2*9.);
  float top=-lips.z*x2-h*(.078+.21*r)*profile
           +cat*(1.7*arch-3.1*peak)+pout*(.6*arch-.87*peak+.81*x);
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
  if(part==-2) {
    // The cast shadow travels with the silhouette, leaving the dress
    // unmarked when a curl lifts off it.
    float shadow=textureLod(layer,tex-vec2(.005,.011),2.).a;
    float contact=.22*shadow*smoothstep(535.,619.,local.y)*(1.-pixel.a);
    pixel+=vec4(.20,.105,.35,1.)*contact;
  }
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
    lift:lift-3.4*pout-3.3*protest,round:Math.max(0,-form),
    teeth:Math.min(1,.71*A+I+.92*E+.36*O+.73*open),curl:cat-pout};
}

// Keep the original dress below the new neckline. Exclude both of the
// old painted curls, including their highlights under the moving tips.
function shoulders(base, sheet) {
  const body = document.createElement("canvas");
  body.width = 1724;
  body.height = 432;
  const c = body.getContext("2d");
  c.translate(0,-330);
  c.save();
  c.clip(new Path2D("M0 580 H655 L686 606 L734 620 L748 727 H1120 L1126 625 V491 H1724 V770 H0Z"));
  c.drawImage(base,0,0);
  c.restore();
  c.drawImage(sheet,0,4,600,420,600,330,600,420);
  c.drawImage(sheet,0,432,600,420,600,330,600,420);
  return body;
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
  const [meshes, atlas, sheet] = await Promise.all([
    resource("poses.gz",signal).then(res => new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer().then(unpackHead)),
    resource("atlas.webp",signal).then(res => res.blob()),
    resource("shoulders.webp",signal).then(res => res.blob()),
  ]);
  const options={premultiplyAlpha:"premultiply"};
  const face=await createImageBitmap(atlas,options);
  try {
    const layers=await createImageBitmap(sheet,options);
    if (layers.width!==600 || layers.height!==1284) {
      layers.close();
      throw Error("Invalid Xi shoulder atlas dimensions");
    }
    return {meshes,atlas:face,layers,close(){ face.close(); layers.close(); }};
  } catch(error) {
    face.close();
    throw error;
  }
}

// Identify the nearest authored vertices once. Read the same deformed
// buffer that draws the bangs, including diagonal keys and fringe motion.
function templeVertex(points,x,y) {
  let closest=Infinity, vertex=0;
  for (let i=0;i<points.length;i+=2) {
    const distance=(points[i]-x)**2+(points[i+1]-y)**2;
    if (distance<closest) { closest=distance; vertex=i; }
  }
  return vertex;
}

export function createRenderer(canvas, base, {meshes,atlas,layers:sheetAtlas}) {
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
  const smile=loc("smile"), sway=loc("sway"), curls=loc("curls");
  const lips=loc("lips"), expression=loc("expression");
  const part=loc("part"), pose=loc("pose"), touch=loc("touch"), gate=loc("gate"), alpha=loc("alpha");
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
  function sheet(id,image,x,y,rows) {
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
    if (m.id===2) sheet(-1,shoulders(base,sheetAtlas),0,330,1);
    if (m.id===6) {
      const locks=document.createElement("canvas");
      locks.width=600; locks.height=420;
      locks.getContext("2d").drawImage(sheetAtlas,0,860,600,420,0,0,600,420);
      sheet(-2,locks,600,330,42);
    }
    // The single continuous mouth surface replaces six overlapping sprites.
    if (m.id<9 || m.id>14) add(m,head);
  }
  const bangs=layers.find(m=>m.id===31);
  const left=templeVertex(bangs.vertices,488,734);
  const right=templeVertex(bangs.vertices,1122,734);
  const pinLeft=loc("pinLeft"), pinRight=loc("pinRight");
  function pin(uniform,i) {
    const {vertices,values}=bangs;
    gl.uniform4f(uniform,vertices[i],vertices[i+1],values[i],values[i+1]);
  }
  return function draw(state) {
    const {weights,roll,x,y,puff,tuftX,tuftY,pokeR,pokeL}=state;
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);
    const lip=mouthShape(weights);
    gl.uniform1f(sway,(weights.hair1||0)-(weights["hair-1"]||0));
    gl.uniform2f(curls,state.curlLeft||0,state.curlRight||0);
    gl.uniform1f(smile,(weights.smile||0)+.72*(weights.I||0)+.46*(weights.E||0));
    gl.uniform4f(lips,lip.width,lip.height,lip.lift,lip.round);
    gl.uniform2f(expression,lip.teeth,lip.curl);
    gl.uniform4f(pose,roll,x,y,puff);
    gl.uniform4f(touch,tuftX,tuftY,pokeR,pokeL);
    for (const m of layers) {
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
    }
    pin(pinLeft,left);
    pin(pinRight,right);
    for (const m of layers) {
      const writing = gates.has(m.id);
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
