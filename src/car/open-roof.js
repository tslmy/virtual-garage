// The roof comes off while somebody picks a seat: whatever lies above a line, inside a rounded frame as seen from above,
// is left out.
import * as THREE from 'three';

/** Places are in the car's own metres. */
export const roofOpening = {
  roofSpace: { value: new THREE.Matrix4() }, // from the room to the car
  roofFrame: { value: new THREE.Vector4() }, // its front and rear end, half its width there
  roofLine: { value: new THREE.Vector4() }, // the height of the cut: in the middle, at the front and at the rear
  roofOpen: { value: 0 }, // how far it has slid back, 0 to 1
};

/** Teaches a car's material to leave out the roof. It does so only while USE_OPEN_ROOF is defined. */
export function addOpenRoof(shader) {
  Object.assign(shader.uniforms, roofOpening);
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', 'uniform mat4 roofSpace;\nvarying vec3 vInCar;\nvoid main() {')
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vInCar = (roofSpace * modelMatrix * vec4(position, 1.0)).xyz;`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      'void main() {',
      /* glsl */ `
      uniform vec4 roofFrame, roofLine;
      uniform float roofOpen;
      varying vec3 vInCar;

      // Above 0 for what stays: outside the frame, in front of the sliding edge, or below the line.
      float outsideRoof() {
        float fromFront = roofFrame.x - vInCar.x, fromRear = vInCar.x - roofFrame.y, len = fromFront + fromRear;
        float halfWidth = mix(roofFrame.w, roofFrame.z, fromRear / len);
        const float corner = 0.14;
        vec2 edge = vec2(corner - min(fromFront, fromRear), abs(vInCar.z) - halfWidth + corner);
        float frame = length(max(edge, 0.0)) + min(max(edge.x, edge.y), 0.0) - corner;
        float line = min(roofLine.x, min(roofLine.y + 0.55 * fromFront, roofLine.z + 1.2 * fromRear));
        return max(max(frame, fromFront - len * roofOpen), line - vInCar.y);
      }

      void main() {
      #ifdef USE_OPEN_ROOF
        float stays = outsideRoof();
        stays = clamp(stays / max(fwidth(stays), 1e-4) + 0.5, 0.0, 1.0);
        if (stays == 0.0) discard;
      #endif`,
    )
    .replace(
      '#include <opaque_fragment>',
      `#include <opaque_fragment>
      #ifdef USE_OPEN_ROOF
        gl_FragColor.a *= stays; // smooth edges, together with alphaToCoverage
      #endif`,
    );
}

/**
 * Switches a car's materials over to the rule above, or back.
 * They don't carry it all the time, because a shader that leaves dots out is slower on an iPad.
 */
export function setRoofOpen(car, open) {
  for (const material of new Set(car.surfaces.map((mesh) => mesh.material))) {
    if (!material.defines) continue;
    if (open) material.defines.USE_OPEN_ROOF = '';
    else delete material.defines.USE_OPEN_ROOF;
    material.alphaToCoverage = open && !material.transparent;
    material.needsUpdate = true;
  }
  // The mirror in the middle hangs from the roof.
  for (const mirror of car.mirrors) if (!mirror.door) mirror.mesh.visible = !open;
}
