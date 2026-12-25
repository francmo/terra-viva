// Fragment shader: final compositing post-process.
// Vignette, bloom, contrast, saturation, color grading.

precision highp float;

uniform sampler2D uInputTexture;
uniform float uTime;
uniform float uVignetteIntensity;
uniform float uBloomIntensity;
uniform float uSaturation;
uniform float uContrast;
uniform vec2 uResolution;
uniform float uFade;   // 1 = immagine piena, 0 = colore di fondo della pagina (#0a0a0f)

varying vec2 vUv;

void main() {
    vec4 color = texture2D(uInputTexture, vUv);
    vec2 texel = 1.0 / uResolution;

    // --- Bloom: blur and add bright areas ---
    vec3 bloom = vec3(0.0);
    float totalWeight = 0.0;

    for (float x = -3.0; x <= 3.0; x += 1.0) {
        for (float y = -3.0; y <= 3.0; y += 1.0) {
            vec2 offset = vec2(x, y) * texel * 3.0;
            vec3 sample_ = texture2D(uInputTexture, vUv + offset).rgb;
            float brightness = dot(sample_, vec3(0.299, 0.587, 0.114));
            float weight = smoothstep(0.65, 1.0, brightness);
            bloom += sample_ * weight;
            totalWeight += 1.0;
        }
    }
    bloom /= totalWeight;
    color.rgb += bloom * uBloomIntensity;

    // --- Contrast ---
    color.rgb = (color.rgb - 0.5) * uContrast + 0.5;

    // --- Saturation ---
    float lum = dot(color.rgb, vec3(0.299, 0.587, 0.114));
    color.rgb = mix(vec3(lum), color.rgb, uSaturation);

    // --- Vignette ---
    vec2 vigUv = vUv * (1.0 - vUv);
    float vig = vigUv.x * vigUv.y * 16.0;
    vig = pow(vig, uVignetteIntensity);
    color.rgb *= vig;

    // --- Color grading: push shadows toward deep blue ---
    float shadowMask = 1.0 - smoothstep(0.0, 0.35, lum);
    color.r -= shadowMask * 0.015;
    color.b += shadowMask * 0.04;

    // --- Subtle highlight warmth ---
    float highlightMask = smoothstep(0.6, 1.0, lum);
    color.r += highlightMask * 0.02;
    color.g += highlightMask * 0.01;

    color.rgb = clamp(color.rgb, 0.0, 1.0);

    // --- Final fade to the page background ---
    color.rgb = mix(vec3(10.0, 10.0, 15.0) / 255.0, color.rgb, uFade);
    color.a = 1.0;

    gl_FragColor = color;
}
