#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform float uPixelRatio;
uniform float uTime;
uniform float uSize; // height of the flask in CSS pixels
uniform float uShowsResult; // which photo the flat picture shows
uniform float uBlue; // how far the liquid has turned blue
uniform float uFade; // opacity of the glass
uniform float uGleam; // where light runs over the crystals, from 0 to 1

in vec3 vNormal;
in vec2 vUv;
in float vExtra; // what is drawn, see `surfaces` in buildProps.ts
in vec3 vPosition;

out vec4 outColor;

const vec3 LIGHT = normalize(vec3(-0.45, -0.65, 0.75));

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

float swirl(vec2 point) {
    return noise(point) * 0.55 + noise(point * 2.1 + 5.0) * 0.3 + noise(point * 4.3 + 9.0) * 0.15;
}

/** A dim laboratory with a tall window on the left and a lamp on the right. */
vec3 room(vec3 direction) {
    float window = smoothstep(0.1, 0.0, abs(direction.x + 0.62) - 0.13) * smoothstep(0.1, 0.0, abs(direction.y + 0.15) - 0.5);
    float bar = smoothstep(0.02, 0.05, abs(direction.y + 0.15)) * smoothstep(0.012, 0.03, abs(direction.x + 0.62));
    float lamp = smoothstep(0.12, 0.0, abs(direction.x - 0.8) - 0.05) * smoothstep(0.2, 0.0, abs(direction.y) - 0.55);

    return vec3(0.06, 0.1, 0.11) + vec3(0.9, 1.0, 0.98) * window * bar + vec3(0.65, 0.85, 0.9) * lamp * 0.6;
}

/** Bubbles that go up; x tells how bright one is here. */
float bubbles(vec2 place, float cells, float speed) {
    float sum = 0.0;

    for (float layer = 0.0; layer < 2.0; layer++) {
        vec2 grid = place * (cells + layer * 5.0);
        float column = floor(grid.x);
        grid.y += uTime * speed * (0.7 + hash(vec2(column, layer)) * 0.8) + hash(vec2(column, layer + 3.0)) * 9.0;

        vec2 cell = floor(grid);
        float radius = 0.1 + hash(cell + layer) * 0.24;
        vec2 middle = vec2(0.5 + (hash(cell + 7.0) - 0.5) * 0.4, 0.5);
        vec2 away = fract(grid) - middle;
        float distance = length(away);
        float exists = step(0.45, hash(cell + 13.0));
        float ring = smoothstep(radius, radius * 0.8, distance) * smoothstep(radius * 0.35, radius, distance);
        float spark = smoothstep(radius * 0.35, 0.0, length(away + radius * 0.4));

        sum += (ring * 0.55 + spark) * exists;
    }

    return sum;
}

vec3 liquidColor(vec2 place) {
    vec2 bend = vec2(swirl(place * 3.0 + uTime * 0.35), swirl(place * 3.0 - uTime * 0.3 + 20.0)) - 0.5;
    vec2 moved = place + bend * 0.9;
    // The colors of the photo, stirred; it repeats like in a mirror to hide the edges.
    vec3 mixed = texture(uPhoto, abs(fract(moved * 0.7 + 0.25) * 2.0 - 1.0)).rgb;
    float streaks = swirl(moved * 6.0);
    vec3 blue = mix(vec3(0.02, 0.24, 0.62), vec3(0.3, 0.8, 1.0), streaks * 1.1);

    return mix(mixed, blue, uBlue);
}

void main() {
    vec3 normal = normalize(vNormal);
    vec3 mirrored = reflect(vec3(0.0, 0.0, -1.0), normal);
    float grazing = 1.0 - abs(normal.z);
    vec2 place = vPosition.xy / uSize;
    vec4 color;

    if (vExtra < 0.5) {
        vec3 facing = normal * sign(normal.z + 0.0001);
        // Lying flat it is lit exactly like the untouched photo.
        float light = clamp(1.0 + (dot(facing, vec3(-0.35, -0.45, 0.82)) - 0.82) * 0.8, 0.3, 1.25);
        float wet = pow(max(dot(reflect(vec3(0.0, 0.0, -1.0), facing), LIGHT), 0.0), 26.0) * smoothstep(0.02, 0.3, grazing);

        color = mix(texture(uPhoto, vUv), texture(uResult, vUv), uShowsResult);
        color.rgb = color.rgb * light + wet * 0.7 * color.a;
    } else if (vExtra < 1.5) {
        float edge = pow(grazing, 2.6);
        vec3 shine = room(mirrored);
        float strength = max(shine.r, shine.b) - 0.1;
        // Marks of volume printed on the front of the glass.
        float step_ = vUv.x / 0.055;
        float isLong = 1.0 - mod(floor(step_ + 0.5), 2.0);
        float mark = smoothstep(0.09, 0.05, abs(fract(step_ + 0.5) - 0.5)) * step(0.12, vUv.x) * step(vUv.x, 0.52);
        mark *= step(10.0 - 0.5 - isLong, vUv.y) * step(vUv.y, 11.2) * step(0.0, normal.z);

        float cover = clamp(0.05 + edge * 0.85 + strength * 0.75 + mark * 0.75, 0.0, 1.0);

        color = vec4(mix(vec3(0.62, 0.86, 0.88) * (0.5 + edge * 0.5), vec3(1.0), clamp(strength + mark, 0.0, 1.0)), 1.0) * cover * uFade;
    } else if (vExtra < 2.5) {
        // Bent as by a lens.
        vec2 seen = place + normal.xy * 0.22;
        vec3 inside = liquidColor(seen);
        float depth = 0.55 + 0.5 * abs(normal.z);

        inside *= depth;
        inside += inside * 0.7 * smoothstep(0.7, 1.0, grazing);
        inside += bubbles(place + normal.xy * 0.03, 15.0, 0.55) * mix(vec3(0.5), vec3(0.6, 0.9, 1.0), uBlue) * 0.8;
        color = vec4(inside, 1.0) * uFade;
    } else if (vExtra < 3.5) {
        vec3 inside = liquidColor(place * 1.4) * 1.25 + 0.08;
        float foam = bubbles(place * vec2(1.0, 2.6) + 3.0, 24.0, 0.12);

        color = vec4(inside + foam * 0.4, 1.0) * uFade;
    } else if (vExtra < 4.5) {
        // Across it goes from 0 to 1; the strength is hidden in the fraction.
        vec2 away = vUv * 2.0 - 1.0;
        float strength = (vExtra - 4.0) * 2.0;
        float puff = swirl(place * 6.0 + vec2(0.0, uTime * 0.7));
        float cover = smoothstep(1.0, 0.1, length(away) + (puff - 0.5) * 0.9) * strength;

        color = vec4(mix(vec3(0.8, 0.86, 0.84), vec3(0.62, 0.87, 1.0), uBlue), 1.0) * cover * 0.5;
    } else if (vExtra < 5.5) {
        float own = (vExtra - 5.0) * 2.0;
        float light = max(dot(normal, LIGHT), 0.0);
        vec3 shine = room(mirrored);
        float veins = swirl(vPosition.xy * 0.05 + own * 40.0 + normal.xy * 3.0);
        vec3 body = mix(vec3(0.03, 0.27, 0.66), vec3(0.42, 0.83, 1.0), light * 0.75 + veins * 0.35 - 0.12);

        // Behind the crystal the new photo already shows, broken by its facets.
        body = mix(body, texture(uResult, vUv + normal.xy * 0.09).rgb * vec3(0.5, 0.85, 1.1), 0.22 * uShowsResult);

        float gleam = smoothstep(0.13, 0.0, abs(vUv.x * 0.7 + vUv.y * 0.3 - uGleam * 1.4 + 0.2));
        float spark = pow(max(dot(mirrored, LIGHT), 0.0), 22.0);

        body += shine * 0.4 + spark * 0.9 + gleam * (0.18 + light * 0.45);
        color = vec4(body, 1.0);
    } else if (vExtra < 6.5) {
        float brushed = noise(vPosition.xy * vec2(0.9, 0.12)) * 0.12;

        color = vec4(vec3(0.3, 0.33, 0.36) + room(mirrored) * 0.8 + max(dot(normal, LIGHT), 0.0) * 0.4 + brushed, 1.0);
    } else {
        float grain = swirl(vec2(vUv.x * 5.0, vUv.y * 1.3) * vec2(1.0, 2.0));
        float light = 0.4 + max(dot(normal, LIGHT), 0.0) * 0.8;

        color = vec4(mix(vec3(0.5, 0.27, 0.12), vec3(0.86, 0.6, 0.34), grain) * light, 1.0);
    }

    if (color.a < 0.004) {
        discard;
    }

    vec2 point = gl_FragCoord.xy / uPixelRatio;
    vec2 inset = min(point, uStage - point);

    outColor = color * smoothstep(0.0, 14.0, min(inset.x, inset.y));
}
