import * as THREE from 'three';
import { createGait } from './gait.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Industrial heavy-duty combat automaton model implementation.
export function createRobotModels({arena={}}={}) {
    const steel=0x6b777d, dark=0x1d242a, armor=0x4b5860, edge=0x9aa29f, black=0x0c1115, brass=0x8a7042;
    const grainCanvas=document.createElement('canvas');grainCanvas.width=grainCanvas.height=128;
    const grainContext=grainCanvas.getContext('2d'),grainPixels=grainContext.createImageData(128,128);let grainSeed=7917;
    for(let y=0;y<128;y++)for(let x=0;x<128;x++){grainSeed=(Math.imul(grainSeed,1664525)+1013904223)>>>0;const i=(y*128+x)*4,v=196+(grainSeed%32)+(y%11===0?16:0);grainPixels.data[i]=grainPixels.data[i+1]=grainPixels.data[i+2]=v;grainPixels.data[i+3]=255;}
    grainContext.putImageData(grainPixels,0,0);grainContext.strokeStyle='rgba(75,75,75,.45)';grainContext.lineWidth=.5;
    for(let i=0;i<55;i++){const x=(i*31)%128,y=(i*53)%128;grainContext.beginPath();grainContext.moveTo(x,y);grainContext.lineTo(x+4+i%7,y+1);grainContext.stroke();}
    const grain=new THREE.CanvasTexture(grainCanvas);grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.repeat.set(2,4);
    const material=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.85,roughness:.55,bumpMap:grain,bumpScale:.0015,roughnessMap:grain});
    material.onBeforeCompile=shader=>{
        shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 surface; varying vec2 vSurface;').replace('#include <begin_vertex>','#include <begin_vertex>\nvSurface=surface;');
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vSurface;').replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(vSurface.y*(.85+.25*roughnessFactor),.15,1.0);').replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=vSurface.x;');
    };
    material.customProgramCacheKey=()=>"industrial-paint-steel-v2";
    const cyan=new THREE.MeshBasicMaterial({color:0x5ce1e6});
    const amber=new THREE.MeshBasicMaterial({color:0xff9f1c});
    const hitMaterial=new THREE.MeshBasicMaterial({color:0xd8f3dc});
    const pipMaterial=new THREE.MeshBasicMaterial({color:0x70e000});
    const haloMaterial=new THREE.MeshBasicMaterial({color:0xff9f1c,transparent:true,opacity:.12,depthWrite:false,blending:THREE.AdditiveBlending});
    const flashMaterial=new THREE.MeshBasicMaterial({color:0xffd166,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide});
    const unitBox=new RoundedBoxGeometry(1,1,1,1,.05),unitCylinder=new THREE.CylinderGeometry(1,1,1,10),unitRing=new THREE.TorusGeometry(1,.14,6,16);
    const plateShape=new THREE.Shape();plateShape.moveTo(-.38,-.5);for(const [x,y]of [[.38,-.5],[.48,-.3],[.42,.35],[.26,.5],[-.26,.5],[-.42,.35],[-.48,-.3]])plateShape.lineTo(x,y);plateShape.closePath();
    const unitArmor=new THREE.ExtrudeGeometry(plateShape,{depth:.92,bevelEnabled:true,bevelThickness:.03,bevelSize:.03,bevelSegments:2,steps:1});unitArmor.translate(0,0,-.46);
    const matrix=new THREE.Matrix4(),euler=new THREE.Euler(),q=new THREE.Quaternion(),p=new THREE.Vector3(),s=new THREE.Vector3();
    const geometries=[];
    function assembly(parts){
        const pieces=parts.map(([shape,color,x,y,z,w,h,d,rx=0,ry=0,rz=0])=>{
            const source=shape==='c'?unitCylinder:shape==='a'?unitArmor:shape==='r'?unitRing:unitBox;
            const g=source.index?source.toNonIndexed():source.clone();
            const n=g.attributes.normal.clone();
            p.set(x,y,z);s.set(w,h,d);q.setFromEuler(euler.set(rx,ry,rz));matrix.compose(p,q,s);g.applyMatrix4(matrix);
            const colors=new Float32Array(g.attributes.position.count*3),surfaces=new Float32Array(g.attributes.position.count*2),c=new THREE.Color(color);
            const bare=color===steel||color===edge||color===brass,metalness=bare?.90:color===black?.06:.035,roughness=bare?(color===edge?.30:.43):color===black?.83:.72;
            for(let i=0;i<g.attributes.position.count;i++){
                const bevel=1-Math.max(Math.abs(n.getX(i)),Math.abs(n.getY(i)),Math.abs(n.getZ(i)));
                const wear=!bare&&color!==black?Math.min(.25,Math.max(0,bevel-.12)*1.2):0;
                colors[i*3]=c.r+(0.22-c.r)*wear;colors[i*3+1]=c.g+(0.24-c.g)*wear;colors[i*3+2]=c.b+(0.25-c.b)*wear;
                surfaces[i*2]=metalness+(0.85-metalness)*wear;surfaces[i*2+1]=roughness;
            }
            g.setAttribute('color',new THREE.BufferAttribute(colors,3));g.setAttribute('surface',new THREE.BufferAttribute(surfaces,2));return g;
        });
        const raw=mergeGeometries(pieces),merged=mergeVertices(raw,.00001);raw.dispose();pieces.forEach(g=>g.dispose());geometries.push(merged);return merged;
    }
    function boltZ(x,y,z,r=.008){return [['c',steel,x,y,z,r,.003,r,Math.PI/2],['c',black,x,y,z+.002,r*.48,.004,r*.48,Math.PI/2]];}
    function kneeBearing(){const details=[];for(const side of [-1,1]){details.push(['r',steel,side*.098,0,0,.052,.052,.052,0,Math.PI/2]);for(let i=0;i<3;i++){const a=i*Math.PI*2/3;details.push(['c',black,side*.102,Math.cos(a)*.035,Math.sin(a)*.035,.005,.007,.005,0,0,Math.PI/2]);}}return details;}
    const torsoParts=[
        // Angled chest armor & narrow waist
        ['a',dark,0,0,0,.54,.58,.36],['b',armor,0,.12,.12,.56,.32,.14],['b',steel,0,-.21,.1,.42,.18,.2],['b',dark,0,.05,-.24,.38,.44,.18],['c',brass,0,-.34,0,.14,.12,.14],['b',edge,0,.3,.02,.34,.06,.26],
        // Mechanical spine & exposed ribs
        ['b',black,-.12,0,-.25,.035,.46,.02],['b',black,.12,0,-.25,.035,.46,.02],['b',brass,0,0,-.26,.08,.44,.012],
        // Cable looms & warning lens
        ['c',brass,-.16,.14,.19,.022,.12,.022],['c',steel,.16,.14,.19,.022,.12,.022],['b',0xff9f1c,.14,.18,.215,.045,.045,.02]
    ];
    for(let i=0;i<4;i++)torsoParts.push(['c',edge,-.18+i*.12,-.08,-.18,.028,.04,.028,Math.PI/2]);
    for(const x of [-.205,.205])for(const y of [.02,.22])torsoParts.push(...boltZ(x,y,.194));
    torsoParts.push(['b',black,-.105,.12,.195,.13,.085,.007]);
    for(let i=0;i<5;i++)torsoParts.push(['b',armor,-.105,.088+i*.016,.201,.122,.005,.009]);
    for(let i=0;i<6;i++)torsoParts.push(['b',steel,0,-.15+i*.05,-.337,.25,.009,.013]);
    const torsoGeo=assembly(torsoParts);
    const headGeo=assembly([
        // Compact recessed single-camera sensor head (no box face, no 2 glowing eyes)
        ['a',dark,0,0,0,.32,.22,.34],['b',armor,0,.08,-.02,.34,.05,.3],['b',black,0,-.02,.17,.24,.08,.05],
        // Recessed single sensor lens
        ['c',black,0,-.02,.19,.042,.03,.042,Math.PI/2],['b',edge,0,.12,.15,.28,.03,.06,-.2],
        ['r',black,0,-.02,.212,.036,.036,.036],['r',steel,0,-.02,.216,.028,.028,.028],...boltZ(-.088,.028,.199,.006),...boltZ(.088,.028,.199,.006)
    ]);
    const shoulderGeo=assembly([['c',steel,0,0,0,.079,.14,.079,0,0,Math.PI/2],['c',dark,0,0,0,.055,.153,.055,0,0,Math.PI/2],['r',steel,-.079,0,0,.052,.052,.052,0,Math.PI/2],['r',steel,.079,0,0,.052,.052,.052,0,Math.PI/2]]);
    const upperArmGeo=assembly([['a',armor,0,0,0,.14,.74,.14],['c',steel,-.052,0,-.053,.012,.91,.012],['c',brass,.052,0,-.053,.014,.82,.014],['b',black,0,0,.076,.07,.60,.015]]);
    const forearmGeo=assembly([['a',armor,0,0,0,.125,.74,.14],['c',steel,-.048,0,-.048,.012,.90,.012],['b',edge,.045,.22,.025,.025,.20,.12]]);
    const gripperGeo=assembly([['b',dark,0,0,0,.11,.07,.09],['b',steel,-.053,.02,.025,.025,.10,.10],['b',steel,.053,.02,.025,.025,.10,.10],['b',edge,-.039,.065,.04,.035,.027,.08],['b',edge,.039,.065,.04,.035,.027,.08],['b',brass,0,-.04,0,.075,.015,.06]]);
    const thighGeo=assembly([
        // Segmented mechanical upper leg with hydraulic pistons
        ['c',steel,0,0,0,.09,.15,.09,0,0,Math.PI/2],['b',dark,0,-.16,0,.15,.28,.17],['a',armor,0,-.15,.065,.18,.24,.11],
        ['b',brass,.084,-.15,-.025,.024,.2,.038],['c',edge,-.07,-.16,-.08,.016,.24,.016],['b',steel,0,-.3,.04,.17,.08,.07]
    ]);
    const shinGeo=assembly([
        // Segmented lower leg with mechanical knee/shin armor
        ['c',edge,0,0,0,.08,.19,.08,0,0,Math.PI/2],['b',dark,0,-.16,-.01,.12,.28,.14],['a',armor,0,-.16,.065,.17,.24,.08],
        ['c',dark,.082,-.11,-.055,.024,.19,.024],['c',steel,.082,-.23,-.055,.015,.18,.015],['b',black,0,-.15,.115,.065,.1,.012],
        ['b',edge,0,-.30,.10,.17,.05,.07],...kneeBearing(),...boltZ(-.048,-.11,.112,.006),...boltZ(.048,-.24,.112,.006)
    ]);
    const footGeo=assembly([['b',black,0,-.03,.07,.22,.08,.34],['a',steel,0,-.005,.12,.205,.045,.22],['b',dark,0,-.01,-.065,.18,.05,.08],['b',steel,-.085,.018,.145,.018,.016,.14],['b',steel,.085,.018,.145,.018,.016,.14],['b',black,-.065,-.027,.242,.045,.035,.009],['b',black,.065,-.027,.242,.045,.035,.009]]);
    const gunGeo=assembly([
        // Strong weapon mechanical silhouette (stock, receiver, barrel, handguard, grippers)
        ['b',dark,0,0,.2,.13,.14,.46],['b',steel,0,.07,.2,.11,.032,.48],['b',armor,0,-.015,.42,.14,.11,.22],
        ['c',black,0,.01,.66,.03,.28,.03,Math.PI/2],['c',steel,0,.01,.82,.042,.09,.042,Math.PI/2],
        ['b',black,0,-.16,.24,.085,.22,.12,-.16],['b',dark,0,-.1,.06,.075,.17,.085,.2],
        ['b',armor,0,0,-.11,.12,.11,.2],['b',black,0,.12,.12,.055,.055,.12],['b',brass,.07,.015,.18,.012,.038,.075],
        ...[-1,1].flatMap(side=>Array.from({length:4},(_,i)=>['b',black,side*.073,.017,.34+i*.045,.007,.035,.021])),
        ...Array.from({length:7},(_,i)=>['b',black,0,.091,.01+i*.055,.11,.012,.014])
    ]);
    const lightGeo=assembly([['c',0xffffff,0,1.50,.215,.023,.012,.023,Math.PI/2],['c',0xffffff,0,1.08,.244,.036,.015,.036,Math.PI/2]]);
    const star=new THREE.Shape();for(let i=0;i<16;i++){const a=i*Math.PI/8,r=i%2?.03:.13;if(i===0)star.moveTo(Math.cos(a)*r,Math.sin(a)*r);else star.lineTo(Math.cos(a)*r,Math.sin(a)*r);}star.closePath();
    const pipGeo=new THREE.BoxGeometry(.055,.045,.04),haloGeo=new THREE.SphereGeometry(.62,10,6),flashGeo=new THREE.ShapeGeometry(star);
    geometries.push(pipGeo,haloGeo,flashGeo);
    const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=32;
    const ctx=shadowCanvas.getContext('2d'),gradient=ctx.createRadialGradient(16,16,1,16,16,16);gradient.addColorStop(0,'rgba(0,0,0,.5)');gradient.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,32,32);
    const texture=new THREE.CanvasTexture(shadowCanvas),shadowMaterial=new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false});
    const shadowGeo=new THREE.PlaneGeometry(1.2,1.2);shadowGeo.rotateX(-Math.PI/2);geometries.push(shadowGeo);
    function create(id,generation){
        const group=new THREE.Group();group.name=`robot-${id}`;const rig=new THREE.Group();group.add(rig);
        const mesh=(geo,parent,x=0,y=0,z=0,mat=material)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);parent.add(m);return m;};
        const bodyMesh=mesh(torsoGeo,rig,0,1.13,0),head=mesh(headGeo,rig,0,1.52,0);
        const arms=[-1,1].map(side=>{const shoulder=new THREE.Vector3(side*.32,1.34,0);mesh(shoulderGeo,rig,shoulder.x,shoulder.y,shoulder.z);return{shoulder,upper:mesh(upperArmGeo,rig),lower:mesh(forearmGeo,rig),hand:mesh(gripperGeo,rig),wrist:new THREE.Vector3(),elbow:new THREE.Vector3(),hint:new THREE.Vector3(side*.42,1.07,-.03)};});
        const legs=[];for(const x of [-.19,.19]){const thigh=mesh(thighGeo,rig,x,.79,0),shin=mesh(shinGeo,thigh,0,-.36,0),foot=mesh(footGeo,shin,0,-.36,0);legs.push({thigh,shin,foot});}
        const gunPivot=new THREE.Group();gunPivot.position.set(.08,1.27,.10);rig.add(gunPivot);const gun=mesh(gunGeo,gunPivot);
        const muzzle=new THREE.Object3D();muzzle.position.set(0,.01,.86);gunPivot.add(muzzle);
        const flash=mesh(flashGeo,muzzle,0,0,.015,flashMaterial);flash.visible=false;flash.userData.noShot=true;
        const light=mesh(lightGeo,rig,0,0,0,cyan),pips=[];
        for(let i=0;i<3;i++){const pip=mesh(pipGeo,group,-.08+i*.08,1.84,0,pipMaterial);pip.userData.noShot=true;pips.push(pip);}
        const halo=mesh(haloGeo,group,0,1.08,0,haloMaterial);halo.visible=false;halo.userData.noShot=true;
        const shadowMesh=mesh(shadowGeo,group,0,.015,0,shadowMaterial);shadowMesh.userData.noShot=true;
        const parts=[];group.traverse(m=>{if(m.isMesh&&!m.userData.noShot){m.userData.robotId=id;m.userData.robotGeneration=generation;parts.push(m);}});
        const axis=new THREE.Vector3(0,1,0),armDirection=new THREE.Vector3(),armBend=new THREE.Vector3(),armPoint=new THREE.Vector3();
        function segment(m,a,b){armDirection.subVectors(b,a);const length=armDirection.length();m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(axis,armDirection.multiplyScalar(1/Math.max(.001,length)));m.scale.set(1,length,1);}
        function aimArms(){
            gunPivot.updateMatrix();
            for(let i=0;i<2;i++){const arm=arms[i];armPoint.set(0,i===0?-.035:-.1,i===0?.36:.06).applyMatrix4(gunPivot.matrix);arm.hand.position.copy(armPoint);arm.hand.quaternion.copy(gunPivot.quaternion);arm.wrist.copy(armPoint);
                armDirection.subVectors(arm.wrist,arm.shoulder);const d=armDirection.length();armDirection.multiplyScalar(1/Math.max(.001,d));armBend.subVectors(arm.hint,arm.shoulder).addScaledVector(armDirection,-armBend.dot(armDirection)).normalize();const a=THREE.MathUtils.clamp((.32*.32-.30*.30+d*d)/(2*Math.max(.001,d)),0,.32),h=Math.sqrt(Math.max(.0001,.32*.32-a*a));arm.elbow.copy(arm.shoulder).addScaledVector(armDirection,a).addScaledVector(armBend,h);segment(arm.upper,arm.shoulder,arm.elbow);segment(arm.lower,arm.elbow,arm.wrist);
            }
        }
        aimArms();
        const gait=createGait({lateral:.19,forwardSign:1,legLength:.72,hipHeight:.79,ankleHeight:.07,projectFoot(out,referenceY){out.y=referenceY;for(const surface of arena.surfaces||[]){if(out.x<surface.minX||out.x>surface.maxX||out.z<surface.minZ||out.z>surface.maxZ)continue;const y=surface.kind==='ramp'?surface.heightAtMin+(surface.heightAtMax-surface.heightAtMin)*THREE.MathUtils.clamp((out.z-surface.minZ)/(surface.maxZ-surface.minZ),0,1):surface.height;if(Math.abs(y-referenceY)<.35)out.y=y;}}});
        const legAxis=new THREE.Vector3(),legBend=new THREE.Vector3(),hipPoint=new THREE.Vector3(),anklePoint=new THREE.Vector3(),kneePoint=new THREE.Vector3(),down=new THREE.Vector3(0,-1,0),lowerQuat=new THREE.Quaternion(),inv=new THREE.Quaternion();
        function walk(dt,grounded){
            const state=gait.update(dt,{position:group.position,yaw:group.rotation.y,feetY:group.position.y,grounded}),c=Math.cos(group.rotation.y),s=Math.sin(group.rotation.y);rig.position.y=-state.hipDrop;
            for(let i=0;i<2;i++){const f=state.feet[i],leg=legs[i],dx=f.position.x-group.position.x,dz=f.position.z-group.position.z;hipPoint.set(i===0?-.19:.19,.79,0);anklePoint.set(dx*c-dz*s,f.position.y-group.position.y+state.hipDrop+.07,dx*s+dz*c);legAxis.subVectors(anklePoint,hipPoint);const d=Math.min(.719,legAxis.length());legAxis.normalize();legBend.set(i===0?-.06:.06,0,1).addScaledVector(legAxis,-legBend.dot(legAxis)).normalize();kneePoint.copy(hipPoint).addScaledVector(legAxis,d*.5).addScaledVector(legBend,Math.sqrt(Math.max(.000001,.36*.36-d*d*.25)));legAxis.subVectors(kneePoint,hipPoint).normalize();leg.thigh.quaternion.setFromUnitVectors(down,legAxis);legAxis.subVectors(anklePoint,kneePoint).normalize();lowerQuat.setFromUnitVectors(down,legAxis);inv.copy(leg.thigh.quaternion).invert();leg.shin.quaternion.copy(inv).multiply(lowerQuat);leg.foot.quaternion.copy(lowerQuat).invert();}
            return state;
        }
        let phase=id*.9,stride=0,aimPitch=0,recoil=0,flashTime=0,flashFresh=false;
        return {getStepCount(){return gait.getStepCount();},group,bodyMesh,coreMesh:light,eyeMesh:light,halo,pips,parts,shadowMesh,gun,muzzle,flash,
            animate(dt,distance,pitch,charging,grounded=true){
                const desired=Math.min(1,distance/Math.max(dt,.0001)/2.2);stride+=(desired-stride)*(1-Math.exp(-12*dt));phase+=distance*3.8;
                walk(dt,grounded);
                aimPitch+=(pitch-aimPitch)*(1-Math.exp(-14*dt));recoil*=Math.exp(-22*dt);gunPivot.rotation.x=aimPitch-recoil;gun.position.z=-recoil*.2;aimArms();
                head.rotation.x=0;
                if(flashFresh)flashFresh=false;else flashTime=Math.max(0,flashTime-dt);
                flash.visible=flashTime>0;flash.rotation.z=phase*3;
                halo.scale.setScalar(charging?1+Math.sin(phase+dt)*.025:1);
            },
            fire(){recoil=.14;flashTime=.065;flashFresh=true;flash.visible=true;},
            visuals(charging,hit){light.material=charging?amber:cyan;halo.visible=charging;bodyMesh.material=hit?hitMaterial:material;},
            pause(){}, clear(){},
            prepare(renderer,scene,camera){const old=bodyMesh.material;halo.visible=flash.visible=true;bodyMesh.material=hitMaterial;renderer.compile(scene,camera);bodyMesh.material=old;halo.visible=flash.visible=false;}
        };
    }
    return {create,dispose(){geometries.forEach(g=>g.dispose());unitBox.dispose();unitCylinder.dispose();unitRing.dispose();unitArmor.dispose();texture.dispose();grain.dispose();[material,cyan,amber,hitMaterial,pipMaterial,haloMaterial,flashMaterial,shadowMaterial].forEach(m=>m.dispose());}};
}
