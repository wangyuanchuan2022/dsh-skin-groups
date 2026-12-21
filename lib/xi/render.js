// Measured on the 300 px upright registration used by pack-xi-faces.
// Brow: outer x, inner x, then the four heights of a cubic Bézier.
// Eye: lash centre, lower edge, horizontal pupil centre (screen order).
// Lips: centre and half-extents of the original ink including corners.
const familiar=[[55,117,85,71,64,76],[253,190,87,74,62,74]];
const features=[
  [...familiar, [118,160,99],[117,161,223],[151,219,27,16]],
  [...familiar, [133,138,99],[135,140,223],[152,210,25,4]],
  [[55,118,86,77,69,79],[253,190,92,81,73,82],[117,159,99],[117,162,223],[152,207,26,4]],
  [[58,126,81,82,97,92],[261,179,91,82,102,96],[121,156,99],[122,157,223],[153,216,26,15]],
  [[57,117,81,67,57,70],[255,190,87,65,60,71],[113,160,98],[112,162,221],[152,215,33,21]],
  [[54,120,92,82,80,69],[255,190,92,84,81,69],[117,157,99],[117,158,223],[153,216,26,15]],
  [[60,124,84,79,78,59],[252,183,86,82,80,60],[115,158,85],[114,159,206],[151,215,23,13]],
  [[56,120,85,83,87,74],[256,190,88,83,88,74],[120,159,99],[120,162,223],[147,205,11,5]],
  [[55,121,90,81,88,71],[258,185,92,87,88,75],[118,159,99],[117,161,222],[148,214,16,10]],
  [[60,123,83,65,57,66],[255,190,88,70,59,72],[112,161,105],[110,164,217],[154,216,27,28]],
  [[55,118,85,75,70,77],[254,188,88,80,77,78],[118,159,98],[117,162,219],[149,214,9,8]],
  [[54,117,87,81,79,82],[255,185,88,83,79,74],[131,157,98],[130,158,220],[150,216,14,8]],
  [[56,125,104,103,117,103],[258,178,104,105,114,103],[130,153,101],[131,157,224],[153,211,24,8]],
  [[59,119,82,76,70,70],[253,186,84,78,67,72],[114,163,102],[113,164,225],[146,216,10,9]],
  [[54,127,100,98,95,76],[257,173,102,100,98,78],[131,144,100],[132,148,222],[151,216,26,15]]
];

// Keep the strongest three contributing keys during rapid interruptions.
// Positions are interpolated before sampling ink, so brows and pupils travel
// to their new location without a second copy crossing the face.
function samples(weights,key) {
  let keys=[],total=0;
  for(let i=0;i<features.length;i++) {
    const w=weights[key+i];
    if(w>0) {keys.push([i,w]); total+=w;}
  }
  if (keys.length<2) {
    const i=keys[0]?.[0]||0;
    return {indices:[i,0,0],mix:[1,0,0],average:features[i],total};
  }
  keys.sort((a,b)=>b[1]-a[1]);
  keys.length=Math.min(3,keys.length);
  const sum=keys.reduce((s,[,w])=>s+w,0);
  const indices=[0,0,0], mix=[0,0,0];
  const average=features[0].map(a=>a.map(()=>0));
  for(const [j,[i,w]] of keys.entries()) {
    indices[j]=i; mix[j]=w/sum;
    for (const [k,row] of features[i].entries()) {
      for(let n=0;n<row.length;n++) average[k][n]+=mix[j]*row[n];
    }
  }
  return {indices,mix,average,total};
}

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
uniform vec3 face; // cheek lift, cheek color, nose lift
uniform float sway;
uniform vec3 curls;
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
  if(part==31) {
    // One continuous surface. The authored turn keys move the entire
    // hairstyle. Gravity gradually takes over toward the hanging ends.
    float side=smoothstep(825.,990.,rest.x);
    float lag=mix(curls.x,curls.y,side);
    float drape=smoothstep(365.,716.,rest.y);
    vec2 pivot=vec2(910.,590.);
    vec2 temple=vec2(mix(727.,1082.,side),459.);
    mat2 head=rotation(pose.x);
    // Keep the wave painted into the lock. Propagate rotation from the
    // temple to the tips, letting gravity straighten the loose section.
    mat2 follow=rotation(mix(pose.x,curls.z,drape));
    mat2 fall=rotation(-.135*lag-.025*sway);
    p=pivot+pose.yz+head*(point-pivot);
    vec2 loose=pivot+follow*(temple-pivot)+fall*(rest-temple)+(point-rest)*.56;
    p=mix(p,loose,drape);
    float outside=side*2.-1.;
    float contact=smoothstep(.04,.32,curls.z*outside);
    p.x-=drape*curls.z*88.;
    p.y-=drape*13.*contact;
    local=p;
  } else if(part>=0){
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
    if(part==35 || part==6 || part==7 || part==8) {
      float side=sign(d.x);
      float pressure=side<0.?touch.z:touch.w;
      float t=length((abs(d)-vec2(190.,220.))/vec2(95.,76.));
      d.y-=4.5*face.x*(1.-smoothstep(.15,1.4,t));
      // The finger presses the cheek and its blush down. Keep the
      // silhouette, jaw and lip corners free of horizontal compression.
      float contact=length((abs(d)-vec2(152.,226.))/vec2(95.,83.));
      d.y+=pressure*7.*(1.-smoothstep(0.,1.,contact));
      d.x+=side*pose.w*18.*(1.-smoothstep(.02,1.3,t));
      if(part==7 || part==8) d.x-=side*face.y*3.;
      if(part==6) {
        float nose=length((local+vec2(1.,50.))/vec2(32.,31.));
        d.y-=face.z*(1.-smoothstep(.19,1.,nose));
      }
    }
    // Fit the asymmetric character design once in head space. All fixtures
    // then rotate with the same neck, including the tips of both ears.
    vec2 rigid=.61*d;
    if(part==2 || part==3) {
      float leaf=smoothstep(209.,389.,abs(rigid.x));
      rigid+=part==2?mix(vec2(21.,-9.),vec2(25.,-22.),leaf)
                    :mix(vec2(-21.,25.),vec2(18.,87.),leaf);
      rigid.y+=(pose.x+.314)*leaf*(part==2?65.:-98.);
    } else if(part==0 || (part>=32 && part<=34)) {
      rigid=crown(part==33?d+vec2(840.,1056.):point,part);
    }
    p=vec2(910.,590.)+rotation(roll)*rigid+pose.yz;
    if(part==0) p.x=mix(p.x,904.+d.x*.355,smoothstep(430.,960.,point.y));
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

out vec4 color;
// The mouth lives in the face's undeformed coordinates. Its edges share
// both corners even when the mask narrows to a single closed lip.
uniform vec4 lips; // half width, aperture, corner lift, roundness
uniform vec2 expression; // tooth exposure, raised/lowered brow
uniform vec4 mood; // blush, shadow across the eyes, star pupils, pout
uniform sampler2D art;
uniform ivec3 eyeKeys, lipKeys;
uniform vec3 eyeMix, lipMix;
uniform vec3 eyeRows[30];
uniform vec4 lipRows[15];
uniform vec3 socket[2];
uniform vec4 mouthBox;
uniform vec4 browCurve[2];
uniform vec4 browEnds;
uniform vec4 tracking; // gaze x/y, right blink, left blink
uniform vec4 detail; // brow motion, lip weight, warm cheek tint, glint

vec4 tile(int key,vec2 q) {
  vec2 cell=vec2(key%5,key/5);
  vec2 offset=clamp((q-vec2(10.,85.))*1.2,vec2(3.),vec2(333.,205.));
  return texture(art,(cell*vec2(336.,208.)+offset)/vec2(1680.,624.));
}

// Painted brows deliberately cross the bangs in the source. Draw one
// tapered stroke per side, bound to the face rather than the moving hair.
vec4 brow(vec2 q) {
  int side=q.x<150.?0:1;
  vec2 ends=side==0?browEnds.xy:browEnds.zw;
  float t=clamp((q.x-ends.x)/(ends.y-ends.x),0.,1.);
  float s=1.-t;
  float y=dot(browCurve[side],vec4(s*s*s,3.*s*s*t,3.*s*t*t,t*t*t));
  y-=detail.x*(3.+t*5.);
  float thickness=(2.32-.64*mood.y)*pow(max(0.,4.*s*t),.75)*(.5+.86*t);
  float aa=max(.48,.59*fwidth(q.y));
  float a=clamp((thickness-abs(q.y-y)+aa)/(2.*aa),0.,1.)*smoothstep(0.,.045,min(t,s));
  vec3 ink=mix(vec3(.205,.29,.60),vec3(.14,.13,.31),mood.y);
  return vec4(ink,1.)*a*.88;
}

// Warp each painted lid towards the same intermediate aperture. Looking
// around moves the pupil inside it, tapering the offset to zero at the lash.
// Skin, iris and lash are a single continuous sample, including at half-blink.
vec4 eyeInk(vec2 q) {
  int side=q.x<150.?0:1;
  vec3 target=socket[side];
  vec3 shut=eyeRows[2+side];
  float blink=side==0?tracking.z:tracking.w;
  // Transition to the closed drawing through the blink channel. A
  // regular texture blend would stretch a closed lash over an open iris.
  float smile=dot(eyeMix,vec3(equal(eyeKeys,ivec3(1))));
  if(smile>.999) return tile(1,q);
  target=(target-shut*smile)/(1.-smile);
  blink=mix(blink,1.,smile);
  float centre=side==0?85.:219.;
  float zone=1.-smoothstep(28.,52.,abs(q.x-centre));
  vec3 dest=mix(target,shut,blink);
  float h=max(1.,dest.y-dest.x);
  float v=(q.y-dest.x)/h;
  float aperture=smoothstep(.05,.4,v)*(1.-smoothstep(.70,1.,v));
  float drift=aperture*(1.-blink)*zone;
  vec4 painted=vec4(0.);
  for(int j=0;j<3;j++) {
    if(eyeMix[j]<=0.) break;
    int k=eyeKeys[j];
    if(k==1) continue;
    vec3 src=eyeRows[k*2+side];
    vec2 p=q;
    float mapped=smoothstep(.04,.96,v);
    float shift=mix(src.x-dest.x,src.y-dest.y,mapped);
    p.y+=shift*zone;
    float scale=k==9?.55:1.;
    float spread=1.-.45*dot(eyeMix,vec3(equal(eyeKeys,ivec3(9))));
    float align=zone*smoothstep(-.18,.28,v)*(1.-smoothstep(.73,1.1,v));
    p.x+=(src.z-target.z+(scale/spread-1.)*clamp(q.x-target.z,-16.,16.))*align;
    p-=tracking.xy*drift*min(1.,h/28.);
    vec4 ink=tile(k,p);
    if(k==4) {
      float star=1.-smoothstep(4.,21.,length(p-vec2(src.z,140.)));
      ink.rgb+=star*ink.a*vec3(.12,.10,.06)*detail.w;
    }
    painted+=eyeMix[j]*ink/(1.-smile);
  }
  if(blink>0.) {
    vec2 p=q;
    p.y+=(shut.x-dest.x)*zone;
    float lid=smoothstep(.63,.94,blink)*(1.-smoothstep(34.,46.,abs(q.y-136.)));
    lid=mix(lid,smile,smoothstep(34.,42.,abs(q.y-136.)));
    vec4 closed=tile(1,p);
    closed.rgb*=1.-mood.y*vec3(.22,.37,.23);
    painted=mix(painted,closed,lid);
  }
  return painted;
}

vec4 lipInk(vec2 q) {
  vec4 painted=vec4(0.);
  float total=0.;
  vec2 uv=(q-mouthBox.xy)/mouthBox.zw;
  for(int j=0;j<3;j++) {
    if(lipMix[j]<=0.) break;
    int k=lipKeys[j];
    vec4 src=lipRows[k];
    vec2 p=src.xy+uv*src.zw;
    // Keep the painted interior until the lips actually meet. Otherwise
    // the skin above a resting smile washes out the teeth mid-transition.
    float weight=lipMix[j]*mix(.20,1.,smoothstep(4.,10.,src.w));
    painted+=weight*tile(k,p);
    total+=weight;
  }
  return painted/total;
}

vec3 mouth(vec3 skin,vec2 p) {
  float w=lips.x,h=lips.y,r=lips.w;
  float pout=max(-expression.y,0.), cat=max(expression.y,0.);
  p.x+=pout*3.;
  p.y+=pout*1.8;
  float x=clamp(p.x/w,-1.,1.), x2=x*x;
  float arch=max(0.,1.-x2);
  float profile=mix(sqrt(arch),sqrt(sqrt(arch)),.53*(1.-r));
  float peak=exp(-x2*9.);
  float top=-lips.z*x2-h*(.13+.16*r)*profile
           +cat*(.55*arch-.94*peak)+pout*(.6*arch-.87*peak+.81*x);
  float worry=smoothstep(1.,5.,-lips.z)*smoothstep(4.,13.,h);
  top+=worry*(2.9*peak-1.7*arch);
  float bottom=mix(top+h*profile,max(top,h*(.88*profile+.06*x2)),worry*.84);
  float side=abs(p.x)-w;
  float u=p.y-top, l=bottom-p.y;
  float edge=max(side,max(-u,-l));
  // Use a rounded section through the corners for pursed vowels.
  float radius=max(1.,h*.5);
  float oval=(length(vec2(p.x/w,(p.y-h*.23)/radius))-1.)*min(w,radius);
  edge=mix(edge,oval,r*smoothstep(3.,12.,h)*.94);
  float aa=clamp(.62*fwidth(edge),.74,2.8);
  float ink=1.-smoothstep(-aa,aa,edge);
  float t=clamp(u/max(h,1.),0.,1.);
  vec3 inside=mix(vec3(.66,.12,.16),vec3(.96,.37,.39),t);
  float tongue=h*(.025+.14*r+.32*x2)+.6;
  vec3 pink=mix(vec3(1.,.63,.60),vec3(1.,.76,.73),smoothstep(.15,.94,t));
  inside=mix(inside,pink,smoothstep(-aa,aa,p.y-tongue));
  float teeth=expression.x*min(5.5,h*.89)*(1.-.7*x2);
  inside=mix(inside,vec3(1.,.973,.962),smoothstep(-aa,aa,teeth-u)*smoothstep(0.,1.4,teeth));
  float rim=1.-smoothstep(-aa,aa,abs(edge)-mix(1.04,.72,smoothstep(0.,7.,h))+.38*x2);
  vec3 result=mix(skin,inside,ink);
  vec3 line=mix(vec3(.53,.235,.25),vec3(.83,.39,.38),t);
  float soft=1.-smoothstep(0.,3.,abs(edge));
  result=mix(result,vec3(.90,.44,.43),soft*.13);
  result=mix(result,line,rim*(.94-.65*t));
  // The hungry portrait has a tiny drop at one corner of its grin.
  if(mood.z>.5) {
    vec2 q=(p-vec2(-.87*w,.53*h))/vec2(4.6,8.8);
    float drop=length(vec2(q.x+.22*q.y,q.y));
    vec3 gloss=mix(vec3(.92,.33,.38),vec3(1.,.76,.74),1.-smoothstep(.61,.91,drop));
    result=mix(result,gloss,smoothstep(.5,.95,mood.z)*smoothstep(24.,39.,h)*(1.-smoothstep(.85,1.1,drop)));
  }
  if(mood.w>0.) {
    vec2 q=vec2(abs(p.x)-w-.7+.32*abs(p.y),p.y);
    float crease=length(vec2(q.x,.23*q.y));
    result=mix(result,line,mood.w*(1.-smoothstep(.2,1.4,crease))*.73);
  }
  return result;
}

void main() {
  vec2 q=local*(5./6.)+vec2(150.,210.48);
  if(part==35) {
    if(q.y<42. || q.y>121.) discard;
    color=brow(q);
    return;
  }
  vec4 pixel=texture(layer,tex);
  if(part==31) {
    // The cast shadow travels with the silhouette, leaving the dress
    // unmarked when a curl lifts off it.
    float shadow=textureLod(layer,tex-vec2(.0018,.0027),2.).a;
    float contact=.22*shadow*smoothstep(535.,619.,local.y)*(1.-pixel.a);
    pixel+=vec4(.20,.105,.35,1.)*contact;
  }
  if(part==6) {
    float shade=mood.y*(1.-smoothstep(-61.,-52.,local.y-.14*abs(local.x)));
    pixel.rgb*=1.-shade*vec3(.22,.37,.23);
    float tint=detail.z*(1.-smoothstep(220.,272.,q.y));
    pixel.rgb+=tint*pixel.a*vec3(.005,-.052,.001);
    vec2 cheek=(abs(local+vec2(0.,41.))-vec2(86.,0.))/vec2(72.,32.);
    float red=clamp(mood.x*.105,0.,.23)*(1.-smoothstep(.16,1.,length(cheek)));
    pixel.rgb=mix(pixel.rgb,vec3(1.,.38,.43)*pixel.a,red);
    if(q.x>34. && q.x<279. && q.y>87. && q.y<203.) {
      vec4 ink=eyeInk(q)*(1.-smoothstep(179.,190.,q.y));
      // Feather skin around the painted blush into the deforming cheeks.
      ink*=1.-smoothstep(165.,190.,q.y)*smoothstep(38.,90.,abs(q.x-150.));
      pixel.rgb=mix(pixel.rgb,ink.rgb+pixel.rgb*(1.-ink.a),pixel.a);
    }
    if(abs(local.x)<54. && abs(local.y-10.)<43.) {
      vec4 ink=lipInk(q);
      vec3 drawing=ink.rgb+pixel.rgb*(1.-ink.a);
      vec2 d=abs(q-mouthBox.xy)/mouthBox.zw;
      float edge=1.-smoothstep(.99,1.42,length(d*vec2(.87,.92)));
      vec3 lipsOnly=mix(pixel.rgb,drawing,edge);
      pixel.rgb=mix(mouth(pixel.rgb,local),lipsOnly,detail.y);
    }
  }
  if(part==7 || part==8) pixel*=.64+mood.x*.13*(1.-pixel.a);
  color=pixel*alpha*opacity;
}`;

// A quadratic patch through the nine authored keys. Rows go from closed
// to open, columns from rounded to spread. All distances are portrait px.
function through(a,b,c,t) {
  return b+.5*t*((c-a)+t*(a+c-2*b));
}

export function mouthShape(weights) {
  let {A=0,I=0,U=0,E=0,O=0,open=0,smile=0,frown=0,emotion=0,
    brow1=0,"brow-1":low=0}=weights;
  // Blend the authored lip key with a fully articulated vowel. The
  // open weight already drives the chin mesh and must not be added twice.
  if (emotion>0) {
    open=0;
    const n=Math.max(.00001,1-emotion);
    A/=n; I/=n; U/=n; E/=n; O/=n;
  }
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
  const result={width:width-4*protest,height:height*(1-.24*protest),
    lift:lift-3.4*pout-3.3*protest,round:Math.max(0,-form),
    teeth:Math.min(1,.71*A+I+.92*E+.36*O+.73*open),curl:cat-pout};
  if (emotion>0) for (const key of ["width","height","lift","round","teeth"]) {
    result[key]+=(weights[key]-result[key])*emotion;
  }
  return result;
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
  const [meshes, atlas, sheet, drawings] = await Promise.all([
    resource("poses.gz",signal).then(res => new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer().then(unpackHead)),
    resource("atlas.webp",signal).then(res => res.blob()),
    resource("shoulders.webp",signal).then(res => res.blob()),
    resource("faces.webp",signal).then(res => res.blob()),
  ]);
  const options={premultiplyAlpha:"premultiply"};
  const images=[];
  const close=()=>images.forEach(image=>image.close());
  try {
    for(const file of [atlas,sheet,drawings]) images.push(await createImageBitmap(file,options));
    const [face,layers,art]=images;
    if (layers.width!==600 || layers.height!==856 || art.width!==1680 || art.height!==624) {
      throw Error("Invalid Xi atlas dimensions");
    }
    return {meshes,atlas:face,layers,art,close};
  } catch(error) {
    close();
    throw error;
  }
}

export function createRenderer(canvas, base, {meshes,atlas,layers:sheetAtlas,art}) {
  const gl = canvas.getContext("webgl2",{alpha:true,premultipliedAlpha:true,antialias:true});
  if (!gl) throw Error("WebGL2 unavailable");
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
  const face=loc("face"), mood=loc("mood");
  const sway=loc("sway"), curls=loc("curls");
  const lips=loc("lips"), expression=loc("expression");
  const part=loc("part"), pose=loc("pose"), touch=loc("touch"), alpha=loc("alpha");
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
  const uniforms=Object.fromEntries(["eyeKeys","lipKeys","eyeMix","lipMix","mouthBox","socket","browEnds","browCurve","tracking","detail"].map(k=>[k,loc(k)]));
  gl.uniform3fv(loc("eyeRows"),features.flatMap(f=>[...f[2],...f[3]]));
  gl.uniform4fv(loc("lipRows"),features.flatMap(f=>f[4]));
  gl.activeTexture(gl.TEXTURE1);
  texture(art);
  gl.uniform1i(loc("art"),1);
  gl.activeTexture(gl.TEXTURE0);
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
    if (m.id===6 || m.id===31) {
      buffer(gl.ARRAY_BUFFER,m.vertices);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2,2,gl.FLOAT,false,0,0);
    }
    buffer(gl.ELEMENT_ARRAY_BUFFER,m.triangles);
    const keys=Object.entries(m.deltas);
    layers.push({...m, vao, tex, position, values:m.vertices.slice(), keys, previous:new Float32Array(keys.length), alpha:m.opacity});
  }
  for (const m of meshes) {
    if (m.id===2) {
      const body=shoulders(base,sheetAtlas);
      add({id:-1,vertices:new Float32Array([0,330,1724,330,0,762,1724,762]),
        coords:new Float32Array([0,0,1,0,0,1,1,1]),triangles:new Uint16Array([0,1,2,2,1,3]),
        deltas:{},opacity:255},texture(body));
    }
    // Register the ink directly on the animated face, with a second
    // pass for brows above the fringe. Both passes share one vertex buffer.
    if (m.id<=8 || m.id>=31) add(m,head);
    if (m.id===31) {
      const skin=layers.find(layer=>layer.id===6);
      if (skin) layers.push({...skin,id:35,keys:[]});
    }
  }
  return function draw(state) {
    const {weights,roll,x,y,puff,tuftX,tuftY,pokeR,pokeL}=state;
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const lip=mouthShape(weights);
    gl.uniform1f(sway,(weights.hair1||0)-(weights["hair-1"]||0));
    gl.uniform3f(curls,state.curlLeft||0,state.curlRight||0,state.drapeRoll??roll);
    const lift=(weights.smile||0)+.72*(weights.I||0)+.46*(weights.E||0);
    gl.uniform3f(face,lift,weights.blush||0,4*lift-.09*lip.height+2*puff);
    const eye=samples(weights,"eye"), mouth=samples(weights,"lip");
    const [l,r,left,right]=eye.average;
    gl.uniform3iv(uniforms.eyeKeys,eye.indices);
    gl.uniform3fv(uniforms.eyeMix,eye.mix);
    gl.uniform3iv(uniforms.lipKeys,mouth.indices);
    gl.uniform3fv(uniforms.lipMix,mouth.mix);
    const painted=Math.min(1,(weights.emotion||0)*mouth.total);
    const box=mouth.average[4];
    // Move the painted outline to the speaking key as the viseme takes over.
    const blend=(ink,voice)=>ink*painted+voice*(1-painted);
    gl.uniform4f(uniforms.mouthBox,blend(box[0],150),blend(box[1],210+.25*lip.height),
      blend(box[2],lip.width*5/6),blend(box[3],Math.max(4,lip.height*5/12)));
    gl.uniform3fv(uniforms.socket,[...left,...right]);
    gl.uniform4fv(uniforms.browCurve,[...l.slice(2),...r.slice(2)]);
    gl.uniform4f(uniforms.browEnds,l[0],l[1],r[0],r[1]);
    const gaze=axis=>(weights[axis+"1"]||0)-(weights[axis+"-1"]||0);
    gl.uniform4f(uniforms.tracking,9*gaze("lookX"),-6*gaze("lookY"),
      weights.blinkR??weights.shutR??0,weights.blinkL??weights.shutL??0);
    gl.uniform4f(uniforms.detail,weights.browMotion||0,painted,weights.eye14||0,weights.sparkle||0);
    gl.uniform4f(mood,weights.blush||0,weights.shade||0,weights.star||0,puff*(weights.emotion||0));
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
      if (m.alpha<=0) continue;
      gl.bindVertexArray(m.vao);
      gl.uniform1i(part,m.id);
      gl.uniform1f(alpha,Math.min(1,m.alpha/255));
      gl.bindTexture(gl.TEXTURE_2D,m.tex);
      gl.drawElements(gl.TRIANGLES,m.triangles.length,gl.UNSIGNED_SHORT,0);
    }
  };
}
