import * as THREE from 'three'

export interface MarbleMaterialOptions {
  colorMap: THREE.Texture
  normalMap: THREE.Texture
  roughMap: THREE.Texture
  scale: number
  offset: THREE.Vector3
  roughness: number
  clearcoat: number
  clearcoatRoughness: number
  lift: number
  contrast: number
  pivot: number
  envIntensity: number
  bump?: number
  /** Soft green lift at grazing angles, used by Green Jade. */
  glow?: number
  /** Subsurface scatter strength. Zero leaves Day Marble unchanged. */
  sss?: number
  /** Linear scatter colour for the jade subsurface approximation. */
  scatter?: THREE.ColorRepresentation
  sheen?: number
  sheenColor?: THREE.ColorRepresentation
}

const vertexHead = /* glsl */ `
varying vec3 vMarblePos;
varying vec3 vMarbleNrm;
`

const vertexBody = /* glsl */ `
float marbleUnit = length(modelMatrix[0].xyz);
vMarblePos = transformed * marbleUnit;
vMarbleNrm = normalize(objectNormal);
`

const fragmentHead = /* glsl */ `
uniform sampler2D uMarbleColor;
uniform sampler2D uMarbleNormal;
uniform sampler2D uMarbleRough;
uniform float uMarbleScale;
uniform vec3 uMarbleOffset;
uniform float uMarbleRoughness;
uniform float uMarbleLift;
uniform float uMarbleContrast;
uniform float uMarblePivot;
uniform float uJadeGlow;
uniform float uJadeSss;
uniform vec3 uJadeScatter;
varying vec3 vMarblePos;
varying vec3 vMarbleNrm;

vec3 marbleWeights(vec3 n) {
  vec3 w = pow(abs(n), vec3(5.0));
  return w / max(dot(w, vec3(1.0)), 1e-4);
}

vec4 sampleMarble(sampler2D map, vec3 p, vec3 w) {
  vec4 x = texture2D(map, p.zy);
  vec4 y = texture2D(map, p.xz);
  vec4 z = texture2D(map, p.xy);
  return x * w.x + y * w.y + z * w.z;
}
`

export function createMarbleMaterial(options: MarbleMaterialOptions): THREE.MeshPhysicalMaterial {
  const sss = options.sss ?? 0
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: options.roughness,
    metalness: 0.02,
    clearcoat: options.clearcoat,
    clearcoatRoughness: options.clearcoatRoughness,
    envMapIntensity: options.envIntensity,
    reflectivity: 0.7,
    sheen: options.sheen ?? 0,
    sheenColor: new THREE.Color(options.sheenColor ?? 0x000000),
    sheenRoughness: 0.42,
  })

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uMarbleColor = { value: options.colorMap }
    shader.uniforms.uMarbleNormal = { value: options.normalMap }
    shader.uniforms.uMarbleRough = { value: options.roughMap }
    shader.uniforms.uMarbleScale = { value: options.scale }
    shader.uniforms.uMarbleOffset = { value: options.offset }
    shader.uniforms.uMarbleRoughness = { value: options.roughness }
    shader.uniforms.uMarbleLift = { value: options.lift }
    shader.uniforms.uMarbleContrast = { value: options.contrast }
    shader.uniforms.uMarblePivot = { value: options.pivot }
    shader.uniforms.uJadeGlow = { value: options.glow ?? 0 }
    shader.uniforms.uJadeSss = { value: sss }
    shader.uniforms.uJadeScatter = { value: new THREE.Color(options.scatter ?? 0x000000) }

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${vertexHead}`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\n${vertexBody}`)

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${fragmentHead}`)
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec3 marbleN = normalize(vMarbleNrm);
        vec3 marbleW = marbleWeights(marbleN);
        vec3 marbleP = vMarblePos * uMarbleScale + uMarbleOffset;
        vec4 marbleSample = sampleMarble(uMarbleColor, marbleP, marbleW);
        vec3 marbleSrgb = pow(max(marbleSample.rgb, vec3(0.0)), vec3(0.4545));
        marbleSrgb = clamp((marbleSrgb - vec3(uMarblePivot)) * uMarbleContrast + vec3(uMarblePivot), 0.0, 1.0);
        vec3 marbleRgb = pow(marbleSrgb, vec3(2.2));
        diffuseColor.rgb *= marbleRgb * uMarbleLift;
        // Keep a little of the stone's own green so scene light cannot bleach it to plastic.
        float jadeFacing = pow(1.0 - abs(marbleN.y), 1.35);
        diffuseColor.rgb += uJadeScatter * uJadeGlow * (0.28 + jadeFacing);
        `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        float roughnessFactor = roughness;
        float marbleRough = sampleMarble(uMarbleRough, vMarblePos * uMarbleScale + uMarbleOffset, marbleWeights(normalize(vMarbleNrm))).g;
        roughnessFactor = clamp(mix(uMarbleRoughness, marbleRough, 0.18), 0.04, 0.55);
        `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        vec3 marbleNw = marbleWeights(normalize(vMarbleNrm));
        vec3 marblePw = vMarblePos * uMarbleScale + uMarbleOffset;
        vec3 nX = texture2D(uMarbleNormal, marblePw.zy).xyz * 2.0 - 1.0;
        vec3 nY = texture2D(uMarbleNormal, marblePw.xz).xyz * 2.0 - 1.0;
        vec3 nZ = texture2D(uMarbleNormal, marblePw.xy).xyz * 2.0 - 1.0;
        vec3 marbleBump = normalize(nX * marbleNw.x + nY * marbleNw.y + nZ * marbleNw.z);
        normal = normalize(normal + marbleBump * ${options.bump ?? 0.42});
        `,
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        if (uJadeSss > 0.0) {
          vec3 jadeView = normalize(vViewPosition);
          float jadeNdv = clamp(dot(normalize(normal), jadeView), 0.0, 1.0);
          float jadeEdge = pow(1.0 - jadeNdv, 1.15);
          float jadeLit = clamp(dot(outgoingLight, vec3(0.30, 0.50, 0.20)), 0.0, 1.0);
          // Thin edges and the shadow side pick up light that has travelled through the stone.
          vec3 jadeScatter = uJadeScatter * uJadeSss * (0.08 + 1.45 * jadeEdge);
          jadeScatter *= 0.62 + 0.55 * (1.0 - jadeLit);
          outgoingLight += jadeScatter;
          // A low green floor keeps shadowed spinach jade from falling to black.
          outgoingLight = max(outgoingLight, uJadeScatter * uJadeSss * 0.045);
        }
        #include <opaque_fragment>
        `,
      )
  }

  material.customProgramCacheKey = () =>
    `marble-triplanar-day-${options.bump ?? 0.42}-${options.glow ?? 0}-${sss}-${options.sheen ?? 0}`
  return material
}

export function configureMarbleTexture(texture: THREE.Texture, color: boolean): void {
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.needsUpdate = true
}
