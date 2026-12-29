#version 300 es
precision highp float;

uniform vec2 uStage; // size of the stage in CSS pixels
uniform vec2 uCenter; // the point the camera looks at
uniform float uCamera; // its distance from the photo

in vec3 aPosition; // from the center, z towards the viewer
in vec3 aNormal;
in vec2 aUv;
in float aExtra; // one more number for the fragment shader

out vec3 vNormal;
out vec2 vUv;
out float vExtra;
out vec3 vPosition;

void main() {
    // Passing the depth as w makes nearer parts larger and keeps the photo straight on them.
    float depth = 1.0 - aPosition.z / uCamera;
    vec2 position = (uCenter * depth + aPosition.xy) / uStage * 2.0 - depth;

    gl_Position = vec4(position.x, -position.y, -aPosition.z / uCamera, depth);
    vNormal = aNormal;
    vUv = aUv;
    vExtra = aExtra;
    vPosition = aPosition;
}
