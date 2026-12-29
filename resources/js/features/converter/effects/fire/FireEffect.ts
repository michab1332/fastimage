import { drawBar } from '../bar';
import { PhotoProgram } from '../PhotoProgram';
import type { ConversionEffect, Scene } from '../types';
import fragment from './fire.frag.glsl?raw';

type Spark = {
    x: number;
    y: number;
    velocityX: number;
    velocityY: number;
    size: number;
    age: number;
    lifetime: number;
};

/** One triangle large enough to cover the whole canvas. */
const vertex = `#version 300 es
void main() {
    vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const sparksPerSecond = 70;
const sparkColors = ['#ffd27a', '#ff8a1f', '#e2420b', '#5b1a08'];

const clamp = (value: number) => Math.min(Math.max(value, 0), 1);

/**
 * Fire eats the photo from the bottom up and keeps burning on the bar until
 * the result is ready, then flares up and leaves the new photo behind.
 */
export class FireEffect implements ConversionEffect {
    readonly durations = { destroy: 1.9, hold: 0.6, rebuild: 1.6 };

    private readonly program = new PhotoProgram(
        { vertex, fragment },
        { antialias: false },
    );
    private readonly seed = Math.random() * 100;
    private sparks: Spark[] = [];
    private clock = 0;
    private hasResult = false;

    start({ photo, rect }: Scene) {
        this.program.setPhoto(photo, rect);
    }

    update(scene: Scene, seconds: number) {
        this.clock += seconds;

        if (scene.result && !this.hasResult) {
            this.program.setResult(scene.result, scene.rect);
            this.hasResult = true;
        }

        this.updateSparks(scene, seconds);
    }

    draw(scene: Scene) {
        const { context, width, height, rect } = scene;

        const { program } = this;

        program.setUniform('uPixelRatio', program.prepare(width, height));
        program.setUniform('uStage', width, height);
        program.setUniform('uRect', rect.x, rect.y, rect.width, rect.height);
        program.setUniform('uSeed', this.seed);
        program.setUniform('uTime', this.clock);
        program.setUniform('uBurn', this.burn(scene));
        program.setUniform('uReveal', this.reveal(scene));
        program.setUniform('uCampfire', this.campfire(scene));
        program.gl.drawArrays(program.gl.TRIANGLES, 0, 3);
        context.drawImage(program.canvas, 0, 0, width, height);

        this.drawSparks(context);
        drawBar(context, rect);
    }

    dispose() {
        this.program.dispose();
    }

    private burn({ phase, progress }: Scene): number {
        return phase === 'destroy' ? progress : 1;
    }

    private reveal({ phase, progress }: Scene): number {
        return phase === 'rebuild' ? progress : 0;
    }

    private campfire({ phase, progress }: Scene): number {
        switch (phase) {
            case 'destroy':
                return clamp((progress - 0.35) / 0.5);
            case 'hold':
                return 1;
            case 'rebuild':
                return clamp(1 - progress / 0.4);
        }
    }

    private updateSparks(scene: Scene, seconds: number) {
        const { rect, phase, progress } = scene;
        const front = phase === 'hold' ? 0.1 : progress;
        const isFading = phase === 'rebuild' && progress > 0.7;

        if (!isFading && Math.random() < sparksPerSecond * seconds) {
            this.sparks.push({
                x: rect.x + (0.06 + Math.random() * 0.88) * rect.width,
                y: rect.y + rect.height * (1 - front * Math.random()),
                velocityX: (Math.random() - 0.5) * 60,
                velocityY: -90 - Math.random() * 190,
                size: 2.5 + Math.random() * 3.5,
                age: 0,
                lifetime: 0.6 + Math.random() * 0.9,
            });
        }

        for (const spark of this.sparks) {
            spark.age += seconds;
            spark.velocityX +=
                Math.sin(this.clock * 7 + spark.y * 0.05) * 160 * seconds;
            spark.x += spark.velocityX * seconds;
            spark.y += spark.velocityY * seconds;
        }

        this.sparks = this.sparks.filter(({ age, lifetime }) => age < lifetime);
    }

    private drawSparks(context: CanvasRenderingContext2D) {
        for (const { x, y, size, age, lifetime } of this.sparks) {
            const life = age / lifetime;
            const color = sparkColors[Math.floor(life * sparkColors.length)];

            context.fillStyle = color ?? '#5b1a08';
            context.beginPath();
            context.arc(x, y, (size * (1 - life * 0.6)) / 2, 0, Math.PI * 2);
            context.fill();
        }
    }
}
