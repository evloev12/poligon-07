import * as THREE from 'three';

export function createWeaponModel() {
    const group = new THREE.Group();
    group.name = 'tactical-carbine';

    let seed = 41707;
    function random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
    // Shared materials & canvas texture helpers
    const sharedMatOpts = { depthTest: true, depthWrite: true };

    // Generate Canvas Textures for brushed steel and fine polymer grain
    function createBrushedSteelTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 256;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#b0b3b5';
        ctx.fillRect(0, 0, 256, 256);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
        for (let i = 0; i < 120; i++) {
            const y = random() * 256;
            ctx.fillRect(0, y, 256, 1 + random() * 1.5);
        }
        ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
        for (let i = 0; i < 80; i++) {
            const x = random() * 256;
            ctx.fillRect(x, 0, 1 + random() * 2, 256);
        }
        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(2, 6);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }

    function createPolymerTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#b3ad9e';
        ctx.fillRect(0, 0, 128, 128);
        const imgData = ctx.getImageData(0, 0, 128, 128);
        const data = imgData.data;
        for (let i = 0; i < data.length; i += 4) {
            const noise = (random() - 0.5) * 16;
            data[i] = Math.min(255, Math.max(0, 179 + noise));
            data[i+1] = Math.min(255, Math.max(0, 173 + noise));
            data[i+2] = Math.min(255, Math.max(0, 158 + noise));
        }
        ctx.putImageData(imgData, 0, 0);
        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(4, 4);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }

    const steelTex = createBrushedSteelTexture();
    const polymerTex = createPolymerTexture();
    const steelMicro=steelTex.clone();steelMicro.colorSpace=THREE.NoColorSpace;
    const polymerMicro=polymerTex.clone();polymerMicro.colorSpace=THREE.NoColorSpace;

    const upperReceiverMat = new THREE.MeshStandardMaterial({
        color: 0x424c53,
        envMapIntensity: 0.8,
        roughness: 0.48,
        metalness: 0.88,
        map: steelTex, bumpMap:steelMicro, bumpScale:.0006,
        ...sharedMatOpts
    });

    const lowerPolymerMat = new THREE.MeshStandardMaterial({
        color: 0x837b65,
        envMapIntensity: 0.25, // Dark olive / tan textured polymer tone
        roughness: 0.88,
        metalness: 0.0,
        map: polymerTex, bumpMap:polymerMicro, bumpScale:.0012,
        ...sharedMatOpts
    });

    const barrelMat = new THREE.MeshStandardMaterial({
        color: 0x42484d,
        envMapIntensity: 0.75,
        roughness: 0.34,
        metalness: 0.8,
        ...sharedMatOpts
    });

    const accentMat = new THREE.MeshStandardMaterial({
        color: 0x30363b,
        envMapIntensity: 0.5,
        roughness: 0.5,
        metalness: 0.4,
        ...sharedMatOpts
    });

    const safetyOrangeMat = new THREE.MeshStandardMaterial({
        color: 0xe65c00,
        roughness: 0.4,
        metalness: 0.1,
        ...sharedMatOpts
    });

    // Reusable geometries to stay well within 40-90 mesh budget & cache geos
    const boxGeoCache = new Map();
    function getBoxGeo(w, h, d) {
        const key = `${w}_${h}_${d}`;
        if (!boxGeoCache.has(key)) {
            const b = Math.min(0.0035, w / 5, h / 5, d / 5);
            const shape = new THREE.Shape();
            shape.moveTo(-w / 2 + b, -h / 2 + b); shape.lineTo(w / 2 - b, -h / 2 + b);
            shape.lineTo(w / 2 - b, h / 2 - b); shape.lineTo(-w / 2 + b, h / 2 - b); shape.closePath();
            const geo = new THREE.ExtrudeGeometry(shape, {depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2, steps: 1, curveSegments: 1});
            geo.translate(0, 0, -d / 2 + b);
            const pos = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
            for (let i = 0; i < uv.count; i++) {
                const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
                if (nx >= ny && nx >= nz) uv.setXY(i, pos.getZ(i) * 4, pos.getY(i) * 4);
                else if (ny >= nz) uv.setXY(i, pos.getX(i) * 4, pos.getZ(i) * 4);
                else uv.setXY(i, pos.getX(i) * 4, pos.getY(i) * 4);
            }
            boxGeoCache.set(key, geo);
        }
        return boxGeoCache.get(key);
    }

    const cylGeoCache = new Map();
    function getCylGeo(rt, rb, h, s) {
        const key = `${rt}_${rb}_${h}_${s}`;
        if (!cylGeoCache.has(key)) {
            const geo = new THREE.CylinderGeometry(rt, rb, h, s);
            geo.rotateX(Math.PI / 2);
            cylGeoCache.set(key, geo);
        }
        return cylGeoCache.get(key);
    }

    let meshCount = 0;

    function addMesh(geo, mat, parent = group, px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0) {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(px, py, pz);
        mesh.rotation.set(rx, ry, rz);
        mesh.renderOrder = 100;
        parent.add(mesh);
        meshCount++;
        return mesh;
    }

    // --- 1. UPPER RECEIVER & TOP RAIL ---
    // Main upper receiver block (beveled / profiled)
    addMesh(getBoxGeo(0.065, 0.07, 0.28), upperReceiverMat, group, 0, 0.04, -0.05);
    // Upper flat top accessory rail
    addMesh(getBoxGeo(0.045, 0.015, 0.32), accentMat, group, 0, 0.08, -0.05);

    // Rail teeth using InstancedMesh or simple loop (teeth: ~12 teeth)
    const railToothGeo = getBoxGeo(0.046, 0.006, 0.012);
    const railInstanced = new THREE.InstancedMesh(railToothGeo, accentMat, 16);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 16; i++) {
        dummy.position.set(0, 0.089, -0.18 + i * 0.02);
        dummy.updateMatrix();
        railInstanced.setMatrixAt(i, dummy.matrix);
    }
    railInstanced.instanceMatrix.needsUpdate = true;
    railInstanced.renderOrder = 100;
    group.add(railInstanced);
    meshCount++;

    // --- 2. LOWER RECEIVER & PISTOL GRIP ---
    addMesh(getBoxGeo(0.06, 0.075, 0.22), lowerPolymerMat, group, 0, -0.015, -0.02);
    // Ejection port recess & dust cover detail
    addMesh(getBoxGeo(0.01, 0.035, 0.08), accentMat, group, 0.033, 0.045, -0.02);
    addMesh(getBoxGeo(0.004, 0.028, 0.07), upperReceiverMat, group, 0.035, 0.045, -0.02);

    // Charging handle at rear of receiver
    addMesh(getBoxGeo(0.04, 0.025, 0.04), accentMat, group, 0, 0.055, 0.1);

    // Ergonomic angled pistol grip with subtle ribbed texture lines
    const grip = addMesh(getBoxGeo(0.052, 0.13, 0.07), lowerPolymerMat, group, 0, -0.1, 0.11, -0.28, 0, 0);
    // Grip ribs (4 horizontal ridges)
    for (let i = 0; i < 4; i++) {
        addMesh(getBoxGeo(0.054, 0.008, 0.072), accentMat, grip, 0, -0.04 + i * 0.025, 0.005);
    }

    // Trigger & Trigger guard
    addMesh(getBoxGeo(0.012, 0.05, 0.02), accentMat, group, 0, -0.06, 0.04, 0.3, 0, 0);
    const guardGeo = new THREE.TorusGeometry(0.035, 0.0035, 8, 24);
    guardGeo.scale(1.4, 0.65, 1); guardGeo.rotateY(Math.PI / 2);
    addMesh(guardGeo, accentMat, group, 0, -0.063, 0.055);

    // Tiny safety selector switch with orange dot indicator
    addMesh(getCylGeo(0.01, 0.01, 0.02, 12), accentMat, group, 0.034, -0.01, 0.07, 0, Math.PI / 2, 0);
    addMesh(getBoxGeo(0.006, 0.006, 0.006), safetyOrangeMat, group, 0.039, -0.01, 0.075);

    // --- 3. BARREL & HANDGUARD ---
    // Dark olive textured polymer handguard (octagonal / vented profile)
    addMesh(getBoxGeo(0.062, 0.066, 0.32), lowerPolymerMat, group, 0, 0.03, -0.24);

    // Handguard vent slot insets (3 rows on sides)
    for (let i = 0; i < 4; i++) {
        const zPos = -0.36 + i * 0.07;
        addMesh(getBoxGeo(0.066, 0.012, 0.035), accentMat, group, 0, 0.03, zPos);
        addMesh(getBoxGeo(0.012, 0.045, 0.035), accentMat, group, 0.032, 0.03, zPos);
        addMesh(getBoxGeo(0.012, 0.045, 0.035), accentMat, group, -0.032, 0.03, zPos);
    }

    // Steel barrel extending past handguard
    addMesh(getCylGeo(0.018, 0.018, 0.22, 16), barrelMat, group, 0, 0.03, -0.48);
    // Round muzzle device / compensator
    addMesh(getCylGeo(0.022, 0.022, 0.07, 16), upperReceiverMat, group, 0, 0.03, -0.61);

    // Screw heads on handguard and body (small accent cubes/cylinders)
    for (let side of [-0.033, 0.033]) {
        for (let sz of [-0.2, -0.3, -0.4]) {
            addMesh(getCylGeo(0.004, 0.004, 0.006, 8), accentMat, group, side, 0.03, sz, 0, Math.PI / 2, 0);
        }
    }

    // --- 4. SIGHTS / OPTIC ---
    // Compact tactical optic / red-dot profile with open sight picture
    addMesh(getBoxGeo(0.045, 0.008, 0.085), accentMat, group, 0, 0.098, -0.05);
    for (const x of [-0.019, 0.019]) addMesh(getBoxGeo(0.007, 0.038, 0.055), upperReceiverMat, group, x, 0.118, -0.05);
    addMesh(getBoxGeo(0.045, 0.008, 0.055), upperReceiverMat, group, 0, 0.141, -0.05);
    const lensMat = new THREE.MeshPhysicalMaterial({color: 0x87a0a1, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false, envMapIntensity: 1.1});
    const lensGeo = new THREE.PlaneGeometry(0.03, 0.028);
    addMesh(lensGeo, lensMat, group, 0, 0.12, -0.021);
    // Front and rear backup iron sights
    addMesh(getBoxGeo(0.022, 0.03, 0.02), upperReceiverMat, group, 0, 0.1, -0.22);
    addMesh(getBoxGeo(0.022, 0.03, 0.02), upperReceiverMat, group, 0, 0.1, 0.08);

    // --- 5. MAGAZINE ---
    // Ribbed slightly curved magazine inserted into lower receiver
    const magazineGroup = new THREE.Group();
    magazineGroup.name = 'weapon-magazine';
    const magBody = addMesh(getBoxGeo(0.054, 0.19, 0.075), lowerPolymerMat, magazineGroup, 0, -0.09, 0, 0.15, 0, 0);
    // Magazine surface reinforcement ribs
    for (let r = 0; r < 5; r++) {
        addMesh(getBoxGeo(0.056, 0.01, 0.078), accentMat, magBody, 0, -0.07 + r * 0.035, 0);
    }
    magazineGroup.position.set(0, -0.05, -0.04);
    group.add(magazineGroup);

    // --- 6. ADJUSTABLE STOCK / SHOULDERPAD ---
    const stockGroup = new THREE.Group();
    stockGroup.name = 'weapon-stock';
    // Buffer tube
    addMesh(getCylGeo(0.022, 0.022, 0.16, 12), barrelMat, stockGroup, 0, 0.04, 0.2);
    // Adjustable polymer stock body (partly extending out of view towards camera)
    addMesh(getBoxGeo(0.055, 0.085, 0.14), lowerPolymerMat, stockGroup, 0, 0.03, 0.26);
    // Rubberized shoulder pad buttplate
    addMesh(getBoxGeo(0.058, 0.095, 0.02), accentMat, stockGroup, 0, 0.03, 0.33);
    group.add(stockGroup);

    // A soft star-shaped flash, generated locally rather than a white polygon.
    const flashCanvas = document.createElement('canvas');
    flashCanvas.width = flashCanvas.height = 128;
    const f = flashCanvas.getContext('2d');
    const glow = f.createRadialGradient(64, 64, 0, 64, 64, 63);
    glow.addColorStop(0, 'rgba(255,255,235,1)'); glow.addColorStop(.16, 'rgba(255,241,190,.95)');
    glow.addColorStop(.4, 'rgba(255,172,55,.6)'); glow.addColorStop(1, 'rgba(255,110,12,0)');
    f.fillStyle = glow; f.fillRect(0, 0, 128, 128);
    f.fillStyle = 'rgba(255,246,207,0.9)'; f.beginPath();
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, r = i % 2 === 0 ? 48 : 10; const x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r; if (i === 0) f.moveTo(x, y); else f.lineTo(x, y); } f.closePath(); f.fill();
    const flashTexture = new THREE.CanvasTexture(flashCanvas); flashTexture.colorSpace = THREE.SRGBColorSpace;
    const flashMaterial = new THREE.MeshBasicMaterial({map: flashTexture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false});
    const flashGroup = new THREE.Group(); flashGroup.name = 'muzzle-flash'; flashGroup.visible = false; flashGroup.position.set(0, .03, -.66);
    const flashGeo = new THREE.PlaneGeometry(.2, .2);
    const flash = new THREE.Mesh(flashGeo, flashMaterial); flash.renderOrder = 200; flashGroup.add(flash);
    group.add(flashGroup);

    // Ensure all descendants belong to camera layer 1
    group.traverse(obj => obj.layers.set(1));


    return {
        group,
        muzzleFlash: flashGroup,
        magazine: magazineGroup,
        update(dt, { recoil = 0, reloading = false, reloadProgress = 0 } = {}) {
            // Dynamic reload magazine animation translation & rotation
            if (reloading) {
                // Drop magazine out slightly and tilt
                magazineGroup.position.set(0, -0.05 - Math.sin(reloadProgress * Math.PI) * 0.12, -0.04 + Math.sin(reloadProgress * Math.PI) * 0.04);
                magazineGroup.rotation.x = 0.15 + Math.sin(reloadProgress * Math.PI) * 0.35;
            } else {
                magazineGroup.position.set(0, -0.05, -0.04);
                magazineGroup.rotation.x = 0.15;
            }
        },
        dispose() {
            const geos = new Set([...boxGeoCache.values(), ...cylGeoCache.values()]);
            const mats = new Set();
            group.traverse(object => {
                if (object.geometry) geos.add(object.geometry);
                if (object.material) mats.add(object.material);
                if (object.isInstancedMesh) object.dispose();
            });
            geos.forEach(geo => geo.dispose());
            mats.forEach(mat => mat.dispose());
            steelTex.dispose(); polymerTex.dispose(); steelMicro.dispose(); polymerMicro.dispose(); flashTexture.dispose();
        }
    };
}
