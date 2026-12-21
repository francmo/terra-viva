// Fragment shader: film grain post-process.
// Subtle, atmospheric grain with luminance-dependent intensity.

precision highp float;

uniform sampler2D uInputTexture;
uniform float uTime;
uniform float uGrainIntensity;
uniform float uDissolveProgress;
uniform vec2 uResolution;

varying vec2 vUv;

// High-quality hash for grain pattern
float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

void main() {
    vec4 color = texture2D(uInputTexture, vUv);

    // Grain noise, slower temporal variation (no aggressive flicker)
    vec2 grainCoord = vUv * uResolution;
    float grain = hash(grainCoord + fract(uTime * 7.0)) * 2.0 - 1.0;

    // Luminance-dependent: more visible in shadows, nearly invisible in highlights
    float lum = dot(color.rgb, vec3(0.299, 0.587, 0.114));
    float grainMask = 1.0 - smoothstep(0.0, 0.8, lum);
    grainMask = max(grainMask, 0.15);

    // Dissolve boost: double intensity during transitions for added materiality
    float dissolveBoost = 1.0 + smoothstep(0.0, 0.2, uDissolveProgress) * smoothstep(1.0, 0.8, uDissolveProgress);

    color.rgb += grain * uGrainIntensity * grainMask * dissolveBoost;

    gl_FragColor = color;
}
