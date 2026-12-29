#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform float uPixelRatio;
uniform float uCrushed; // 0 for an untouched photo, 1 for a block
uniform float uHeat; // how much the block glows
uniform float uConverted; // 1 once the block is the new photo
uniform float uTime;

in vec3 vNormal;
in vec2 vUv;
in float vExtra; // what is drawn, see `surfaces` in buildPress.ts
in vec3 vPosition;

out vec4 outColor;

const vec3 LIGHT = normalize(vec3(-0.45, -0.7, 0.75));

float hash(vec2 point) {
    return fract(sin(dot(point, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 point) {
    vec2 cell = floor(point);
    vec2 within = fract(point);
    within = within * within * (3.0 - 2.0 * within);

    return mix(
        mix(hash(cell), hash(cell + vec2(1, 0)), within.x),
        mix(hash(cell + vec2(0, 1)), hash(cell + vec2(1, 1)), within.x),
        within.y
    );
}

vec4 photo(vec3 normal) {
    vec4 color = mix(texture(uPhoto, vUv), texture(uResult, vUv), uConverted);

    // A transparent picture still needs something to crumple.
    color += vec4(0.82, 0.82, 0.8, 1.0) * (1.0 - color.a) * uCrushed;

    // Lying flat it is lit exactly like the untouched photo.
    float light = 1.0 + (dot(normal, vec3(-0.35, -0.45, 0.82)) - 0.82) * 1.15;
    color.rgb *= clamp(light, 0.22, 1.35);

    float ember = noise(vUv * 16.0 + uTime * 0.7) * 0.6 + (1.0 - normal.z) * 0.7;
    color.rgb += vec3(1.0, 0.32, 0.05) * ember * uHeat * color.a;

    return color;
}

vec3 steel(vec3 normal) {
    vec2 pixels = min(vUv, 1.0 - vUv) / max(fwidth(vUv), 1e-5) / uPixelRatio;
    float edge = smoothstep(2.6, 0.8, min(pixels.x, pixels.y));
    float grain = noise(vPosition.xz * vec2(0.9, 0.05) + vPosition.y * 0.03);
    float light = 0.5 + max(dot(normal, LIGHT), 0.0) * 0.75;
    vec3 color = mix(vec3(0.25, 0.28, 0.33), vec3(0.36, 0.4, 0.46), grain) * light;

    // Light from above slides over the front.
    color += vec3(0.16) * smoothstep(0.55, 0.0, vUv.y) * step(0.5, normal.z);

    return color + edge * vec3(0.3, 0.33, 0.37);
}

vec3 stripes(vec3 normal) {
    float diagonal = fract((vUv.x + vUv.y) / 26.0);
    float smoothing = 1.0 / 26.0;
    float isYellow = smoothstep(0.0, smoothing, diagonal) * smoothstep(0.5 + smoothing, 0.5, diagonal);
    float wear = noise(vUv * 0.35) * noise(vUv * vec2(0.9, 0.2) + 5.0);
    vec3 color = mix(vec3(0.09, 0.09, 0.1), vec3(0.98, 0.72, 0.08), isYellow);

    color = mix(color, vec3(0.42, 0.43, 0.45), smoothstep(0.42, 0.62, wear));

    return color * (0.5 + max(dot(normal, LIGHT), 0.0) * 0.72);
}

/** The rod mirrors a bright workshop and its dark floor. */
vec3 chrome(vec3 normal) {
    float side = abs(normal.x) > abs(normal.y) ? normal.x : normal.y;
    float shine = smoothstep(0.75, 0.0, abs(side + 0.42));
    float rim = smoothstep(0.65, 1.0, abs(side));
    vec3 color = mix(vec3(0.34, 0.37, 0.43), vec3(0.97), shine);

    color = mix(color, vec3(0.12, 0.13, 0.16), smoothstep(0.1, 0.22, side) * smoothstep(0.55, 0.3, side) * 0.7);

    return color * (1.0 - rim * 0.45);
}

void main() {
    vec2 point = gl_FragCoord.xy / uPixelRatio;
    point.y = uStage.y - point.y;
    vec3 normal = normalize(vNormal);
    vec4 color;

    if (vExtra < 0.5) {
        color = photo(normal);
    } else if (vExtra < 1.5) {
        color = vec4(steel(normal), 1.0);
    } else if (vExtra < 2.5) {
        color = vec4(stripes(normal), 1.0);
    } else {
        color = vec4(chrome(normal), 1.0);
    }

    // The hot block lights the plates around it.
    if (vExtra > 0.5) {
        color.rgb += vec3(1.0, 0.35, 0.08) * uHeat * 0.12;
    }

    if (color.a < 0.004) {
        discard;
    }

    vec2 inset = min(point, uStage - point);

    outColor = color * smoothstep(0.0, 14.0, min(inset.x, inset.y));
}
