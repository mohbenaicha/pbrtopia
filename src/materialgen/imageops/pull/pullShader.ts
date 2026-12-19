import { SRGB_ENCODE } from '../geometry/geometryShaders';
import { MAX_STROKES } from './strokes';

/** The same boundary in the flat GPU fixture and the Plane's independent guide material. */
export const PULL_BOUNDARY = `
float pullBoundary(vec2 p, vec4 h, float r, float k) {
  float travel=length(h.zw);
  if(travel<=0.)return 100.;
  float reach=r+k*min(1.55*travel,5.*r);
  float breadth=r+k*min(1.05*travel,3.*r);
  float core=mix(.16,.45,k)*r;
  int steps=int(min(64.,ceil(travel/(.38*r))));
  vec2 delta=h.zw/float(steps);
  vec2 axis=h.zw/travel;
  // The nearest sampled brush center determines the boundary of the swept area.
  float j=clamp(round(dot(h.xy-p,axis)*float(steps)/travel),0.,float(steps-1));
  vec2 q=p-(h.xy-j*delta);
  vec2 offset=vec2(dot(q,axis),dot(q,vec2(-axis.y,axis.x)));
  float d=length(offset);
  // Solve the falloff below for zero weight, including its circular core.
  float boundary=d>0.?core+d/length(offset/(vec2(reach,breadth)-core)):reach;
  return d-boundary;
}

// R12: the boundary of the nearest image of the stroke, the images being whole-side shifts of it
// that the stroke's box (widened by margin) reaches at p. p stays unwrapped.
float pullBoundaryWrapped(vec2 p, vec4 h, float r, float k, float margin) {
  float travel=length(h.zw);
  if(travel<=0.)return 100.;
  float reach=r+k*min(1.55*travel,5.*r);
  vec2 centre=h.xy-h.zw*.5;
  vec2 span=abs(h.zw)*.5+reach+margin;
  vec2 lo=ceil(p-centre-span),hi=floor(p-centre+span);
  float best=100.;
  for(float sy=lo.y;sy<=hi.y;sy+=1.)
    for(float sx=lo.x;sx<=hi.x;sx+=1.){
      float b=pullBoundary(p-vec2(sx,sy),h,r,k);
      if(abs(b)<abs(best))best=b;
    }
  return best;
}`;
// Input row zero stays at v=0. Inverse steps compose before the one source lookup.
export const PULL_FRAGMENT = `${SRGB_ENCODE}
${PULL_BOUNDARY}
uniform highp sampler2D picture;
uniform vec4 strokes[${MAX_STROKES}];
uniform float radii[${MAX_STROKES}];
uniform float details[${MAX_STROKES}];
uniform int count;
uniform float guidePixel;
uniform bool albedo, normalMap, plane;
varying vec2 vUv;
void main(){
  vec2 size=vec2(textureSize(picture,0));
  vec2 original=plane ? vec2(vUv.x,1.-vUv.y) : vUv;
  vec2 p=original;
  float restore=0.;
  float edge=100.;
  for(int i=count-1;i>=0;i--){
    vec4 h=strokes[i];
    float r=radii[i];
    float k=details[i], travel=length(h.zw);
    // Spread stretch along the drag more than across it.
    float reach=r+k*min(1.55*travel,5.*r);
    bool guide=guidePixel>0. && i==count-1 && travel>0.;
    float margin=guide?3.*guidePixel:0.;
    if(travel<=0.)continue;
    int steps=int(min(64.,ceil(length(h.zw)/(.38*r))));
    vec2 delta=h.zw/float(max(1,steps));
    vec2 axis=h.zw/max(travel,1e-10);
    float breadth=r+k*min(1.05*travel,3.*r);
    float core=mix(.16,.45,k)*r;
    if(guide)edge=abs(pullBoundaryWrapped(p,h,r,k,margin))/guidePixel;
    // R12: every whole-side image of the stroke that reaches the position p has now, in ascending y then x.
    // p is never wrapped here: the sampler repeats, and wrapping first would break mip selection at the seam.
    vec2 centre=h.xy-h.zw*.5;
    vec2 span=abs(h.zw)*.5+reach;
    vec2 lo=ceil(p-centre-span),hi=floor(p-centre+span);
    vec2 from=h.xy-h.zw;
    for(float sy=lo.y;sy<=hi.y;sy+=1.){
      for(float sx=lo.x;sx<=hi.x;sx+=1.){
        vec2 shift=vec2(sx,sy);
        vec2 c=p-shift;
        // Skip images whose swept path is farther than the reach.
        float along0=clamp(dot(c-from,h.zw)/dot(h.zw,h.zw),0.,1.);
        if(length(c-from-along0*h.zw)>reach)continue;
        for(int j=0;j<steps;j++){
          float weight=1.-smoothstep(.16,1.,distance(c,h.xy-float(j)*delta)/r);
          if(k>0.){
            vec2 q=c-(h.xy-float(j)*delta);
            float along=dot(q,axis);
            vec2 offset=vec2(along,dot(q,vec2(-axis.y,axis.x)));
            // Translate the inner disk intact, then ease out to an ellipse.
            float d=length(offset);
            float t=max(0.,d-core)/max(d,1e-10);
            weight=1.-smoothstep(0.,1.,length(offset*t/(vec2(reach,breadth)-core)));
            restore=max(restore,k*weight*min(1.,travel/r));
          }
          c-=delta*weight;
        }
        p=c+shift;
      }
    }
  }
  vec4 result=texture2D(picture,p);
  if(restore>0.){
    // Reintroduce a bounded high-frequency residual from the original map.
    vec2 x=vec2(1.25/size.x,0.),y=vec2(0.,1.25/size.y);
    vec3 low=.25*(textureLod(picture,p+x,0.).rgb+textureLod(picture,p-x,0.).rgb+
                  textureLod(picture,p+y,0.).rgb+textureLod(picture,p-y,0.).rgb);
    result.rgb+=restore*clamp(.45*(result.rgb-low),-.045,.045);
  }
  // The viewport's sRGB render target encodes on write. File output is raw RGBA8.
  if(albedo && !plane)result.rgb=encodeSrgb(result.rgb);
  if(normalMap && any(notEqual(p,original)))result.rgb=renormalise(result.rgb);
  if(edge<2.){
    result.rgb=mix(result.rgb,vec3(.06,.04,.02),.55*(1.-smoothstep(1.,2.,edge)));
    result.rgb=mix(result.rgb,vec3(1.,.85,.52),.95*(1.-smoothstep(.25,1.,edge)));
  }
  gl_FragColor=result;
}
`;
