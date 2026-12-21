// Fragment shader: color manipulation based on climate data + dissolve transition.
// Temperature → red/blue shift, CO₂ → desaturation, ice loss → white shift.

precision highp float;

uniform sampler2D uSatelliteTexture;
uniform sampler2D uNextTexture;
uniform float uTemperatureAnomaly;
uniform float uCO2Level;
uniform float uIceExtent;
uniform float uDissolveProgress;
uniform float uDissolveDirection;   // 0=bottom-up, 1=radial, 2=chaotic, 3=top-down
uniform float uTransitionStyle;     // 0=noise, 1=crossfade, 2=fadeblack
uniform float uColorShiftIntensity; // 0-1: scales all climate color effects
uniform float uTime;
uniform vec2 uResolution;
uniform float uZoom;       // 1.0 = no zoom, >1 = zoom in
uniform vec2 uPanOffset;   // pan offset (-0.5 to 0.5)

varying vec2 vUv;

// --- Simplex noise for dissolve transition ---

vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

float snoise(vec2 v) {
    const vec4 C = vec4(
        0.211324865405187,   // (3.0-sqrt(3.0))/6.0
        0.366025403784439,   // 0.5*(sqrt(3.0)-1.0)
       -0.577350269189626,   // -1.0 + 2.0 * C.x
        0.024390243902439    // 1.0 / 41.0
    );

    vec2 i = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);

    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;

    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));

    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m * m;
    m = m * m;

    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;

    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);

    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;

    return 130.0 * dot(m, g);
}

void main() {
    // Ken Burns: zoom + pan applied to UV coordinates
    vec2 zoomedUv = (vUv - 0.5) / uZoom + 0.5 + uPanOffset;
    // Clamp to prevent sampling outside texture
    zoomedUv = clamp(zoomedUv, 0.0, 1.0);

    vec4 currentColor = texture2D(uSatelliteTexture, zoomedUv);
    vec4 nextColor = texture2D(uNextTexture, zoomedUv);

    // --- Directional dissolve transition ---
    float noise = snoise(vUv * 8.0 + uTime * 0.1) * 0.5 + 0.5;

    // Spatial bias based on dissolve direction
    float spatialBias = 0.0;
    float dir = uDissolveDirection;

    if (dir < 0.5) {
        // 0: bottom-up, bottom dissolves first
        spatialBias = 1.0 - vUv.y;
    } else if (dir < 1.5) {
        // 1: radial, center dissolves first, expanding outward
        vec2 center = vUv - 0.5;
        spatialBias = length(center) * 1.414;
    } else if (dir < 2.5) {
        // 2: chaotic, high-frequency noise dominates
        float chaos = snoise(vUv * 24.0 + uTime * 0.3) * 0.5 + 0.5;
        spatialBias = chaos;
    } else {
        // 3: top-down, top dissolves first
        spatialBias = vUv.y;
    }

    vec4 color;

    if (uTransitionStyle < 0.5) {
        // STYLE 0: noise dissolve (original, with directional bias)
        float dissolveThreshold = mix(noise, spatialBias, 0.65);
        float dissolveEdge = smoothstep(uDissolveProgress - 0.08, uDissolveProgress + 0.08, dissolveThreshold);
        color = mix(nextColor, currentColor, dissolveEdge);

        // Bright edge at dissolve boundary
        float edgeGlow = smoothstep(0.0, 0.06, abs(dissolveThreshold - uDissolveProgress));
        edgeGlow = 1.0 - edgeGlow;
        color.rgb += edgeGlow * vec3(0.3, 0.5, 0.6) * step(0.01, uDissolveProgress) * step(uDissolveProgress, 0.99);
    } else if (uTransitionStyle < 1.5) {
        // STYLE 1: linear crossfade (no noise, smooth blend)
        color = mix(currentColor, nextColor, uDissolveProgress);
    } else {
        // STYLE 2: fade to black, then fade from black
        // 0.0 - 0.5: fade current to black
        // 0.5 - 1.0: fade from black to next
        if (uDissolveProgress < 0.5) {
            float t = uDissolveProgress * 2.0;
            color = mix(currentColor, vec4(0.0, 0.0, 0.0, 1.0), t);
        } else {
            float t = (uDissolveProgress - 0.5) * 2.0;
            color = mix(vec4(0.0, 0.0, 0.0, 1.0), nextColor, t);
        }
    }

    // --- Climate color effects, scaled by uColorShiftIntensity ---
    float intensity = clamp(uColorShiftIntensity, 0.0, 1.0);

    // Temperature anomaly: warm → red shift, cold → blue
    float tempFactor = clamp(uTemperatureAnomaly, -1.0, 2.0);
    color.r += tempFactor * 0.12 * intensity;
    color.g -= abs(tempFactor) * 0.03 * intensity;
    color.b -= tempFactor * 0.08 * intensity;

    // CO₂: progressive desaturation
    float luminance = dot(color.rgb, vec3(0.299, 0.587, 0.114));
    float co2Factor = clamp(uCO2Level, 0.0, 1.0);
    color.rgb = mix(color.rgb, vec3(luminance), co2Factor * 0.4 * intensity);

    // Ice extent: loss → shift toward pale white
    float iceLoss = 1.0 - clamp(uIceExtent, 0.0, 1.0);
    color.rgb = mix(color.rgb, vec3(0.85, 0.90, 0.95), iceLoss * 0.25 * intensity);

    // --- Subtle temporal color breathing ---
    float breathe = sin(uTime * 0.3) * 0.015;
    color.rgb += breathe;

    color.a = 1.0;
    gl_FragColor = color;
}
