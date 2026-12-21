// Vertex shader: geometric displacement driven by audio FFT data.
// Low frequencies → broad undulations, high frequencies → fine ripples.
// FFT data is Float32 normalized 0-1 (from AudioEngine.getFrequencyData).

uniform sampler2D uAudioData;
uniform float uDisplacementIntensity;
uniform float uAmplitude;
uniform float uTime;

varying vec2 vUv;

void main() {
    vUv = uv;
    vec3 pos = position;

    // Sample FFT data at different frequency bands (already normalized 0-1)
    float bass   = texture2D(uAudioData, vec2(0.02, 0.5)).r;
    float lowMid = texture2D(uAudioData, vec2(0.08, 0.5)).r;
    float mid    = texture2D(uAudioData, vec2(0.20, 0.5)).r;
    float hiMid  = texture2D(uAudioData, vec2(0.40, 0.5)).r;
    float treble = texture2D(uAudioData, vec2(0.65, 0.5)).r;

    // Low frequencies: broad, slow undulations
    float lowWave = sin(pos.x * 2.0 + uTime * 0.4) * cos(pos.y * 1.5 + uTime * 0.3);
    float lowDisp = lowWave * bass * 0.30;

    // Low-mid: medium undulation
    float lowMidWave = sin(pos.x * 4.0 + uTime * 0.6) * cos(pos.y * 3.0 + uTime * 0.45);
    float lowMidDisp = lowMidWave * lowMid * 0.15;

    // Mid frequencies: medium-scale movement
    float midWave = sin(pos.x * 7.0 + uTime * 0.9) * sin(pos.y * 5.5 + uTime * 0.7);
    float midDisp = midWave * mid * 0.08;

    // High-mid: finer detail
    float hiMidWave = sin(pos.x * 12.0 + uTime * 1.4) * sin(pos.y * 10.0 + uTime * 1.2);
    float hiMidDisp = hiMidWave * hiMid * 0.04;

    // High frequencies: fine ripples
    float highWave = sin(pos.x * 22.0 + uTime * 2.2) * sin(pos.y * 18.0 + uTime * 2.0);
    float highDisp = highWave * treble * 0.02;

    // Combine, subtle time-based breathing even without audio
    float breath = sin(uTime * 0.2) * 0.015 + sin(uTime * 0.07) * 0.008;

    // Overall amplitude modulates displacement strength
    float ampBoost = 1.0 + uAmplitude * 0.5;

    pos.z += (lowDisp + lowMidDisp + midDisp + hiMidDisp + highDisp + breath) * uDisplacementIntensity * ampBoost;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
