import * as THREE from 'three';
import { createHumanModel } from './human-model.js';
import { createGait } from './gait.js';

export function createAvatar({scene,camera,weaponGroup,arena={}}) {
    const human=createHumanModel();
    const {body,torsoRig,pelvis,head,legs,contactShadow}=human;
    const headRest=head.position.clone();
    scene.add(body);head.visible=false;
    const worldGun=weaponGroup.clone(true);worldGun.name='third-person-weapon';worldGun.scale.setScalar(.9);worldGun.visible=false;
    worldGun.traverse(o=>{o.layers.set(0);o.renderOrder=0;if(o.isMesh){o.castShadow=false;o.receiveShadow=true;o.userData.noShot=true;}});body.add(worldGun);
    const worldMagazine=worldGun.getObjectByName('weapon-magazine'),worldFlash=worldGun.getObjectByName('muzzle-flash');
    const muzzle=new THREE.Object3D();muzzle.position.set(0,.03,-.66);worldGun.add(muzzle);
    const arms=new THREE.Group();arms.name='player-hands';camera.add(arms);
    const worldArms=new THREE.Group();worldArms.name='third-person-arms';body.add(worldArms);
    const rightGrip=new THREE.Vector3(0,-.095,.11),leftGrip=new THREE.Vector3(0,-.02,-.20);
    const wrists=[new THREE.Vector3(-.035,-.042,.045),new THREE.Vector3(.066,-.025,.032)];
    function arm(parent,i,fp){
        const sleeve=human.createSleevedArm(parent,`${fp?'fp':'world'}-${i===0?'left':'right'}-sleeve`);
        const hand=new THREE.Mesh(i===0?human.armGeometries.leftHand:human.armGeometries.rightHand,human.materials.gloves);parent.add(hand);
        sleeve.skin.receiveShadow=hand.receiveShadow=!fp;
        return {sleeve,hand,shoulder:new THREE.Vector3(),wrist:new THREE.Vector3(),elbow:new THREE.Vector3(),hint:new THREE.Vector3(),reachError:0};
    }
    const limb=[arm(arms,0,true),arm(arms,1,true)],worldLimbs=[arm(worldArms,0,false),arm(worldArms,1,false)];
    const fpShoulders=[new THREE.Vector3(-.18,-.26,.015),new THREE.Vector3(.20,-.26,.025)];
    const fpHints=[new THREE.Vector3(-.26,-.47,-.18),new THREE.Vector3(.30,-.46,-.10)];
    const shoulderRest=[new THREE.Vector3(-.195,.43,.055),new THREE.Vector3(.195,.43,.055)];
    const elbowRest=[new THREE.Vector3(-.32,.14,.025),new THREE.Vector3(.31,.14,.025)];
    arms.traverse(o=>{o.layers.set(1);o.renderOrder=101;});
    let enabled=false,thirdPerson=false,cameraDistance=4,stride=0,walkPhase=0,visualTime=0,gaitState=null,bodyYaw=null,aimYaw=0,aimPitchCurrent=0;
    const counters={advances:0,lowerPoses:0,upperPoses:0,armSolves:0};
    const gaitInput={position:camera.position,yaw:0,feetY:0,grounded:true};
    const lookEuler=new THREE.Euler(0,0,0,'YXZ');
    const angle=value=>Math.atan2(Math.sin(value),Math.cos(value));
    const bodyEuler=new THREE.Euler(0,0,0,'YXZ'),footEuler=new THREE.Euler(0,0,0,'YXZ');
    const axis=new THREE.Vector3(),bend=new THREE.Vector3(),point=new THREE.Vector3(),ankle=new THREE.Vector3(),hip=new THREE.Vector3(),knee=new THREE.Vector3();
    const down=new THREE.Vector3(0,-1,0),forward=new THREE.Vector3(0,0,-1);
    const lowerQuat=new THREE.Quaternion(),inverse=new THREE.Quaternion();
    const footPivots=[new THREE.Vector3(),new THREE.Vector3()],footContacts=[new THREE.Vector3(),new THREE.Vector3()],footOffsets=[new THREE.Vector3(),new THREE.Vector3()],footPoses=[new THREE.Quaternion(),new THREE.Quaternion()];
    const footRolls=[0,0];
    const stockPoint=new THREE.Vector3(0,.03,.33),stockRest=new THREE.Vector3(.18,.492,.122),stockAnchor=new THREE.Vector3(),stockOffset=new THREE.Vector3();
    const reloadGrip=new THREE.Vector3(),handOffset=new THREE.Vector3();
    const reloadRotation=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0,0,-1),new THREE.Vector3(1,0,0),new THREE.Vector3(0,-1,0)));
    const handQuaternions=[new THREE.Quaternion(),new THREE.Quaternion()];
    function projectFoot(out,referenceY){
        const bounds=arena.bounds;if(bounds){out.x=THREE.MathUtils.clamp(out.x,bounds.minX,bounds.maxX);out.z=THREE.MathUtils.clamp(out.z,bounds.minZ,bounds.maxZ);}
        let support=referenceY<.35?0:referenceY;
        for(const s of arena.surfaces||[]){if(out.x<s.minX||out.x>s.maxX||out.z<s.minZ||out.z>s.maxZ)continue;const h=s.kind==='ramp'?s.heightAtMin+(s.heightAtMax-s.heightAtMin)*THREE.MathUtils.clamp((out.z-s.minZ)/(s.maxZ-s.minZ),0,1):s.height;if(Math.abs(h-referenceY)<.36)support=h;}
        for(const box of arena.colliders||[]){
            if(box.max.y<=referenceY+.01||box.min.y>referenceY+.19)continue;
            const minX=box.min.x-.085,maxX=box.max.x+.085,minZ=box.min.z-.085,maxZ=box.max.z+.085;
            if(out.x<=minX||out.x>=maxX||out.z<=minZ||out.z>=maxZ)continue;
            const a=out.x-minX,b=maxX-out.x,c=out.z-minZ,d=maxZ-out.z,nearest=Math.min(a,b,c,d);
            if(nearest===a)out.x=minX;else if(nearest===b)out.x=maxX;else if(nearest===c)out.z=minZ;else out.z=maxZ;
        }
        out.y=support;
    }
    const gait=createGait({projectFoot,recovery:1});
    function smooth(a,b,t){const v=THREE.MathUtils.clamp((t-a)/(b-a),0,1);return v*v*(3-2*v);}
    function solveArm(chain){
        counters.armSolves++;
        axis.subVectors(chain.wrist,chain.shoulder);const d=axis.length();axis.multiplyScalar(1/Math.max(.001,d));chain.reachError=Math.max(0,d-.609);
        // Small clavicle protraction at steep aim angles stays inside the shirt shoulder.
        const protraction=Math.min(.035,Math.max(0,d-.609));chain.shoulder.addScaledVector(axis,protraction);
        const reach=d-protraction,a=THREE.MathUtils.clamp((.33*.33-.28*.28+reach*reach)/(2*Math.max(.001,reach)),0,.33),h=Math.sqrt(Math.max(.000001,.33*.33-a*a));
        bend.subVectors(chain.hint,chain.shoulder).addScaledVector(axis,-bend.dot(axis)).normalize();
        chain.elbow.copy(chain.shoulder).addScaledVector(axis,a).addScaledVector(bend,h);
        const sleeve=chain.sleeve;sleeve.skin.position.copy(chain.shoulder);
        axis.subVectors(chain.elbow,chain.shoulder).normalize();sleeve.upperBone.quaternion.setFromUnitVectors(down,axis);
        axis.subVectors(chain.wrist,chain.elbow).normalize();lowerQuat.setFromUnitVectors(down,axis);
        inverse.copy(sleeve.upperBone.quaternion).invert();sleeve.lowerBone.quaternion.copy(inverse).multiply(lowerQuat);
    }
    function poseHands(reloading,progress){
        const t=THREE.MathUtils.clamp(progress,0,1);
        const blend=reloading?smooth(.03,.26,t)*(1-smooth(.76,.96,t)):0;
        // The support palm turns to the side of the moving magazine, then returns to the fore-end.
        const drop=reloading?Math.sin(t*Math.PI):0;
        reloadGrip.set(-.025,-.145-drop*.12,-.010+drop*.04);
        leftGrip.set(0,-.02,-.20).lerp(reloadGrip,blend);
        handQuaternions[0].identity().slerp(reloadRotation,blend);
        handQuaternions[1].identity();
        if(thirdPerson)return;
        weaponGroup.updateMatrix();
        for(let i=0;i<2;i++){
            const a=limb[i],grip=i===0?leftGrip:rightGrip;
            a.shoulder.copy(fpShoulders[i]);a.hint.copy(fpHints[i]);
            a.hand.position.copy(grip).applyMatrix4(weaponGroup.matrix);
            a.hand.quaternion.copy(weaponGroup.quaternion).multiply(handQuaternions[i]);
            a.hand.scale.copy(weaponGroup.scale);
            handOffset.copy(wrists[i]).applyQuaternion(handQuaternions[i]);
            a.wrist.copy(grip).add(handOffset).applyMatrix4(weaponGroup.matrix);solveArm(a);
        }
    }
    function poseGun(pitch,reloading,progress,firing,recoil){
        torsoRig.updateMatrix();stockAnchor.copy(stockRest).applyMatrix4(torsoRig.matrix);
        worldGun.rotation.set(pitch+recoil,THREE.MathUtils.clamp(angle(aimYaw-bodyYaw),-.7,.7),Math.sin(progress*Math.PI)*(reloading?.055:0),'YXZ');
        stockOffset.copy(stockPoint).multiplyScalar(.9).applyQuaternion(worldGun.quaternion);worldGun.position.copy(stockAnchor).sub(stockOffset);worldGun.position.z+=recoil*.12;worldGun.updateMatrix();
        if(worldMagazine){const a=reloading?Math.sin(progress*Math.PI):0;worldMagazine.position.set(0,-.05-a*.12,-.04+a*.04);worldMagazine.rotation.x=.15+a*.35;}
        if(worldFlash)worldFlash.visible=Boolean(firing);
    }
    function poseWorldArms(){
        if(!thirdPerson)return;
        for(let i=0;i<2;i++){const a=worldLimbs[i],grip=i===0?leftGrip:rightGrip;a.shoulder.copy(shoulderRest[i]).applyMatrix4(torsoRig.matrix);a.hint.copy(elbowRest[i]).applyMatrix4(torsoRig.matrix);a.hand.position.copy(grip).applyMatrix4(worldGun.matrix);a.hand.quaternion.copy(worldGun.quaternion).multiply(handQuaternions[i]);a.hand.scale.copy(worldGun.scale);handOffset.copy(wrists[i]).applyQuaternion(handQuaternions[i]);a.wrist.copy(grip).add(handOffset).applyMatrix4(worldGun.matrix);solveArm(a);}
    }
    function visibility(){body.visible=enabled&&(!thirdPerson||cameraDistance>.45);arms.visible=enabled&&!thirdPerson;worldArms.visible=worldGun.visible=enabled&&thirdPerson;head.visible=thirdPerson&&cameraDistance>.85;torsoRig.position.z=thirdPerson?0:.18;pelvis.position.z=thirdPerson?0:.08;}
    function poseLegs(feetY,grounded,delta=0){
        counters.lowerPoses++;
        const cosine=Math.cos(bodyEuler.y),sine=Math.sin(bodyEuler.y),transfer=grounded?-Math.cos(walkPhase)*.012*stride:0,bob=grounded?Math.cos(walkPhase*2-1.4*Math.PI)*(.014+THREE.MathUtils.smoothstep(gaitState.speed,5,9)*.014)*stride:0;let drop=gaitState.hipDrop;
        const forwardWeight=THREE.MathUtils.clamp(Math.abs(gaitState.forwardSpeed||0)/Math.max(.01,gaitState.speed),.2,1),reverse=1-THREE.MathUtils.smoothstep(gaitState.forwardSpeed||0,-.8,.2),speedWeight=THREE.MathUtils.smoothstep(gaitState.speed,.35,2.5);
        for(let i=0;i<2;i++){
            const f=gaitState.feet[i],u=f.swing,phase=f.stance??.5;
            let frontRoll,backRoll;
            if(f.contact){frontRoll=.10*(1-smooth(0,.18,phase))-.20*smooth(.68,1,phase);backRoll=-.12*(1-smooth(0,.22,phase))+.10*smooth(.72,1,phase);}
            else if(f.mode==='swing'){
                frontRoll=u<.20?THREE.MathUtils.lerp(-.20,-.38,smooth(0,.20,u)):u<.60?THREE.MathUtils.lerp(-.38,.14,smooth(.20,.60,u)):THREE.MathUtils.lerp(.14,.10,smooth(.60,1,u));
                backRoll=THREE.MathUtils.lerp(.10,-.12,smooth(0,1,u))-.10*Math.sin(Math.PI*u);
            }else frontRoll=backRoll=Math.sin(Math.PI*u)*.08;
            const targetRoll=THREE.MathUtils.lerp(frontRoll,backRoll,reverse)*forwardWeight*speedWeight,roll=footRolls[i]+(targetRoll-footRolls[i])*(1-Math.exp(-35*delta)),yaw=angle((f.yaw??bodyYaw)-bodyYaw)+(i===0?.055:-.055),pivot=Math.abs(roll)<.00001?0:roll>0?.090:-.235;
            footRolls[i]=roll;footPoses[i].setFromEuler(footEuler.set(roll,yaw,0,'YXZ'));footPivots[i].set(0,-.08,pivot);
            point.copy(footPivots[i]).applyQuaternion(footPoses[i]);footOffsets[i].set(Math.sin(yaw)*pivot,0,Math.cos(yaw)*pivot).sub(point);
            const worldYaw=bodyYaw+yaw;footContacts[i].set(f.position.x+Math.sin(worldYaw)*pivot,f.position.y,f.position.z+Math.cos(worldYaw)*pivot);
            if(!f.contact)continue;
            const dx=f.position.x-(camera.position.x+cosine*transfer),dz=f.position.z-(camera.position.z-sine*transfer),x=dx*cosine-dz*sine+footOffsets[i].x-(i===0?-.112:.112),z=dx*sine+dz*cosine+footOffsets[i].z-.055,horizontal=x*x+z*z;
            drop=Math.max(drop,feetY-f.position.y+.94-footOffsets[i].y+bob-Math.sqrt(Math.max(.01,.854*.854-horizontal)));
        }
        drop=THREE.MathUtils.clamp(drop,0,.18);body.position.set(camera.position.x+cosine*transfer,feetY-drop+bob,camera.position.z-sine*transfer);body.rotation.y=bodyEuler.y;contactShadow.position.y=.015+drop;contactShadow.visible=grounded;
        for(let i=0;i<2;i++){
            const leg=legs[i],f=gaitState.feet[i],dx=f.position.x-body.position.x,dz=f.position.z-body.position.z;
            hip.set(i===0?-.112:.112,.94,.055);ankle.set(dx*cosine-dz*sine,f.position.y-body.position.y,dx*sine+dz*cosine).add(footOffsets[i]);
            axis.subVectors(ankle,hip);const d=Math.min(.859,axis.length());axis.normalize();ankle.copy(hip).addScaledVector(axis,d);
            bend.copy(forward);bend.x=i===0?-.055:.055;bend.addScaledVector(axis,-bend.dot(axis)).normalize();
            knee.copy(hip).addScaledVector(axis,d*.5).addScaledVector(bend,Math.sqrt(Math.max(.000001,.43*.43-d*d*.25)));
            axis.subVectors(knee,hip).normalize();leg.thigh.quaternion.setFromUnitVectors(down,axis);
            axis.subVectors(ankle,knee).normalize();lowerQuat.setFromUnitVectors(down,axis);inverse.copy(leg.thigh.quaternion).invert();leg.shin.quaternion.copy(inverse).multiply(lowerQuat);
            inverse.copy(lowerQuat).invert();leg.foot.quaternion.copy(inverse).multiply(footPoses[i]);
        }
    }
    function readAim({aimPitch}={}){
        lookEuler.setFromQuaternion(camera.quaternion,'YXZ');aimYaw=lookEuler.y;
        aimPitchCurrent=Number.isFinite(aimPitch)?aimPitch:lookEuler.x;
        if(bodyYaw===null)bodyYaw=aimYaw;bodyEuler.set(aimPitchCurrent,bodyYaw,0,'YXZ');
    }
    function poseTorso(){
        const run=THREE.MathUtils.smoothstep(gaitState?.speed||0,5,9),relative=THREE.MathUtils.clamp(angle(aimYaw-bodyYaw),-.7,.7);
        torsoRig.position.y=1.02+Math.sin(visualTime*1.9)*.0012;
        torsoRig.rotation.set(aimPitchCurrent*.14-stride*(.028+run*.07),relative*.8+Math.sin(walkPhase)*stride*.012,Math.sin(walkPhase)*(.008+run*.005)*stride);
        head.position.copy(headRest);head.position.x+=.025;head.position.y-=.045;head.position.z-=.042;
        head.rotation.set(aimPitchCurrent*.7-torsoRig.rotation.x+.085,relative-torsoRig.rotation.y-.035,-.04);
    }
    function advance(dt,input={}){
        if(!enabled)return;const delta=THREE.MathUtils.clamp(dt,0,.1);readAim(input);
        if(delta>0){
            visualTime+=delta;counters.advances++;
            const difference=angle(aimYaw-bodyYaw),moving=THREE.MathUtils.smoothstep(gaitState?.speed||0,.15,1);
            const idle=Math.abs(difference)>.38?difference-Math.sign(difference)*.20:0;
            bodyYaw+=THREE.MathUtils.lerp(idle,difference,moving)*(1-Math.exp(-(8+moving*6+THREE.MathUtils.smoothstep(Math.abs(difference),.6,2)*10)*delta));
        }
        bodyEuler.y=bodyYaw;gaitInput.yaw=bodyYaw;gaitInput.feetY=input.feetY??0;gaitInput.grounded=input.grounded??true;
        gaitState=gait.update(delta,gaitInput);walkPhase=gaitState.phase*Math.PI*2;
        stride+=(THREE.MathUtils.clamp(gaitState.speed/5,0,1)-stride)*(1-Math.exp(-12*delta));
        poseLegs(gaitInput.feetY,gaitInput.grounded,delta);poseTorso();
        poseGun(aimPitchCurrent,input.reloading??false,input.reloadProgress??0,input.firing??false,input.recoil??0);
    }
    function reset(){
        stride=walkPhase=visualTime=0;footRolls.fill(0);gaitState=null;bodyYaw=null;aimYaw=aimPitchCurrent=0;gait.reset();
        for(const key of Object.keys(counters))counters[key]=0;
        torsoRig.position.y=1.02;torsoRig.rotation.set(0,0,0);head.position.copy(headRest);head.rotation.set(0,0,0);
        for(const l of legs){l.thigh.quaternion.identity();l.shin.quaternion.identity();l.foot.quaternion.identity();}
        readAim();poseHands(false,0);poseGun(0,false,0,false,0);poseWorldArms();
    }
    readAim();poseHands(false,0);visibility();
    return {
        advance,
        update(dt,input={}){
            if(!enabled)return;
            if(dt>0||!gaitState)advance(dt,input);else {readAim(input);poseTorso();}
            const {reloading=false,reloadProgress=0,firing=false,recoil=0}=input;
            poseHands(reloading,reloadProgress);poseGun(aimPitchCurrent,reloading,reloadProgress,firing,recoil);poseWorldArms();counters.upperPoses++;
        },
        setEnabled(value){enabled=Boolean(value);visibility();},setThirdPerson(value){thirdPerson=Boolean(value);visibility();},setCameraDistance(value){cameraDistance=value;visibility();},
        getGaitPhase(){return walkPhase;},getStepCount(){return gait.getStepCount();},
        getMuzzleWorldPosition(out){body.updateMatrixWorld(true);return muzzle.getWorldPosition(out);},reset,
        getState(){return{enabled,thirdPerson,cameraDistance,stride,walkPhase,bodyYaw,aimYaw,counters:{...counters},bodyPosition:body.position.toArray(),rightGrip:rightGrip.toArray(),leftGrip:leftGrip.toArray(),gait:gait.getState()};},
        getDiagnostics(){body.updateMatrixWorld(true);const a=thirdPerson?worldLimbs:limb;return{feet:legs.map((leg,i)=>({sole:leg.foot.localToWorld(footPivots[i].clone()).toArray(),target:footContacts[i].toArray(),roll:footRolls[i],contact:gaitState?.feet[i].contact,yaw:gaitState?.feet[i].yaw})),arms:a.map(c=>({upper:c.shoulder.distanceTo(c.elbow),lower:c.elbow.distanceTo(c.wrist),reachError:c.reachError,wristError:c.sleeve.wristBone.getWorldPosition(point).distanceTo(c.sleeve.skin.parent.localToWorld(ankle.copy(c.wrist)))})),stockError:worldGun.localToWorld(point.copy(stockPoint)).distanceTo(body.localToWorld(ankle.copy(stockAnchor)))};},
        prepareRender(renderer,renderCamera){const oldEnabled=enabled,oldThird=thirdPerson,oldDistance=cameraDistance,oldMask=renderCamera.layers.mask,oldVisible=weaponGroup.visible;enabled=true;thirdPerson=true;cameraDistance=4;visibility();renderer.compile(scene,renderCamera);thirdPerson=false;visibility();weaponGroup.visible=true;renderCamera.layers.enable(1);renderer.compile(scene,renderCamera);enabled=oldEnabled;thirdPerson=oldThird;cameraDistance=oldDistance;weaponGroup.visible=oldVisible;renderCamera.layers.mask=oldMask;visibility();},
        dispose(){scene.remove(body);camera.remove(arms);worldGun.traverse(o=>{if(o.isInstancedMesh)o.dispose();});human.dispose();}
    };
}
