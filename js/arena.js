import * as THREE from 'three';
import { createArenaMaterials } from './materials.js';
import { createBalcony } from './balcony.js';
import { createSky } from './sky.js';
import { createArenaDetails } from './arena-details.js';

// Helper to create box geometry with actual dimensions and correct per-face UV mapping
function makeBoxGeometry(w, h, d, tileSize = 3) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv;
    const normals = geo.attributes.normal;
    // Face normals distinguish coincident corner vertices without distorting UVs.
    for (let i = 0; i < uv.count; i++) {
        const faceIsX = Math.abs(normals.getX(i)) > 0.5;
        const faceIsY = Math.abs(normals.getY(i)) > 0.5;
        const spanU = faceIsX ? d : w;
        const spanV = faceIsY ? d : h;
        uv.setXY(i, uv.getX(i) * spanU / tileSize, uv.getY(i) * spanV / tileSize);
    }
    return geo;
}

function makeBeveledBoxGeometry(w, h, d, tileSize = 3) {
    const b = Math.min(0.035, w / 8, h / 8, d / 8);
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2 + b, -h / 2 + b);
    shape.lineTo(w / 2 - b, -h / 2 + b);
    shape.lineTo(w / 2 - b, h / 2 - b);
    shape.lineTo(-w / 2 + b, h / 2 - b);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {depth: d - b * 2, steps: 1, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 1});
    geo.translate(0, 0, -d / 2 + b);
    const pos = geo.attributes.position, normal = geo.attributes.normal, uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
        const nx = Math.abs(normal.getX(i)), ny = Math.abs(normal.getY(i)), nz = Math.abs(normal.getZ(i));
        if (nx >= ny && nx >= nz) uv.setXY(i, pos.getZ(i) / tileSize, pos.getY(i) / tileSize);
        else if (ny >= nz) uv.setXY(i, pos.getX(i) / tileSize, pos.getZ(i) / tileSize);
        else uv.setXY(i, pos.getX(i) / tileSize, pos.getY(i) / tileSize);
    }
    return geo;
}

export function createArena(scene) {
    const colliders = [];
    const spawn = new THREE.Vector3(0, 1.75, 20);

    // Group to hold all arena meshes for easy disposal
    const arenaGroup = new THREE.Group();
    scene.add(arenaGroup);
    const skyMaterial = createSky(arenaGroup);

    // Initialize Material Factory
    const materials = createArenaMaterials();

    const hemiLight = new THREE.HemisphereLight(0xc6def4, 0x514b3e, .72);
    hemiLight.position.set(0, 50, 0);
    arenaGroup.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xffedcf, 3.0);
    dirLight.position.set(35, 45, 25);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 160;
    const d = 60;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    dirLight.shadow.bias = -0.00015;
    dirLight.shadow.normalBias = 0.012;
    arenaGroup.add(dirLight);

    // 96x64 Ground with repeated UV mapping across 96x64m (UVrepeat24x16)
    const groundGeo = new THREE.PlaneGeometry(96, 64, 24, 16);
    groundGeo.rotateX(-Math.PI / 2);
    const uvAttribute = groundGeo.attributes.uv;
    for (let i = 0; i < uvAttribute.count; i++) {
        uvAttribute.setX(i, uvAttribute.getX(i) * 24);
        uvAttribute.setY(i, uvAttribute.getY(i) * 16);
    }
    const ground = new THREE.Mesh(groundGeo, materials.groundMat);
    ground.receiveShadow = true;
    arenaGroup.add(ground);

    const laneConfigs = [
        { x: 0, z: 0, w: 88, d: 0.12 },
        { x: 0, z: 0, w: 0.12, d: 56 },
        { x: 0, z: -16, w: 32, d: 0.12 },
        { x: 0, z: 16, w: 32, d: 0.12 },
        { x: -16, z: 0, w: 0.12, d: 32 },
        { x: 16, z: 0, w: 0.12, d: 32 }
    ];
    laneConfigs.forEach(cfg => {
        const laneGeo = makeBoxGeometry(cfg.w, 0.02, cfg.d);
        const lane = new THREE.Mesh(laneGeo, materials.floorLaneMat);
        lane.position.set(cfg.x, 0.012, cfg.z);
        lane.receiveShadow = true;
        arenaGroup.add(lane);
    });

    // Dashed safety accents along perimeter loop (using unitBox for trims)
    const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let x=-44;x<=44;x+=4) {
        if(Math.abs(x)<4)continue;
        for(const z of [-26,26]){const dash=new THREE.Mesh(unitBoxGeo,materials.safetyStripeMat);dash.scale.set(.8,.025,.3);dash.position.set(x,.015,z);arenaGroup.add(dash);}
    }
    for(let z=-24;z<=24;z+=4)for(const x of [-42,42]){const dash=new THREE.Mesh(unitBoxGeo,materials.safetyStripeMat);dash.scale.set(.3,.025,.8);dash.position.set(x,.015,z);arenaGroup.add(dash);}

    // Perimeter Walls (96x64 area, height 6.4, thickness 1) using makeBoxGeometry with actual dimensions
    const wallHeight = 6.4;
    const halfWidth = 48, halfDepth = 32;

    const wallConfigs = [
        { x: 0, z: -halfDepth, w: halfWidth*2, h: wallHeight, d: 1 }, // North
        { x: 0, z: halfDepth, w: halfWidth*2, h: wallHeight, d: 1 },  // South
        { x: -halfWidth, z: 0, w: 1, h: wallHeight, d: 64 },  // West
        { x: halfWidth, z: 0, w: 1, h: wallHeight, d: 64 }   // East
    ];

    wallConfigs.forEach(cfg => {
        const wGeo = makeBoxGeometry(cfg.w, cfg.h, cfg.d);
        const mesh = new THREE.Mesh(wGeo, materials.wallMat);
        mesh.position.set(cfg.x, cfg.h / 2, cfg.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        arenaGroup.add(mesh);

        // Concrete foundation band at base of walls
        const foundGeo = makeBoxGeometry(cfg.w + 0.1, 0.4, cfg.d + 0.1);
        const foundation = new THREE.Mesh(foundGeo, materials.wallTopMat);
        foundation.position.set(cfg.x, 0.2, cfg.z);
        arenaGroup.add(foundation);

        // Dark wall top caps
        const topGeo = makeBoxGeometry(cfg.w + 0.1, 0.3, cfg.d + 0.1);
        const topMesh = new THREE.Mesh(topGeo, materials.wallTopMat);
        topMesh.position.set(cfg.x, wallHeight + 0.15, cfg.z);
        topMesh.castShadow = true;
        arenaGroup.add(topMesh);

        // Add collider box for main wall
        const box = new THREE.Box3();
        box.setFromCenterAndSize(mesh.position, new THREE.Vector3(cfg.w, cfg.h, cfg.d));
        box.isBoundary = true;
        colliders.push(box);

        // Buttresses and trims
        const isHorizontal = cfg.w > cfg.d;
        const length = isHorizontal ? cfg.w : cfg.d;
        for (let p = -length / 2 + 8; p < length / 2; p += 16) {
            const bx = isHorizontal ? cfg.x + p : cfg.x;
            const bz = isHorizontal ? cfg.z : cfg.z + p;

            const bw = isHorizontal ? 1.2 : 0.6;
            const bd = isHorizontal ? 0.6 : 1.2;
            const bh = wallHeight - 0.5;
            const buttressGeo = makeBoxGeometry(bw, bh, bd);
            const buttress = new THREE.Mesh(buttressGeo, materials.wallMat);
            const pushIn = isHorizontal ? (cfg.z < 0 ? 0.3 : -0.3) : (cfg.x < 0 ? 0.3 : -0.3);
            buttress.position.set(bx + (isHorizontal ? 0 : pushIn), bh / 2, bz + (isHorizontal ? pushIn : 0));
            buttress.castShadow = true;
            arenaGroup.add(buttress);

            // Thin wall panel seam accent & low-poly beveled trim (using unitBox scaled)
            const trim = new THREE.Mesh(unitBoxGeo, materials.orangeAccentMat);
            if (isHorizontal) {
                trim.scale.set(3, 0.5, 0.05);
                trim.position.set(bx, 2.5, bz + (cfg.z < 0 ? 0.53 : -0.53));
            } else {
                trim.scale.set(0.05, 0.5, 3);
                trim.position.set(bx + (cfg.x < 0 ? 0.53 : -0.53), 2.5, bz);
            }
            arenaGroup.add(trim);
        }
    });

    // Gate on north inner wall with ribs
    const gateGeo = makeBoxGeometry(8, 4, 0.4);
    const closedGate = new THREE.Mesh(gateGeo, materials.tealAccentMat);
    closedGate.position.set(0, 2, -31.3);
    closedGate.castShadow = true;
    arenaGroup.add(closedGate);

    // Gate vertical ribs for visual detail
    const ribGeo = makeBoxGeometry(0.3, 3.8, 0.45);
    for (let rx = -3; rx <= 3; rx += 1.5) {
        const rib = new THREE.Mesh(ribGeo, materials.crateMetalMat);
        rib.position.set(rx, 2, -31.28);
        arenaGroup.add(rib);
    }

    const gateFrameGeo = makeBoxGeometry(8.6, 4.3, 0.2);
    const gateFrame = new THREE.Mesh(gateFrameGeo, materials.orangeAccentMat);
    gateFrame.position.set(0, 2, -31.45);
    arenaGroup.add(gateFrame);
    colliders.push(new THREE.Box3().setFromObject(closedGate));

    // Tactical obstacles (crates, barriers) with framing, bracket details, orange/teal label plates, and horizontal edge strips
    const obstacleConfigs = [
        { x: 12, z: 14, w: 8, h: 2, d: 2, mat: materials.wallMat, topMat: materials.orangeAccentMat },
        { x: -16, z: -8, w: 2, h: 3.6, d: 10, mat: materials.wallMat, topMat: materials.tealAccentMat },
        { x: 16, z: -8, w: 2, h: 3.6, d: 10, mat: materials.wallMat, topMat: materials.tealAccentMat },
        { x: -16, z: 8, w: 2, h: 3.6, d: 8, mat: materials.wallMat, topMat: materials.orangeAccentMat },
        { x: 16, z: 8, w: 2, h: 3.6, d: 8, mat: materials.wallMat, topMat: materials.orangeAccentMat },
        { x: 0, z: -14, w: 10, h: 3, d: 2, mat: materials.wallMat, topMat: materials.orangeAccentMat },
        { x: -8, z: -20, w: 6, h: 2, d: 2, mat: materials.crateWoodMat, topMat: materials.crateMetalMat, labelMat: materials.orangeAccentMat },
        { x: 8, z: -20, w: 6, h: 2, d: 2, mat: materials.crateWoodMat, topMat: materials.crateMetalMat, labelMat: materials.tealAccentMat },
        { x: -6, z: 0, w: 2.2, h: 2, d: 2.2, mat: materials.crateWoodMat, topMat: materials.crateMetalMat, labelMat: materials.orangeAccentMat },
        { x: -6, z: -2.5, w: 1.6, h: 1.6, d: 1.6, mat: materials.crateWoodMat, topMat: materials.orangeAccentMat, labelMat: materials.tealAccentMat },
        { x: 6, z: 0, w: 2.2, h: 2, d: 2.2, mat: materials.crateWoodMat, topMat: materials.crateMetalMat, labelMat: materials.tealAccentMat },
        { x: 6, z: 2.5, w: 1.6, h: 1.6, d: 1.6, mat: materials.crateWoodMat, topMat: materials.tealAccentMat, labelMat: materials.orangeAccentMat },
        { x: -24, z: 0, w: 1.2, h: 2.8, d: 1.2, mat: materials.crateMetalMat, topMat: materials.orangeAccentMat, labelMat: materials.tealAccentMat },
        { x: 24, z: 0, w: 1.2, h: 2.8, d: 1.2, mat: materials.crateMetalMat, topMat: materials.orangeAccentMat, labelMat: materials.tealAccentMat },
        { x: 0, z: -6, w: 1.5, h: 2, d: 1.5, mat: materials.crateMetalMat, topMat: materials.tealAccentMat, labelMat: materials.orangeAccentMat }
    ];

    for(const side of [-1,1]){
        obstacleConfigs.push({x:side*33,z:-18,w:5,h:2.4,d:2,mat:materials.wallMat,topMat:materials.tealAccentMat});
        obstacleConfigs.push({x:side*33,z:12,w:2,h:3.2,d:6,mat:materials.wallMat,topMat:materials.orangeAccentMat});
        obstacleConfigs.push({x:side*29,z:1,w:2.2,h:2,d:2.2,mat:materials.crateWoodMat,topMat:materials.crateMetalMat,labelMat:materials.orangeAccentMat});
    }
    obstacleConfigs.forEach(cfg => {
        const obsGeo = makeBeveledBoxGeometry(cfg.w, cfg.h, cfg.d);
        const mesh = new THREE.Mesh(obsGeo, cfg.mat);
        mesh.position.set(cfg.x, cfg.h / 2, cfg.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        arenaGroup.add(mesh);

        if (cfg.mat === materials.crateWoodMat || cfg.mat === materials.crateMetalMat) {
            // Vertical corner framing
            for (const x of [-1, 1]) {
                for (const z of [-1, 1]) {
                    const edgeGeo = makeBoxGeometry(0.12, cfg.h, 0.12);
                    const edge = new THREE.Mesh(edgeGeo, materials.crateMetalMat);
                    edge.position.set(cfg.x + x * (cfg.w / 2 - 0.06), cfg.h / 2, cfg.z + z * (cfg.d / 2 - 0.06));
                    edge.castShadow = true;
                    arenaGroup.add(edge);
                }
            }
            // Horizontal edge strips
            for (const y of [0.1, cfg.h - 0.1]) {
                const stripGeoH = makeBoxGeometry(cfg.w - 0.02, 0.06, 0.04);
                const stripH1 = new THREE.Mesh(stripGeoH, materials.crateMetalMat);
                stripH1.position.set(cfg.x, y, cfg.z + cfg.d / 2 - 0.02);
                arenaGroup.add(stripH1);
                const stripH2 = new THREE.Mesh(stripGeoH, materials.crateMetalMat);
                stripH2.position.set(cfg.x, y, cfg.z - cfg.d / 2 + 0.02);
                arenaGroup.add(stripH2);

                const stripGeoV = makeBoxGeometry(0.04, 0.06, cfg.d - 0.02);
                const stripV1 = new THREE.Mesh(stripGeoV, materials.crateMetalMat);
                stripV1.position.set(cfg.x + cfg.w / 2 - 0.02, y, cfg.z);
                arenaGroup.add(stripV1);
                const stripV2 = new THREE.Mesh(stripGeoV, materials.crateMetalMat);
                stripV2.position.set(cfg.x - cfg.w / 2 + 0.02, y, cfg.z);
                arenaGroup.add(stripV2);
            }
            // Corner bolts simulation (using unitBox scaled)
            for (const x of [-1, 1]) {
                for (const y of [0.1, cfg.h - 0.1]) {
                    for (const z of [-1, 1]) {
                        const bolt = new THREE.Mesh(unitBoxGeo, materials.crateMetalMat);
                        bolt.scale.set(0.06, 0.06, 0.06);
                        bolt.position.set(cfg.x + x * (cfg.w / 2), y, cfg.z + z * (cfg.d / 2));
                        arenaGroup.add(bolt);
                    }
                }
            }
            // Detail crate label plates (orange/teal)
            if (cfg.labelMat && cfg.w >= 1.5 && cfg.h >= 1.5) {
                const plateGeo = makeBoxGeometry(0.6, 0.3, 0.03);
                const plate = new THREE.Mesh(plateGeo, cfg.labelMat);
                plate.position.set(cfg.x, cfg.h / 2, cfg.z + cfg.d / 2 + 0.015);
                arenaGroup.add(plate);
            }
        }

        if (cfg.topMat) {
            const topGeo = makeBoxGeometry(cfg.w * 0.9, 0.18, cfg.d * 0.9);
            const topMesh = new THREE.Mesh(topGeo, cfg.topMat);
            topMesh.position.set(cfg.x, cfg.h + 0.09, cfg.z);
            topMesh.castShadow = true;
            arenaGroup.add(topMesh);
        }

        const box = new THREE.Box3();
        box.setFromCenterAndSize(mesh.position, new THREE.Vector3(cfg.w, cfg.h, cfg.d));
        box.max.y += 0.18;
        colliders.push(box);
    });

    const contactShadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), materials.contactMat, obstacleConfigs.length);
    const contactTransform = new THREE.Object3D();
    obstacleConfigs.forEach((cfg, index) => {
        contactTransform.position.set(cfg.x, 0.028, cfg.z);
        contactTransform.rotation.x = -Math.PI / 2;
        contactTransform.scale.set(cfg.w + 0.9, cfg.d + 0.9, 1);
        contactTransform.updateMatrix();
        contactShadows.setMatrixAt(index, contactTransform.matrix);
    });
    contactShadows.instanceMatrix.needsUpdate = true;
    contactShadows.computeBoundingSphere();
    arenaGroup.add(contactShadows);

    const balcony = createBalcony(arenaGroup, materials, colliders);
    const details = createArenaDetails(arenaGroup, materials, obstacleConfigs);
    const shootables = [];
    arenaGroup.traverse(object => {
        if (object.isMesh && !object.userData.noShot && object.material !== skyMaterial && object.material !== materials.contactMat) shootables.push(object);
    });

    return {
        bounds: {minX:-47.05,maxX:47.05,minZ:-31.05,maxZ:31.05,width:96,depth:64},
        surfaces: balcony.surfaces,
        ramps: balcony.ramps,
        balcony: {height: balcony.height},
        colliders,
        shootables,
        spawn,
        update(dt) {
            // Optional dynamic updates
        },
        dispose() {
            scene.remove(arenaGroup);

            // Traverse group collecting unique geometries and disposing once before materials factory disposal
            const geometries = new Set();
            arenaGroup.traverse(child => {
                if (child.isMesh && child.geometry) {
                    geometries.add(child.geometry);
                    if (child.isInstancedMesh) child.dispose();
                }
            });
            geometries.forEach(geo => geo.dispose());

            skyMaterial.dispose();
            details.dispose();
            materials.dispose();
            dirLight.shadow.dispose();
            colliders.length = 0;
            shootables.length = 0;
        }
    };
}
