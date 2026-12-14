// Angin lewat patch shader (onBeforeCompile). Semua material berbagi uWind & uTime.
const shared = { uWind: { value: 0 }, uTime: { value: 0 } };

const CHUNKS = {
  grass: /* glsl */ `
    #ifdef USE_INSTANCING
      vec3 windBase = instanceMatrix[3].xyz;
    #else
      vec3 windBase = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    #endif
    float windH = clamp(transformed.y / 0.3, 0.0, 1.0);
    windH *= windH;
    transformed.x += uWind * uAmp * windH * sin(uTime * 2.0 + windBase.x * 0.8 + windBase.z * 0.6);
    transformed.z += uWind * uAmp * 0.5 * windH * cos(uTime * 1.7 + windBase.z * 0.9);
    vWindShade = mix(0.9, 1.0, clamp(transformed.y / 0.3, 0.0, 1.0));
  `,
  leaves: /* glsl */ `
    vec3 windBase = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    transformed.x += uWind * uAmp * sin(uTime * 1.5 + windBase.x * 1.3 + windBase.y);
    transformed.z += uWind * uAmp * 0.7 * cos(uTime * 1.2 + windBase.z * 1.1);
    vWindShade = 1.0;
  `,
};

/** Memasang angin ke material. `amplitude` dalam unit lokal mesh. */
export function applyWind(material, { amplitude, kind }) {
  const uAmp = { value: amplitude };
  material.onBeforeCompile = shader => {
    shader.uniforms.uWind = shared.uWind;
    shader.uniforms.uTime = shared.uTime;
    shader.uniforms.uAmp = uAmp;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;\nuniform float uTime;\nuniform float uAmp;\nvarying float vWindShade;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${CHUNKS[kind]}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vWindShade;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vWindShade;');
  };
  material.customProgramCacheKey = () => `wind-${kind}`;
  material.needsUpdate = true;
  return {
    setStrength(w) { shared.uWind.value = w; },
    setTime(t) { shared.uTime.value = t; },
  };
}

export const windUniforms = shared;
