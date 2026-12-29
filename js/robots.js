import * as THREE from 'three';
import { createNavigation } from './navigation.js';
import { createTraversal } from './traversal.js';
import { createRobotModels } from './robot-model.js';

export function createRobots({scene, arena, player, onPlayerHit, onRobotKilled, onRobotShot, onRobotStep}) {
    const navigation = createNavigation(arena);
    const spawnPoints = navigation.spawnPoints;

    let enabled = false;
    let robotGeneration = 1;
    const robots = [];
    const dynamicObjects = [];

    const models = createRobotModels({arena});
    const lineMat = new THREE.LineBasicMaterial({color:0xffad4f,transparent:true,opacity:.85});
    function createRobotMesh(id) {
        const model = models.create(id, robotGeneration);
        dynamicObjects.push(...model.parts);
        scene.add(model.group);
        return model;
    }

    let nextId = 1;
    const playerPos = new THREE.Vector3();

    function spawn(positionVec) {
        if (!navigation.isWalkable(positionVec.x,positionVec.z,positionVec.y)) return false;
        if (robots.some(r=>r.position.distanceToSquared(positionVec)<1)) return false;
        if (robots.length >= 12) return false;

        const id = nextId++;
        const robotModel = createRobotMesh(id);
        robotModel.group.position.copy(positionVec);

        const bodyPosition = positionVec.clone(); bodyPosition.y += 1.75;
        const robotTraversal = createTraversal(bodyPosition, arena.colliders, arena, 1.75);
        const tracerGeometry = new THREE.BufferGeometry();tracerGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(6),3));
        const tracer = new THREE.Line(tracerGeometry,lineMat);tracer.visible=false;tracer.frustumCulled=false;scene.add(tracer);

        const robotObj = {
            id,
            hp: 3,
            bodyPosition, velocity:new THREE.Vector3(), tracer, traceTime:0, hitTime:0, losTimer:robotIdOffset(id), hasLOS:false,
            position: robotModel.group.position,
            charging: false,
            chargeRemaining: 0,
            model: robotModel,
            traversal: robotTraversal,
            path: [],
            pathTimer: Math.random() * 0.5,
            cooldown: .65 + (id % 5) * .2,
            generation: robotGeneration, stepDistance:0, lastStepCount:0, moveSpeed:0
        };

        robots.push(robotObj);
        scene.updateMatrixWorld(true);
        return true;
    }

    function robotIdOffset(id) { return (id % 7) * .017; }
    const raycaster = new THREE.Raycaster();
    const direction = new THREE.Vector3(), origin = new THREE.Vector3(), goalFeet = new THREE.Vector3();
    const intersections = [];
    const muzzlePosition = new THREE.Vector3();
    function clearRay(start) {
        direction.subVectors(playerPos,start);
        const distance=direction.length();if(distance>26||distance<.01)return false;
        direction.multiplyScalar(1/distance);raycaster.set(start,direction);raycaster.far=Math.max(.01,distance-.12);
        intersections.length=0;raycaster.intersectObjects(arena.shootables||[],false,intersections);
        return intersections.length===0;
    }
    function hasLineOfSight(r) {
        origin.set(r.position.x,r.position.y+1.55,r.position.z);
        if(!clearRay(origin))return false;
        r.model.group.updateMatrixWorld(true);
        r.model.muzzle.getWorldPosition(muzzlePosition);
        return clearRay(muzzlePosition);
    }
    function setVisuals(r) { r.model.visuals(r.charging||r.traceTime>0,r.hitTime>0); r.model.halo.visible=r.charging; }
    function update(dt) {
        if(!enabled)return;
        const delta=Math.max(0,Math.min(dt,.1));
        player.getPosition(playerPos);goalFeet.copy(playerPos);goalFeet.y-=1.75;
        for(const r of robots) {
            if(!enabled)break;
            let movedThisFrame=false;
            const oldX=r.position.x,oldZ=r.position.z;
            r.hitTime=Math.max(0,r.hitTime-delta);r.traceTime=Math.max(0,r.traceTime-delta);r.tracer.visible=r.traceTime>0;
            r.cooldown=Math.max(0,r.cooldown-delta);r.losTimer-=delta;
            if(r.losTimer<=0){r.hasLOS=hasLineOfSight(r);r.losTimer=.1;}
            const playerDistance=Math.hypot(playerPos.x-r.position.x,playerPos.z-r.position.z);
            if(r.charging) {
                const aim=Math.atan2(playerPos.x-r.position.x,playerPos.z-r.position.z);
                const turn=Math.atan2(Math.sin(aim-r.model.group.rotation.y),Math.cos(aim-r.model.group.rotation.y));
                r.model.group.rotation.y+=turn*(1-Math.exp(-14*delta));
                if(!r.hasLOS){r.charging=false;r.chargeRemaining=0;r.cooldown=.35;}
                else {
                    r.chargeRemaining=Math.max(0,r.chargeRemaining-delta);
                    if(r.chargeRemaining<1e-8){
                        r.charging=false;r.cooldown=2.5+(r.id%3)*.12;
                        if(hasLineOfSight(r)){
                            const a=r.tracer.geometry.attributes.position;
                            a.setXYZ(0,muzzlePosition.x,muzzlePosition.y,muzzlePosition.z);a.setXYZ(1,playerPos.x,playerPos.y,playerPos.z);a.needsUpdate=true;
                            r.traceTime=.08;r.tracer.visible=true;
                            r.model.fire();
                            onRobotShot?.(muzzlePosition);
                            onPlayerHit?.(10);
                        }
                    }
                }
            } else if(r.hasLOS&&r.cooldown<=0){r.charging=true;r.chargeRemaining=.5;}
            else if(playerDistance>1.8||Math.abs(goalFeet.y-r.position.y)>.5) {
                r.pathTimer-=delta;
                if(r.pathTimer<=0){r.pathTimer=.65+(r.id%7)*.053;r.path=navigation.findPath(r.position,goalFeet);}
                while(r.path.length&&Math.hypot(r.path[0].x-r.position.x,r.path[0].z-r.position.z)<.025){
                    const node=r.path.shift();r.velocity.set(0,0,0);
                    r.traversal.step(node.x-r.position.x,node.z-r.position.z,.00001,r.velocity,false);
                    r.position.copy(r.bodyPosition);r.position.y-=1.75;
                }
                const waypoint=r.path[0];
                if(waypoint){
                    let dx=waypoint.x-r.position.x,dz=waypoint.z-r.position.z;
                    const length=Math.hypot(dx,dz);dx/=length;dz/=length;
                    for(const other of robots){if(other===r)continue;const sx=r.position.x-other.position.x,sz=r.position.z-other.position.z,d=Math.hypot(sx,sz);if(d>.001&&d<.95&&Math.abs(r.position.y-other.position.y)<1){dx+=sx/d*(.95-d)*2;dz+=sz/d*(.95-d)*2;}}
                    const norm=Math.hypot(dx,dz);if(norm>0){dx/=norm;dz/=norm;}
                    r.moveSpeed+=(2.2-r.moveSpeed)*(1-Math.exp(-12*delta));
                    const speed=Math.min(r.moveSpeed,length/Math.max(.001,delta));r.velocity.set(dx*speed,0,dz*speed);
                    movedThisFrame=true;
                    const steps=Math.max(1,Math.ceil(delta*120)),sub=delta/steps;
                    for(let i=0;i<steps;i++)r.traversal.step(r.velocity.x*sub,r.velocity.z*sub,sub,r.velocity,false);
                    r.position.copy(r.bodyPosition);r.position.y-=1.75;
                    const angle=Math.atan2(dx,dz),diff=Math.atan2(Math.sin(angle-r.model.group.rotation.y),Math.cos(angle-r.model.group.rotation.y));
                    r.model.group.rotation.y+=diff*(1-Math.exp(-12*delta));
                }
            }
            if(!movedThisFrame){
                r.moveSpeed*=Math.exp(-12*delta);
                r.velocity.set(0,0,0);const steps=Math.max(1,Math.ceil(delta*120)),sub=delta/steps;
                for(let i=0;i<steps;i++)r.traversal.step(0,0,sub,r.velocity,false);
                r.position.copy(r.bodyPosition);r.position.y-=1.75;
            }
            const traveled=Math.hypot(r.position.x-oldX,r.position.z-oldZ);
            r.model.animate(delta,traveled,-Math.atan2(playerPos.y-(r.position.y+1.27),Math.max(.1,playerDistance)),r.charging,r.traversal.getState().grounded);
            const steps=r.model.getStepCount();if(steps>r.lastStepCount)onRobotStep?.(r.position);r.lastStepCount=steps;
            setVisuals(r);
        }
    }

    function hit(mesh) {
        if (!enabled || !mesh || !mesh.userData) return false;
        if (mesh.userData.robotGeneration !== robotGeneration) return false;

        const robotId = mesh.userData.robotId;
        const robot = robots.find(r => r.id === robotId);
        if (!robot) return false;

        robot.hp -= 1;
        robot.hitTime=.1;
        for(let i=0;i<3;i++)robot.model.pips[i].visible=i<robot.hp;
        setVisuals(robot);
        if (robot.hp <= 0) {
            // Remove meshes/group
            scene.remove(robot.model.group);
            scene.remove(robot.tracer);robot.tracer.geometry.dispose();
            // Remove from dynamicObjects
            for (const m of robot.model.parts) {
                const idx = dynamicObjects.indexOf(m);
                if (idx !== -1) dynamicObjects.splice(idx, 1);
            }
            const rIdx = robots.indexOf(robot);
            if (rIdx !== -1) robots.splice(rIdx, 1);

            if (typeof onRobotKilled === 'function') {
                onRobotKilled(robot.position);
            }
        }

        return true;
    }

    function clear() {
        robotGeneration++;
        for (const r of robots) {
            scene.remove(r.model.group);
            scene.remove(r.tracer);r.tracer.geometry.dispose();
        }
        nextId = 1;
        robots.length = 0;
        dynamicObjects.length = 0;
    }

    return {
        get objects() { return dynamicObjects; },
        spawn,
        update,
        setEnabled(bool) { enabled = bool; },
        clear,
        hit,
        getState() {
            return robots.map(r => ({
                id: r.id,
                hp: r.hp,
                position: r.position.clone(),
                charging: r.charging,
                chargeRemaining: r.chargeRemaining
            }));
        },
        get count() { return robots.length; },
        getSpawnPoints() { return spawnPoints; },
        prepareRender(renderer, camera) {
            // Compile the warning and tracer variants before combat starts.
            const r = robots[0];
            if (!r) return;
            r.model.prepare(renderer,scene,camera);
            r.tracer.visible = true;
            renderer.compile(scene, camera);
            r.tracer.visible = false;
        },
        dispose() {
            clear();
            models.dispose();lineMat.dispose();
        }
    };
}
