import * as THREE from 'three';

// Soft sky/ground reflections, generated locally instead of loading an HDR file.
export function createLightingEnvironment(renderer) {
    const size = 128;
    const faces = [];
    const sun = new THREE.Vector3(35, 45, 25).normalize();
    for (let face = 0; face < 6; face++) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext('2d');
        const image = ctx.createImageData(size, size);
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const u = (x + 0.5) / size * 2 - 1;
                const v = (y + 0.5) / size * 2 - 1;
                let dx, dy, dz;
                if (face === 0) { dx = 1; dy = -v; dz = -u; }
                else if (face === 1) { dx = -1; dy = -v; dz = u; }
                else if (face === 2) { dx = u; dy = 1; dz = v; }
                else if (face === 3) { dx = u; dy = -1; dz = -v; }
                else if (face === 4) { dx = u; dy = -v; dz = 1; }
                else { dx = -u; dy = -v; dz = -1; }
                const length = Math.hypot(dx, dy, dz);
                dx /= length; dy /= length; dz /= length;
                let r, g, b;
                if (dy >= 0) {
                    const t = Math.pow(dy, 0.55);
                    r = 0.81 + (0.31 - 0.81) * t;
                    g = 0.84 + (0.55 - 0.84) * t;
                    b = 0.82 + (0.73 - 0.82) * t;
                } else {
                    const t = Math.pow(-dy, 0.4);
                    r = 0.60 + (0.23 - 0.60) * t;
                    g = 0.60 + (0.23 - 0.60) * t;
                    b = 0.54 + (0.21 - 0.54) * t;
                }
                const dot = Math.max(0, dx * sun.x + dy * sun.y + dz * sun.z);
                const glow = Math.pow(dot, 350) * 0.5 + Math.pow(dot, 32) * 0.07;
                const index = (y * size + x) * 4;
                image.data[index] = Math.min(255, (r + glow) * 255);
                image.data[index + 1] = Math.min(255, (g + glow * 0.92) * 255);
                image.data[index + 2] = Math.min(255, (b + glow * 0.75) * 255);
                image.data[index + 3] = 255;
            }
        }
        ctx.putImageData(image, 0, 0);
        faces.push(canvas);
    }
    const cube = new THREE.CubeTexture(faces);
    cube.colorSpace = THREE.SRGBColorSpace;
    cube.needsUpdate = true;
    const generator = new THREE.PMREMGenerator(renderer);
    const target = generator.fromCubemap(cube);
    cube.dispose();
    generator.dispose();
    return {texture: target.texture, dispose() { target.dispose(); }};
}
