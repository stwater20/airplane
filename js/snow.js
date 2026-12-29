// 冬季與夜間共用的材質：積雪、燈光光暈。
import * as THREE from 'three';
// 積雪：所有會積雪的材質共用同一個覆雪量（0–1），由天氣控制，只改著色不動模型。
export const cover = { value: 0 };

// 夜間燈光的光暈。燈泡模型在遠處不到一個像素，用有最小尺寸的光點補上，才看得到跑道與樹燈。
// list：[x, y, z, 顏色, 大小（公尺）]
export function halo(list) {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.22, 'rgba(255,255,255,.62)'); r.addColorStop(.5, 'rgba(255,255,255,.13)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  const geometry = new THREE.BufferGeometry(), tint = new THREE.Color();
  // 位置以第一盞燈為原點，避免大座標的浮點誤差造成閃爍
  const [ox, oy, oz] = list[0];
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(([x, y, z]) => [x - ox, y - oy, z - oz]), 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(list.flatMap(([, , , hex]) => tint.set(hex).toArray()), 3));
  geometry.setAttribute('span', new THREE.Float32BufferAttribute(list.map((v) => v[4]), 1));
  const material = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 1, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute float span;\nvarying float dim;\n' + shader.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
      float away = -mvPosition.z, px = span * scale / max(away, 1.);
      gl_PointSize = clamp(px, 5., 90.);
      dim = min(1., .3 + px / 5.) * (1. - smoothstep(9000., 17000., away)) * smoothstep(15., 150., away);`);
    shader.fragmentShader = 'varying float dim;\n' + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a *= dim;');
  };
  const points = new THREE.Points(geometry, material);
  points.position.set(ox, oy, oz);
  points.frustumCulled = false; points.visible = false;
  return points;
}

// 為材質加上積雪。amount 是最大覆蓋率，只有朝上的面會變白；frost 則整體結霜，用在樹冠。
export function snowy(material, amount = .9, frost = false) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.snowCover = cover;
    shader.vertexShader = 'varying float vSnowUp;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 snowNormal = normal;
      #ifdef USE_INSTANCING
        snowNormal = mat3(instanceMatrix) * snowNormal;
      #endif
      vSnowUp = normalize((modelMatrix * vec4(snowNormal, 0.)).xyz + vec3(0., 1e-5, 0.)).y;`);
    shader.fragmentShader = 'varying float vSnowUp;\nuniform float snowCover;\n' + shader.fragmentShader.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
      float snowTone = dot(diffuseColor.rgb, vec3(.3333)), snowMask = snowCover * ${amount.toFixed(2)} * ${frost ? '(.72 + .28 * vSnowUp)' : 'smoothstep(.4, .8, vSnowUp)'};
      ${frost ? 'totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(.05,.06,.08), snowMask);' : ''}
      diffuseColor.rgb = mix(diffuseColor.rgb, min(vec3(.86,.91,.96) * (.84 + .5 * snowTone), vec3(.96)), snowMask);`);
  };
  // 覆蓋率寫在著色器裡，需要各自的快取鍵。
  material.customProgramCacheKey = () => `snow${amount}${frost}|${before}`;
  return material;
}
