import { fullscreenVertex } from '../fullscreen';
import { PhotoProgram } from '../PhotoProgram';
import fragment from './dog.frag.glsl?raw';
import { buildSkeleton } from './poses';
import type { Pose } from './poses';

export type Eyes = 'open' | 'squeezed' | 'happy';

export type Drawing = {
    pose: Pose;
    eyes: Eyes;
};

type Place = {
    /** The ground under the dog. */
    x: number;
    y: number;
    /** Height of the dog in CSS pixels. */
    size: number;
    angle: number;
    isFacingRight: boolean;
};

/** The canvas shows a square of 2 by 2 heights, with the ground at 0.22 of it. */
const spread = 2;
const ground = 0.22;
const eyeNumbers: Record<Eyes, number> = { open: 0, squeezed: 1, happy: 2 };

/** Keeps the last drawing, because the dog moves in fewer frames than the rest. */
export class DogPainter {
    private readonly program = new PhotoProgram({
        vertex: fullscreenVertex,
        fragment,
    });
    private last: Drawing | null = null;
    private lastSize = 0;

    draw(
        context: CanvasRenderingContext2D,
        drawing: Drawing,
        { x, y, size, angle, isFacingRight }: Place,
    ) {
        if (drawing !== this.last || size !== this.lastSize) {
            this.render(drawing, size);
            this.last = drawing;
            this.lastSize = size;
        }

        const side = size * spread;

        context.save();
        context.translate(x, y);
        context.rotate(angle);
        context.scale(isFacingRight ? -1 : 1, 1);

        context.drawImage(
            this.program.canvas,
            -side / 2,
            -side * (1 - ground),
            side,
            side,
        );
        context.restore();
    }

    dispose() {
        this.program.dispose();
    }

    private render({ pose, eyes }: Drawing, size: number) {
        const { program } = this;
        const pixels = size * spread;
        const bones = buildSkeleton(pose);

        program.setUniform('uPixelRatio', program.prepare(pixels, pixels));
        program.setUniform('uStage', pixels, pixels);

        for (const [name, joints] of [
            ['uBody', bones.body],
            ['uLegs', bones.legs],
            ['uTail', bones.tail],
            ['uEars', bones.ears],
        ] as const) {
            joints.forEach((joint, index) =>
                program.setUniform(`${name}[${index}]`, ...joint),
            );
        }

        for (const [name, { x, y, z }] of [
            ['uHead', bones.head],
            ['uSide', bones.side],
            ['uTop', bones.top],
            ['uFront', bones.front],
        ] as const) {
            program.setUniform(name, x, y, z);
        }

        program.setUniform('uJaw', pose.jaw);
        program.setUniform('uTongue', pose.tongue);
        program.setUniform('uAnger', pose.anger);
        program.setUniform('uLook', pose.lookX, pose.lookY);
        program.setUniform('uEyes', eyeNumbers[eyes]);
        program.gl.drawArrays(program.gl.TRIANGLES, 0, 3);
    }
}
