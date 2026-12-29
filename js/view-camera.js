import * as THREE from 'three';

// The player's camera remains the input/eye anchor. A separate camera follows it.
export function createViewCamera({camera,arena}) {
    const chase=new THREE.PerspectiveCamera(74,camera.aspect,.08,camera.far);
    const raycaster=new THREE.Raycaster(),ray=new THREE.Ray(),expanded=new THREE.Box3();
    const anchor=new THREE.Vector3(),offset=new THREE.Vector3(),direction=new THREE.Vector3(),hit=new THREE.Vector3();
    const intersections=[];
    let thirdPerson=false,distance=0,blocked=false;
    function update(dt,{snap=false}={}){
        if(!thirdPerson)return;
        const delta=Math.max(0,Math.min(dt,.1));anchor.copy(camera.position);
        offset.set(0,.45,2.45).applyQuaternion(camera.quaternion);
        const desired=offset.length();direction.copy(offset).multiplyScalar(1/desired);
        ray.set(anchor,direction);let allowed=desired;
        for(const box of arena.colliders){
            expanded.copy(box).expandByScalar(.18);
            if(expanded.containsPoint(anchor)){allowed=.06;break;}
            if(ray.intersectBox(expanded,hit)){const d=hit.distanceTo(anchor);if(d<allowed)allowed=Math.max(.06,d-.08);}
        }
        raycaster.set(anchor,direction);raycaster.near=.02;raycaster.far=desired;
        intersections.length=0;raycaster.intersectObjects(arena.shootables,false,intersections);
        if(intersections.length)allowed=Math.min(allowed,Math.max(.06,intersections[0].distance-.25));
        // Ground safety also applies when the aim is steeply upwards.
        if(direction.y<0)allowed=Math.min(allowed,Math.max(.06,(anchor.y-.22)/-direction.y));
        blocked=allowed<desired-.001;
        if(snap||distance>allowed)distance=allowed;
        else distance+=(allowed-distance)*(1-Math.exp(-10*delta));
        chase.position.copy(anchor).addScaledVector(direction,distance);
        chase.quaternion.copy(camera.quaternion);chase.rotateX(-.14);chase.updateMatrixWorld(true);
    }
    function setThirdPerson(value){thirdPerson=Boolean(value);distance=0;if(thirdPerson)update(0,{snap:true});}
    return {
        get camera(){return thirdPerson?chase:camera;},get thirdPerson(){return thirdPerson;},
        toggle(){setThirdPerson(!thirdPerson);return thirdPerson;},setThirdPerson,update,
        resize(aspect){chase.aspect=aspect;chase.updateProjectionMatrix();},
        reset(){thirdPerson=false;distance=0;blocked=false;},
        getState(){return{thirdPerson,position:(thirdPerson?chase:camera).position.toArray(),quaternion:(thirdPerson?chase:camera).quaternion.toArray(),distance,blocked};},dispose(){}
    };
}
