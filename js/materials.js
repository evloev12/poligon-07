import * as THREE from 'three';

// Procedural seeded PRNG (LCG)
function createSeededRandom(seed = 1337) {
    let s = seed;
    return function() {
        s = (s * 1664525 + 1013904223) | 0;
        return (s >>> 0) / 4294967296;
    };
}

function createNoiseTexture(width, height, type = 'concrete', seed = 42) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const rng = createSeededRandom(seed);

    if (type === 'concrete') {
        ctx.fillStyle = '#96978c';
        ctx.fillRect(0, 0, width, height);

        const imgData = ctx.getImageData(0, 0, width, height);
        const data = imgData.data;
        for (let i = 0; i < data.length; i += 4) {
            const n = (rng() - 0.5) * 16;
            data[i] = Math.min(255, Math.max(0, data[i] + n));
            data[i+1] = Math.min(255, Math.max(0, data[i+1] + n));
            data[i+2] = Math.min(255, Math.max(0, data[i+2] + n));
        }
        ctx.putImageData(imgData, 0, 0);

        // Broad smooth stains
        for (let i = 0; i < 6; i++) {
            const alpha = 0.03 + rng() * 0.04;
            const cx = rng() * width;
            const cy = rng() * height;
            const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, width * 0.5);
            grad.addColorStop(0, `rgba(45, 50, 58, ${alpha})`);
            grad.addColorStop(1, 'rgba(45, 50, 58, 0)');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, width, height);
        }

        // Horizontal formwork seams
        ctx.strokeStyle = 'rgba(40, 45, 52, 0.22)';
        ctx.lineWidth = 2;
        for (let y = 0; y < height; y += 512) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(width, y);
            ctx.stroke();
        }

        // Casting tie holes and porous aggregate, at a scale of three metres per tile.
        for(const px of [90,width-90])for(const py of [110,height-110]){
            const hole=ctx.createRadialGradient(px,py,1,px,py,5);hole.addColorStop(0,'rgba(35,34,29,.5)');hole.addColorStop(.65,'rgba(53,52,46,.25)');hole.addColorStop(1,'rgba(165,162,147,0)');ctx.fillStyle=hole;ctx.fillRect(px-6,py-6,12,12);
        }
        for(let i=0;i<5200;i++){const x=rng()*width,y=rng()*height;ctx.fillStyle=i%3===0?'rgba(230,225,201,.12)':'rgba(43,43,34,.10)';ctx.fillRect(x,y,.6+rng()*2,.6+rng()*1.5);}
        for(let i=0;i<20;i++){const x=rng()*width,y=rng()*height,r=20+rng()*120;const stain=ctx.createRadialGradient(x,y,0,x,y,r);stain.addColorStop(0,'rgba(89,76,51,.045)');stain.addColorStop(1,'rgba(89,76,51,0)');ctx.fillStyle=stain;ctx.fillRect(x-r,y-r,r*2,r*2);}
    } else if (type === 'floor') {
        ctx.fillStyle = '#85877d';
        ctx.fillRect(0, 0, width, height);

        const imgData = ctx.getImageData(0, 0, width, height);
        const data = imgData.data;
        for (let i = 0; i < data.length; i += 4) {
            const n = (rng() - 0.5) * 18;
            data[i] = Math.min(255, Math.max(0, data[i] + n + 4));
            data[i+1] = Math.min(255, Math.max(0, data[i+1] + n + 2));
            data[i+2] = Math.min(255, Math.max(0, data[i+2] + n - 2));
        }
        ctx.putImageData(imgData, 0, 0);

        // Four-metre slab joints rather than a dense artificial grid.
        ctx.strokeStyle = 'rgba(45, 48, 45, 0.45)';
        ctx.lineWidth = 3;
        ctx.strokeRect(0, 0, width, height);
        for (let i = 0; i < 8; i++) {
            const x = rng() * width, y = rng() * height, radius = 80 + rng() * 260;
            const cloud = ctx.createRadialGradient(x,y,0,x,y,radius);
            cloud.addColorStop(0,'rgba(55,52,44,0.055)');cloud.addColorStop(1,'rgba(55,52,44,0)');
            ctx.fillStyle=cloud;ctx.fillRect(0,0,width,height);
        }

        // Hairline cracks & tire scuffs
        ctx.strokeStyle = 'rgba(35, 37, 30, 0.19)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 6; i++) {
            ctx.beginPath();
            let cx = rng() * width;
            let cy = rng() * height;
            ctx.moveTo(cx, cy);
            for (let j = 0; j < 4; j++) {
                cx += (rng() - 0.5) * 120;
                cy += (rng() - 0.5) * 120;
                ctx.lineTo(cx, cy);
            }
            ctx.stroke();
        }

    } else if (type === 'wood') {
        ctx.fillStyle = '#7a5234';
        ctx.fillRect(0, 0, width, height);

        // Individual planks with distinct color variation & grain
        const plankHeight = height / 6;
        for (let py = 0; py < height; py += plankHeight) {
            const shadeVar = (rng() - 0.5) * 25;
            ctx.fillStyle = `rgb(${Math.floor(120 + shadeVar)}, ${Math.floor(82 + shadeVar * 0.7)}, ${Math.floor(52 + shadeVar * 0.5)})`;
            ctx.fillRect(0, py + 1, width, plankHeight - 2);

            // Grain lines
            for (let y = py + 2; y < py + plankHeight - 2; y += 3) {
                ctx.strokeStyle = `rgba(50, 30, 15, ${0.1 + rng() * 0.15})`;
                ctx.lineWidth = 0.6;
                ctx.beginPath();
                const phase = rng() * Math.PI * 2;
                for (let x = 0; x <= width; x += 10) {
                    const lineY = y + Math.sin(x / 40 + phase) * 1.5;
                    if (x === 0) ctx.moveTo(x, lineY);
                    else ctx.lineTo(x, lineY);
                }
                ctx.stroke();
            }

            // A knot or two
            if (rng() > 0.5) {
                const kx = rng() * width;
                const ky = py + plankHeight / 2;
                ctx.fillStyle = 'rgba(35, 20, 10, 0.45)';
                ctx.beginPath();
                ctx.arc(kx, ky, 4 + rng() * 6, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Dark joint lines between planks
        ctx.strokeStyle = 'rgba(25, 15, 8, 0.85)';
        ctx.lineWidth = 2;
        for (let py = 0; py <= height; py += plankHeight) {
            ctx.beginPath();
            ctx.moveTo(0, py);
            ctx.lineTo(width, py);
            ctx.stroke();
        }

    } else if (type === 'paint') {
        ctx.fillStyle = '#f2f1eb';
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = 'rgba(85, 89, 82, 0.18)';
        for (let i = 0; i < 500; i++) {
            const x = rng() * width, y = rng() * height;
            ctx.fillRect(x, y, 0.5 + rng() * 2, 0.5 + rng() * 1.2);
        }
        ctx.strokeStyle = 'rgba(82, 87, 84, 0.12)';
        ctx.lineWidth = 0.6;
        for (let i = 0; i < 12; i++) {
            const x = rng() * width, y = rng() * height;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 3 + rng() * 12, y + rng() * 2); ctx.stroke();
        }
    } else if (type === 'metal') {
        ctx.fillStyle = '#656d78';
        ctx.fillRect(0, 0, width, height);

        // Brushed streaks
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        for (let i = 0; i < height; i += 2) {
            if (rng() > 0.3) {
                ctx.fillRect(0, i, width, 1);
            }
        }
        // Scuffs and wear
        ctx.strokeStyle = 'rgba(40, 45, 50, 0.35)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 5; i++) {
            ctx.beginPath();
            ctx.moveTo(rng() * width, 0);
            ctx.lineTo(rng() * width, height);
            ctx.stroke();
        }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = true;
    texture.anisotropy = 8;
    return texture;
}

function createBumpTexture(width, height, type = 'concrete', seed = 99) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const rng = createSeededRandom(seed);

    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, width, height);

    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    const intensity = type === 'concrete' ? 35 : (type === 'floor' ? 24 : 10);

    for (let i = 0; i < data.length; i += 4) {
        const val = 128 + (rng() - 0.5) * intensity;
        data[i] = val;
        data[i+1] = val;
        data[i+2] = val;
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.NoColorSpace;
    texture.generateMipmaps = true;
    texture.anisotropy = 8;
    return texture;
}

function createRoughnessTexture(width, height, seed = 55) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const rng = createSeededRandom(seed);

    ctx.fillStyle = '#e5fae5'; // gray225..255 range (base gray ~235)
    ctx.fillRect(0, 0, width, height);

    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
        const val = 235 + Math.floor(rng() * 20); // 235 to 255 -> high roughness >= 0.85 effective
        data[i] = val;
        data[i+1] = val;
        data[i+2] = val;
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.NoColorSpace;
    texture.generateMipmaps = true;
    texture.anisotropy = 8;
    return texture;
}

export function createArenaMaterials() {
    // Generate deterministic reusable textures (256x256 / 512x512)
    const concreteColor = createNoiseTexture(1024, 1024, 'concrete', 101);
    const concreteBump = createBumpTexture(512,512,'concrete',102);
    const concreteRough = createRoughnessTexture(256, 256, 103);

    const floorColor = createNoiseTexture(1024, 1024, 'floor', 201);
    const floorBump = createBumpTexture(512,512,'floor',202);

    const woodColor = createNoiseTexture(512, 512, 'wood', 301);
    const woodBump = woodColor.clone(); woodBump.colorSpace = THREE.NoColorSpace;

    const metalColor = createNoiseTexture(512, 512, 'metal', 401);
    const metalBump = createBumpTexture(256, 256, 'metal', 402);

    const paintColor = createNoiseTexture(256, 256, 'paint', 501);
    const paintBump = paintColor.clone();
    paintBump.colorSpace = THREE.NoColorSpace;

    const plateCanvas = document.createElement('canvas');
    plateCanvas.width = plateCanvas.height = 256;
    const plate = plateCanvas.getContext('2d');
    plate.fillStyle = '#717677';
    plate.fillRect(0, 0, 256, 256);
    plate.lineCap = 'round';
    for (let y = 8; y < 256; y += 16) {
        for (let x = 8; x < 256; x += 16) {
            const direction = ((x + y) / 16) % 2 === 0 ? 1 : -1;
            plate.strokeStyle = '#86908a';
            plate.lineWidth = 2;
            plate.beginPath();
            plate.moveTo(x - 3, y - 3 * direction);
            plate.lineTo(x + 3, y + 3 * direction);
            plate.stroke();
        }
    }
    const plateColor = new THREE.CanvasTexture(plateCanvas);
    plateColor.colorSpace = THREE.SRGBColorSpace;
    plateColor.wrapS = plateColor.wrapT = THREE.RepeatWrapping;
    plateColor.anisotropy = 4;
    const plateBump = plateColor.clone();
    plateBump.colorSpace = THREE.NoColorSpace;
    const balconyMat = new THREE.MeshStandardMaterial({
        map: plateColor,
        bumpMap: plateBump,
        bumpScale: 0.005,
        roughness: 0.72,
        metalness: 0.45
    });

    const contactCanvas = document.createElement('canvas');
    contactCanvas.width = contactCanvas.height = 128;
    const contact = contactCanvas.getContext('2d');
    const image = contact.createImageData(128, 128);
    for (let y = 0; y < 128; y++) {
        for (let x = 0; x < 128; x++) {
            const edge = Math.max(Math.abs(x - 63.5), Math.abs(y - 63.5)) / 64;
            const alpha = 1 - THREE.MathUtils.smoothstep(edge, 0.62, 1);
            image.data[(y * 128 + x) * 4 + 3] = Math.round(alpha * 255);
        }
    }
    contact.putImageData(image, 0, 0);
    const contactTexture = new THREE.CanvasTexture(contactCanvas);
    const contactMat = new THREE.MeshBasicMaterial({map: contactTexture, transparent: true, opacity: 0.18, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1});

    const groundMat = new THREE.MeshStandardMaterial({
        map: floorColor,
        envMapIntensity: 0.1,
        bumpMap: floorBump,
        bumpScale: 0.018,
        roughnessMap: concreteRough,
        roughness: 1.0,
        metalness: 0.0
    });

    const wallMat = new THREE.MeshStandardMaterial({
        map: concreteColor,
        envMapIntensity: 0.1,
        bumpMap: concreteBump,
        bumpScale: 0.018,
        roughnessMap: concreteRough,
        roughness: 1.0,
        metalness: 0.0
    });

    const wallTopMat = new THREE.MeshStandardMaterial({
        map: metalColor,
        envMapIntensity: 0.55,
        bumpMap: metalBump,
        bumpScale: 0.005,
        roughness: 0.5,
        metalness: 0.3
    });

    const orangeAccentMat = new THREE.MeshStandardMaterial({
        color: 0x987143, map: paintColor, bumpMap: paintBump, bumpScale: 0.0025,
        roughness: 0.62,
        metalness: 0.3
    });

    const tealAccentMat = new THREE.MeshStandardMaterial({
        color: 0x607166, map: paintColor, bumpMap: paintBump, bumpScale: 0.0025,
        roughness: 0.62,
        metalness: 0.3
    });

    const crateWoodMat = new THREE.MeshStandardMaterial({
        map: woodColor,
        bumpMap: woodBump,
        bumpScale: 0.005,
        roughness: 0.8,
        metalness: 0.0
    });

    const crateMetalMat = new THREE.MeshStandardMaterial({
        map: metalColor,
        envMapIntensity: 0.55,
        bumpMap: metalBump,
        bumpScale: 0.005,
        roughness: 0.5,
        metalness: 0.3
    });

    const floorLaneMat = new THREE.MeshStandardMaterial({
        color: 0xdbd1b4, map: paintColor,
        roughness: 0.85,
        metalness: 0.0
    });

    const safetyStripeMat = new THREE.MeshStandardMaterial({
        color: 0xb58b43,
        roughness: 0.6,
        metalness: 0.1
    });

    const textures = [
        concreteColor, concreteBump, concreteRough, plateColor, plateBump, contactTexture, paintColor, paintBump,
        floorColor, floorBump,
        woodColor, woodBump,
        metalColor, metalBump
    ];

    const materials = [
        contactMat, balconyMat, groundMat, wallMat, wallTopMat, orangeAccentMat, tealAccentMat,
        crateWoodMat, crateMetalMat, floorLaneMat, safetyStripeMat
    ];

    return {
        contactMat,
        balconyMat,
        groundMat,
        wallMat,
        wallTopMat,
        orangeAccentMat,
        tealAccentMat,
        crateWoodMat,
        crateMetalMat,
        floorLaneMat,
        safetyStripeMat,
        dispose() {
            textures.forEach(t => t.dispose());
            materials.forEach(m => m.dispose());
        }
    };
}
