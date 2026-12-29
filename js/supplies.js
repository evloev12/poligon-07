import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function createSupplies({scene,player,onPickup,onChange}) {
    const group=new THREE.Group();group.name='medical-supply';group.visible=false;scene.add(group);
    const material=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.35,roughness:.5});
    const pieces=[];
    function box(x,y,z,w,h,d,color){const g=new THREE.BoxGeometry(w,h,d).toNonIndexed();g.translate(x,y,z);const c=new THREE.Color(color),colors=new Float32Array(g.attributes.position.count*3);for(let i=0;i<colors.length;i+=3){colors[i]=c.r;colors[i+1]=c.g;colors[i+2]=c.b;}g.setAttribute('color',new THREE.BufferAttribute(colors,3));pieces.push(g);}
    box(0,.32,0,1.05,.6,.8,0x485b4d);box(0,.64,0,1.1,.09,.85,0xc2c8b6);
    for(const x of [-.49,.49])for(const z of [-.37,.37])box(x,.32,z,.09,.59,.09,0x9ca89c);
    for(const z of [-.408,.408]){box(0,.36,z,.47,.34,.025,0xd2d9c7);box(0,.36,z*1.04,.09,.26,.02,0x268856);box(0,.36,z*1.04,.28,.085,.02,0x268856);box(.36,.47,z,.09,.12,.04,0x242e2c);box(-.36,.47,z,.09,.12,.04,0x242e2c);}
    box(0,.691,0,.13,.015,.5,0x268856);box(0,.692,0,.5,.015,.13,0x268856);
    const geometry=mergeGeometries(pieces);pieces.forEach(g=>g.dispose());group.add(new THREE.Mesh(geometry,material));
    const ringGeo=new THREE.RingGeometry(.8,.88,40);ringGeo.rotateX(-Math.PI/2);
    const glow=new THREE.MeshBasicMaterial({color:0x65ef9c,transparent:true,opacity:.65,depthWrite:false,side:THREE.DoubleSide});
    const ring=new THREE.Mesh(ringGeo,glow);ring.position.y=.035;group.add(ring);
    const beaconGeo=new THREE.CylinderGeometry(.23,.5,1.9,12,1,true),beaconMat=new THREE.MeshBasicMaterial({color:0x6cefaa,transparent:true,opacity:.085,depthWrite:false,side:THREE.DoubleSide});
    const beacon=new THREE.Mesh(beaconGeo,beaconMat);beacon.position.y=1.65;group.add(beacon);
    const position=new THREE.Vector3();let available=false,wave=0,phase=0;
    function getState(){return{available,wave,position:group.position.clone()};}
    function notify(){onChange?.(getState());}
    return {
        spawn(completedWave){if(completedWave<=0||completedWave%3!==0)return;wave=completedWave;available=true;group.visible=true;phase=0;notify();},
        update(dt){if(!available)return;const delta=Math.max(0,Math.min(dt,.1));phase+=delta;glow.opacity=.5+Math.sin(phase*2.7)*.18;beacon.rotation.y+=delta*.4;player.getPosition(position);const hp=player.getState().health;if(hp>0&&hp<100&&Math.hypot(position.x,position.z)<1.65&&Math.abs(position.y-1.75)<1.3){const health=player.heal(100);if(health>hp){available=false;group.visible=false;notify();onPickup?.({health,wave});}}},
        reset(){available=false;wave=0;phase=0;group.visible=false;notify();},getState,
        prepareRender(renderer,camera){const visible=group.visible;group.visible=true;renderer.compile(scene,camera);group.visible=visible;},
        dispose(){scene.remove(group);[geometry,ringGeo,beaconGeo,material,glow,beaconMat].forEach(r=>r.dispose());}
    };
}
