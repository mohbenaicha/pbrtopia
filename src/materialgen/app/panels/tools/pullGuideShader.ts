/**
 * Push / pull R5, R12: the fragment of the Plane's guide overlay. `tile` is the picture coordinate (unwrapped, one unit per repeat). Both outlines repeat with the
 * picture: the white cursor circle by the nearest of its whole-side shifts, the gold outline through `pullBoundaryWrapped`. `boundary` is PULL_BOUNDARY.
 */
export function buildPullGuideFragment(boundary: string): string {
  return `
      ${boundary}
      varying vec2 tile;
      uniform vec3 cursor;
      uniform vec4 stroke;
      uniform float detail;
      void main(){
        vec2 picture=vec2(fract(tile.x),1.-fract(tile.y));
        vec2 away=tile-cursor.xy;
        float white=1e3;
        for(int ix=-2;ix<=2;ix++)
          for(int iy=-2;iy<=2;iy++)
            white=min(white,abs(length(away-vec2(float(ix),float(iy)))-cursor.z));
        float pixel=max(1e-6,length(fwidth(tile))*.7);
        float gold=pullBoundaryWrapped(picture,stroke,cursor.z,detail,3.*pixel);
        float w=white/pixel;
        float g=abs(gold)/pixel;
        float d=min(w,g);
        if(d>2.)discard;
        vec3 colour=w<g?vec3(1.):vec3(1.,.72,.18);
        gl_FragColor=vec4(mix(colour,vec3(.025),smoothstep(.3,1.2,d)),1.-smoothstep(.65,2.,d));
        #include <colorspace_fragment>
      }`;
}
