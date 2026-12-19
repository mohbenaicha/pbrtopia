import { Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, Vector4, type Texture } from 'three';
import { PULL_BOUNDARY, type PullStroke } from '@mat/imageops';
import type { PaintHost } from '@mat/preview';
import { buildPullGuideFragment } from './pullGuideShader';

// Draw both guides in the Plane's local frame. Never write markers into a material texture.
export function createPullGuides(host: PaintHost, height?: Texture) {
  const uniforms = {
    tiling: { value: new Vector2() }, displacement: { value: new Vector2() },
    heights: { value: height ?? null }, cursor: { value: new Vector3() },
    stroke: { value: new Vector4() }, detail: { value: 0 },
  };
  const material = new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false, toneMapped: false,
    vertexShader: `
      uniform vec2 tiling, displacement;
      uniform sampler2D heights;
      varying vec2 tile;
      void main(){
        tile=uv*tiling;
        vec3 p=position;
        p.z+=texture2D(heights,tile).r*displacement.x+displacement.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: buildPullGuideFragment(PULL_BOUNDARY),
  });
  const mesh = new Mesh(new PlaneGeometry(1, 1, 128, 128), material);
  mesh.visible = false;
  mesh.renderOrder = 100;
  host.scene.overlayRoot().add(mesh);
  return {
    show(point: { x: number; y: number } | null, radius: number, stroke: PullStroke | null) {
      mesh.visible = point !== null;
      if (point) {
        const surface = host.scene.paintSurface();
        uniforms.tiling.value.set(surface.tilingX, surface.tilingY);
        uniforms.displacement.value.set(surface.scale, surface.bias);
        uniforms.cursor.value.set(point.x, point.y, radius);
        uniforms.stroke.value.set(stroke?.x ?? 0, stroke?.y ?? 0, stroke?.dx ?? 0, stroke?.dy ?? 0);
        uniforms.detail.value = stroke?.detail ?? 0;
      }
      host.invalidate();
    },
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
