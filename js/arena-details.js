import * as THREE from 'three';

// Flush architectural details: all walking routes and collision volumes stay intact.
export function createArenaDetails(group, materials, obstacles) {
    const ownedMaterials = [], ownedTextures = [];
    const stencilCanvas = document.createElement('canvas');
    stencilCanvas.width = 512; stencilCanvas.height = 256;
    const ctx = stencilCanvas.getContext('2d');
    ctx.fillStyle = 'rgba(43, 49, 47, .78)';
    ctx.font = '900 174px Arial'; ctx.fillText('07', 40, 171);
    ctx.font = '600 24px Arial'; ctx.fillText('TRAINING / SECTOR', 45, 220);
    let seed = 701;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,.7)';
    for (let i = 0; i < 2100; i++) ctx.fillRect(random() * 512, random() * 256, 1 + random() * 3, 1 + random() * 2);
    const stencil = new THREE.CanvasTexture(stencilCanvas); stencil.colorSpace = THREE.SRGBColorSpace;
    const stencilMat = new THREE.MeshBasicMaterial({map: stencil, transparent: true, opacity: .75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1});
    ownedTextures.push(stencil); ownedMaterials.push(stencilMat);
    const stencilGeo = new THREE.PlaneGeometry(5.2, 2.6);
    for (const [x,y,z,angle] of [[30,4.9,-31.48,0],[-47.48,4.9,7,Math.PI/2],[47.48,4.9,-8,-Math.PI/2]]) {
        const mesh = new THREE.Mesh(stencilGeo, stencilMat); mesh.position.set(x,y,z); mesh.rotation.y=angle; mesh.userData.noShot=true; group.add(mesh);
    }
    const grimeCanvas = document.createElement('canvas'); grimeCanvas.width=256; grimeCanvas.height=64;
    const g=grimeCanvas.getContext('2d');
    const image=g.createImageData(256,64);
    for(let y=0;y<64;y++)for(let x=0;x<256;x++){
        const i=(y*256+x)*4;
        const edge=THREE.MathUtils.smoothstep(x,0,14)*(1-THREE.MathUtils.smoothstep(x,242,256));
        image.data[i]=48;image.data[i+1]=43;image.data[i+2]=35;
        image.data[i+3]=Math.round(Math.pow(y/63,1.6)*edge*(.55+random()*.45)*190);
    }
    g.putImageData(image,0,0);
    const grime=new THREE.CanvasTexture(grimeCanvas);grime.colorSpace=THREE.SRGBColorSpace;
    const grimeMat=new THREE.MeshBasicMaterial({map:grime,transparent:true,opacity:.45,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
    ownedTextures.push(grime);ownedMaterials.push(grimeMat);
    const dirtGeo=new THREE.PlaneGeometry(1,.42);
    const unit=new THREE.BoxGeometry(1,1,1);
    const braceColor = materials.crateWoodMat.map.clone(); braceColor.repeat.set(1, .13); braceColor.needsUpdate = true;
    const braceBump = materials.crateWoodMat.bumpMap.clone(); braceBump.repeat.set(1, .13); braceBump.needsUpdate = true;
    const braceMat = materials.crateWoodMat.clone(); braceMat.map = braceColor; braceMat.bumpMap = braceBump;
    ownedTextures.push(braceColor, braceBump); ownedMaterials.push(braceMat);
    const transforms=[];const dummy=new THREE.Object3D();
    for(const cfg of obstacles){
        if(cfg.mat===materials.wallMat){
            for(const side of [-1,1]){
                const dirt=new THREE.Mesh(dirtGeo,grimeMat);dirt.scale.x=cfg.w-.06;dirt.position.set(cfg.x,.23,cfg.z+side*(cfg.d/2+.003));dirt.rotation.y=side===1?0:Math.PI;dirt.userData.noShot=true;group.add(dirt);
            }
        }else if(cfg.mat===materials.crateWoodMat){
            const length=Math.hypot(cfg.w-.28,cfg.h-.28),angle=Math.atan2(cfg.h-.28,cfg.w-.28);
            for(const side of [-1,1]){
                dummy.position.set(cfg.x,cfg.h/2,cfg.z+side*(cfg.d/2+.014));dummy.rotation.set(0,0,side*angle);dummy.scale.set(length,.115,.04);dummy.updateMatrix();transforms.push(dummy.matrix.clone());
            }
        }
    }
    if(transforms.length){const braces=new THREE.InstancedMesh(unit,braceMat,transforms.length);transforms.forEach((m,i)=>braces.setMatrixAt(i,m));braces.instanceMatrix.needsUpdate=true;braces.computeBoundingSphere();braces.castShadow=true;braces.receiveShadow=true;group.add(braces);}
    const scuffCanvas=document.createElement('canvas');scuffCanvas.width=scuffCanvas.height=512;
    const sc=scuffCanvas.getContext('2d');sc.lineCap='round';
    for(let line=0;line<26;line++){
        sc.strokeStyle=`rgba(32,31,27,${.025+random()*.025})`;sc.lineWidth=1+random()*2;
        for(const offset of [-35,35]){
            sc.beginPath();for(let i=0;i<=50;i++){
                const t=i/50,x=95+t*310,y=310-Math.sin(t*1.2)*180+offset+line*.7;
                if(i===0)sc.moveTo(x,y);else sc.lineTo(x,y);
            }sc.stroke();
        }
    }
    const scuffTexture=new THREE.CanvasTexture(scuffCanvas);scuffTexture.colorSpace=THREE.SRGBColorSpace;
    const scuffMat=new THREE.MeshBasicMaterial({map:scuffTexture,transparent:true,opacity:.42,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});ownedTextures.push(scuffTexture);ownedMaterials.push(scuffMat);
    const scuffGeo=new THREE.PlaneGeometry(9,13);
    for(const [x,z,angle] of [[0,12,.25],[-20,-4,-.4],[20,-16,.8]]){
        const mesh=new THREE.Mesh(scuffGeo,scuffMat);mesh.rotation.set(-Math.PI/2,0,angle);mesh.position.set(x,.026,z);mesh.userData.noShot=true;group.add(mesh);
    }

    // Concrete panel joins are narrow and flush against existing perimeter walls.
    const seamMat=new THREE.MeshStandardMaterial({color:0x575d59,roughness:1,envMapIntensity:.1});ownedMaterials.push(seamMat);
    const seamTransforms=[];
    for(let p=-40;p<=40;p+=8){
        for(const z of [-31.49,31.49]){dummy.position.set(p,3.2,z);dummy.rotation.set(0,0,0);dummy.scale.set(.018,6.1,.012);dummy.updateMatrix();seamTransforms.push(dummy.matrix.clone());}
    }
    for(let p=-24;p<=24;p+=8){
        for(const x of [-47.49,47.49]){dummy.position.set(x,3.2,p);dummy.rotation.set(0,0,0);dummy.scale.set(.012,6.1,.018);dummy.updateMatrix();seamTransforms.push(dummy.matrix.clone());}
    }
    const seams=new THREE.InstancedMesh(unit,seamMat,seamTransforms.length);seamTransforms.forEach((m,i)=>seams.setMatrixAt(i,m));seams.instanceMatrix.needsUpdate=true;seams.computeBoundingSphere();group.add(seams);
    // Drain channels and reinforcement use a single instanced material batch.
    const utilityMat=new THREE.MeshStandardMaterial({color:0x525b58,roughness:.68,metalness:.6});ownedMaterials.push(utilityMat);
    const utilityTransforms=[];
    function utility(x,y,z,w,h,d){dummy.position.set(x,y,z);dummy.rotation.set(0,0,0);dummy.scale.set(w,h,d);dummy.updateMatrix();utilityTransforms.push(dummy.matrix.clone());}
    for(const x of [-35,35])for(const z of [-20,20]){
        utility(x,.024,z,2.45,.03,.1);utility(x,.024,z+.8,2.45,.03,.1);
        for(let i=0;i<=18;i++)utility(x-1.15+i*.128,.026,z+.4,.045,.035,.8);
    }
    for(const cfg of obstacles)if(cfg.mat===materials.wallMat){
        utility(cfg.x,.08,cfg.z,cfg.w+.18,.16,cfg.d+.18);
        for(const side of [-1,1])utility(cfg.x+side*(cfg.w/2-.12),cfg.h/2,cfg.z+cfg.d/2+.015,.065,cfg.h-.16,.035);
    }
    for(const x of [-47.37,47.37]){
        utility(x,5.35,0,.075,.075,59);
        for(let z=-28;z<=28;z+=7)utility(x,5.35,z,.12,.23,.15);
    }
    const utilities=new THREE.InstancedMesh(unit,utilityMat,utilityTransforms.length);utilityTransforms.forEach((m,i)=>utilities.setMatrixAt(i,m));utilities.instanceMatrix.needsUpdate=true;utilities.computeBoundingSphere();utilities.receiveShadow=true;utilities.userData.noShot=true;group.add(utilities);
    return{dispose(){ownedTextures.forEach(t=>t.dispose());ownedMaterials.forEach(m=>m.dispose());}};
}
