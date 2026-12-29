import * as THREE from 'three';

export function createBalcony(group, materials, colliders) {
    const surfaces = [];
    const ramps = [];
    const height = 3.2;
    const deckMat = materials.balconyMat;
    const steelMat = materials.wallTopMat;
    const batches = new Map();
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const dummy = new THREE.Object3D();

    function boxGeometry(w, h, d) {
        const geo = new THREE.BoxGeometry(w, h, d);
        const uv = geo.attributes.uv;
        const normal = geo.attributes.normal;
        for (let i = 0; i < uv.count; i++) {
            const u = Math.abs(normal.getX(i)) > 0.5 ? d : w;
            const v = Math.abs(normal.getY(i)) > 0.5 ? d : h;
            uv.setXY(i, uv.getX(i) * u / 2, uv.getY(i) * v / 2);
        }
        return geo;
    }
    function instance(w, h, d, x, y, z, material = steelMat, angle = 0) {
        if (!batches.has(material)) batches.set(material, []);
        dummy.position.set(x, y, z);
        dummy.rotation.set(angle, 0, 0);
        dummy.scale.set(w, h, d);
        dummy.updateMatrix();
        batches.get(material).push(dummy.matrix.clone());
    }
    function collider(w, h, d, x, y, z) {
        colliders.push(new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, y, z), new THREE.Vector3(w, h, d)));
    }
    function slab(minX, maxX, minZ, maxZ, record = true) {
        const w = maxX - minX, d = maxZ - minZ;
        const x = (minX + maxX) / 2, z = (minZ + maxZ) / 2;
        const mesh = new THREE.Mesh(boxGeometry(w, 0.24, d), deckMat);
        mesh.position.set(x, height - 0.12, z);
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
        collider(w, 0.24, d, x, height - 0.12, z);
        if (record) surfaces.push({kind: 'flat', minX, maxX, minZ, maxZ, height});
    }
    slab(-47.4, 47.4, -31.4, -28);
    slab(-47.4, 47.4, 28, 31.4);
    slab(-47.4, -44, -28, 28);
    slab(44, 47.4, -28, 28);
    // Bridge sections meet the deck edge without overlapping coplanar top faces.
    slab(-44, -39.7, -15, -12);
    slab(39.7, 44, 12, 15);

    const westRamp = {kind: 'ramp', minX: -43.3, maxX: -39.7, minZ: -12, maxZ: 2, axis: 'z', heightAtMin: height, heightAtMax: 0, thickness: 0.18};
    const eastRamp = {kind: 'ramp', minX: 39.7, maxX: 43.3, minZ: -2, maxZ: 12, axis: 'z', heightAtMin: 0, heightAtMax: height, thickness: 0.18};
    for (const ramp of [westRamp, eastRamp]) {
        surfaces.push(ramp);
        ramps.push(ramp);
        const w = ramp.maxX - ramp.minX, length = ramp.maxZ - ramp.minZ;
        const x = (ramp.minX + ramp.maxX) / 2, z = (ramp.minZ + ramp.maxZ) / 2;
        const geo = boxGeometry(w, ramp.thickness, length);
        const vertices = geo.attributes.position;
        for (let i = 0; i < vertices.count; i++) {
            const t = (vertices.getZ(i) + length / 2) / length;
            const top = ramp.heightAtMin + (ramp.heightAtMax - ramp.heightAtMin) * t;
            vertices.setY(i, vertices.getY(i) - ramp.thickness / 2 + top);
        }
        vertices.needsUpdate = true;
        geo.computeVertexNormals();
        geo.computeBoundingBox();
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, deckMat);
        mesh.position.set(x, 0, z);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.userData.rampSurface = ramp;
        group.add(mesh);
        const angle = Math.atan2(ramp.heightAtMin - ramp.heightAtMax, length);
        const slopeLength = Math.hypot(length, height);
        for (const side of [ramp.minX + 0.08, ramp.maxX - 0.08]) {
            instance(0.12, 0.22, slopeLength, side, height / 2 - 0.14, z, steelMat, angle);
        }
        // Thin anti-slip strips share one draw call, and do not jolt the camera.
        for (let i = 0; i <= 28; i++) {
            const t = i / 28;
            const y = ramp.heightAtMin + (ramp.heightAtMax - ramp.heightAtMin) * t;
            instance(w - 0.28, 0.012, 0.055, x, y + 0.008, ramp.minZ + t * length, steelMat, angle);
        }
        // A few orange riser markers make both approaches readable from ground level.
        const lowZ = ramp.heightAtMin === 0 ? ramp.minZ : ramp.maxZ;
        for (let i = -1; i <= 1; i++) instance(0.45, 0.012, 0.14, x + i * 0.8, 0.012, lowZ, materials.orangeAccentMat);
    }

    // Railings stop at corners so the walking circuit remains continuous.
    const railSegments = [
        ['x', -44, -4, -28], ['x', 4, 44, -28],
        ['x', -44, -4, 28], ['x', 4, 44, 28],
        ['z', -28, -17, -44], ['z', -10, 28, -44],
        ['z', -28, 10, 44], ['z', 17, 28, 44]
    ];
    for (const [axis, min, max, edge] of railSegments) {
        const length = max - min, middle = (min + max) / 2;
        const alongX = axis === 'x';
        const x = alongX ? middle : edge, z = alongX ? edge : middle;
        instance(alongX ? length : 0.08, 0.08, alongX ? 0.08 : length, x, 4.16, z);
        instance(alongX ? length : 0.05, 0.05, alongX ? 0.05 : length, x, 3.68, z);
        const count = Math.ceil(length / 2.5);
        for (let i = 0; i <= count; i++) {
            const p = min + length * i / count;
            instance(0.08, 1, 0.08, alongX ? p : edge, 3.7, alongX ? edge : p);
            instance(0.1, 0.12, 0.1, alongX ? p : edge, 4.04, alongX ? edge : p, materials.orangeAccentMat);
        }
        collider(alongX ? length : 0.16, 1, alongX ? 0.16 : length, x, 3.7, z);
    }
    // The two wide drop openings have painted edges but no invisible barrier.
    for (const z of [-28, 28]) {
        for (const x of [-4.2, 4.2]) instance(0.22, 0.015, 1, x, 3.21, z + Math.sign(z) * 0.5, materials.orangeAccentMat);
    }
    // Visible structural columns and longitudinal beams underneath the decks.
    const columns = [];
    for(const x of [-46.5,46.5])for(const z of [-30.5,-20,-10,0,10,20,30.5])columns.push([x,z]);
    for(const z of [-30.5,30.5])for(const x of [-36,-24,-12,0,12,24,36])columns.push([x,z]);
    for(const [x,z]of columns){
        instance(.24,2.96,.24,x,1.48,z);instance(.45,.12,.45,x,.06,z,materials.crateMetalMat);collider(.24,2.96,.24,x,1.48,z);
    }
    for(const z of [-30.5,30.5]){instance(93,.2,.16,0,2.86,z);collider(93,.2,.16,0,2.86,z);}
    for(const x of [-46.5,46.5]){instance(.16,.2,61,x,2.86,0);collider(.16,.2,61,x,2.86,0);}
    for (const [material, transforms] of batches) {
        const mesh = new THREE.InstancedMesh(unitBox, material, transforms.length);
        transforms.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
        mesh.instanceMatrix.needsUpdate = true;
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        group.add(mesh);
    }
    return {surfaces, ramps, height};
}
