import * as THREE from 'three';

// World-space contacts. A planted foot is never dragged along with the body.
export function createGait({projectFoot,lateral=.112,forwardSign=-1,legLength=.86,hipHeight=.94,ankleHeight=.08,recovery=0}={}) {
    const feet=[-1,1].map(side=>({side,position:new THREE.Vector3(),anchor:new THREE.Vector3(),start:new THREE.Vector3(),goal:new THREE.Vector3(),contact:true,swing:0,mode:'stance',previousPhase:0,settleTime:0,yaw:0,startYaw:0,goalYaw:0,stance:.5}));
    const state={feet,speed:0,forwardSpeed:0,sideSpeed:0,cadence:0,phase:0,stepCount:0,hipDrop:.008,grounded:true};
    const last=new THREE.Vector3(),velocity=new THREE.Vector3(),targetVelocity=new THREE.Vector3(),right=new THREE.Vector3(),forward=new THREE.Vector3();
    let initialized=false,wasGrounded=true;
    function project(out,y){if(projectFoot)projectFoot(out,y);else out.y=y;return out;}
    const clamp=THREE.MathUtils.clamp;
    function smooth(t){t=clamp(t,0,1);return t*t*(3-2*t);}
    const turn=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
    function stanceGoal(out,f,position,feetY){out.copy(position).addScaledVector(right,f.side*lateral).addScaledVector(forward,f.side<0?.055:-.065);out.y=feetY;project(out,feetY);}
    function reset(initial){initialized=false;state.speed=state.forwardSpeed=state.sideSpeed=state.cadence=state.phase=state.stepCount=0;state.hipDrop=.008;velocity.set(0,0,0);wasGrounded=true;if(initial)initialize(initial);}
    function initialize({position,yaw=0,feetY=0,grounded=true}){
        right.set(Math.cos(yaw),0,-Math.sin(yaw));forward.set(forwardSign*Math.sin(yaw),0,forwardSign*Math.cos(yaw));last.copy(position);state.phase=0;
        for(const f of feet){stanceGoal(f.position,f,position,feetY);f.anchor.copy(f.position);f.start.copy(f.position);f.goal.copy(f.position);f.contact=grounded;f.mode='stance';f.swing=0;f.previousPhase=f.side<0?0:.5;f.settleTime=0;f.yaw=f.startYaw=f.goalYaw=yaw;f.stance=.5;}
        state.grounded=grounded;wasGrounded=grounded;initialized=true;
    }
    function update(dt,input){
        if(!initialized)initialize(input);
        const delta=clamp(dt,0,.1);if(delta<=0)return state;
        const {position,yaw,feetY,grounded=true}=input;
        const dx=position.x-last.x,dz=position.z-last.z,distance=Math.hypot(dx,dz);
        if(distance>2){reset(input);return state;}last.copy(position);
        right.set(Math.cos(yaw),0,-Math.sin(yaw));forward.set(forwardSign*Math.sin(yaw),0,forwardSign*Math.cos(yaw));
        targetVelocity.set(dx/delta,0,dz/delta);velocity.lerp(targetVelocity,1-Math.exp(-18*delta));
        const instant=distance/delta;state.speed+=(instant-state.speed)*(1-Math.exp(-14*delta));state.grounded=grounded;state.forwardSpeed=velocity.dot(forward);state.sideSpeed=velocity.dot(right);
        if(!grounded){
            for(const f of feet){f.contact=false;f.mode='air';f.swing=.5;f.position.copy(position).addScaledVector(right,f.side*lateral).addScaledVector(forward,f.side<0?.09:-.025);f.position.y=feetY+.15;f.yaw=turn(f.yaw,yaw,1-Math.exp(-10*delta));}
            state.hipDrop=0;wasGrounded=false;return state;
        }
        if(!wasGrounded){initialize(input);state.speed=0;state.hipDrop=.025;return state;}
        const moving=instant>.05||state.speed>.18;
        if(!moving){
            state.phase=0;for(let i=0;i<2;i++)feet[i].previousPhase=i*.5;
            state.cadence=0;state.hipDrop+=(.008-state.hipDrop)*(1-Math.exp(-12*delta));
            let active=feet.find(f=>f.mode==='settle');
            if(!active){let error=.035;for(const f of feet){stanceGoal(f.goal,f,position,feetY);const d=f.position.distanceTo(f.goal)+(f.contact?0:.20);if(d>error){error=d;active=f;}}if(active){active.start.copy(active.position);active.mode='settle';active.settleTime=0;active.contact=false;active.startYaw=active.yaw;active.goalYaw=yaw;}}
            for(const f of feet){if(f!==active){if(f.contact)f.position.copy(f.anchor);continue;}f.settleTime+=delta;const t=clamp(f.settleTime/.20,0,1);f.position.lerpVectors(f.start,f.goal,smooth(t));f.position.y+=Math.sin(Math.PI*t)*.035;f.yaw=turn(f.startYaw,f.goalYaw,smooth(t));f.swing=t;if(t>=1){f.position.copy(f.goal);f.anchor.copy(f.goal);f.contact=true;f.mode='stance';f.stance=.5;state.stepCount++;}}
            return state;
        }
        const speed=state.speed;
        state.cadence=clamp(1.7+speed*.245,1.8,4.1);
        const desiredDrop=.045+Math.min(speed/9,1)*.055;state.hipDrop+=(desiredDrop-state.hipDrop)*(1-Math.exp(-12*delta));
        const reach=Math.sqrt(Math.max(.01,(legLength-.005)**2-(hipHeight-ankleHeight-state.hipDrop)**2))*.88;
        const cycle=2/state.cadence,nominalContact=THREE.MathUtils.lerp(.58,.17,clamp((speed-1.4)/7.6,0,1));
        const contact=clamp(Math.min(nominalContact,reach*2/(Math.max(.1,speed)*cycle)),.14,.60);
        state.phase=(state.phase+delta/cycle)%1;
        for(let i=0;i<2;i++){
            const f=feet[i],phase=(state.phase+i*.5)%1;
            if(phase<f.previousPhase&&(f.mode==='swing'||f.mode==='correct')){f.anchor.copy(f.goal);project(f.anchor,feetY);f.position.copy(f.anchor);f.yaw=f.goalYaw;f.mode='stance';state.stepCount++;}
            if(phase<contact){
                if(f.mode!=='stance'){f.anchor.copy(f.position);project(f.anchor,feetY);f.mode='stance';}
                f.position.copy(f.anchor);f.contact=true;f.swing=0;f.stance=phase/contact;
                // A sudden pivot may shorten contact; mark the correcting step airborne.
                const hx=position.x+right.x*f.side*lateral,hz=position.z+right.z*f.side*lateral;
                if(Math.hypot(f.position.x-hx,f.position.z-hz)>reach+.055){f.mode='correct';f.start.copy(f.position);f.settleTime=0;f.contact=false;f.startYaw=f.yaw;f.goalYaw=yaw;}
            }else{
                if(f.mode==='stance'||f.mode==='settle'||f.mode==='air'){f.start.copy(f.position);f.startYaw=f.yaw;f.mode='swing';}
                const u=(phase-contact)/(1-contact),remaining=(1-u)*(1-contact)*cycle;
                f.goal.copy(position).addScaledVector(right,f.side*lateral).addScaledVector(velocity,remaining+contact*cycle*.5);
                if(recovery){
                    const sideLead=state.sideSpeed*contact*cycle*.5;
                    if(f.side*state.sideSpeed<0)f.goal.addScaledVector(right,-sideLead*.85);
                    const side=(f.goal.x-position.x-velocity.x*remaining)*right.x+(f.goal.z-position.z-velocity.z*remaining)*right.z;
                    f.goal.addScaledVector(right,f.side*clamp(f.side*side,lateral*.45,lateral+.22)-side);
                }
                f.goal.y=feetY;project(f.goal,feetY);
                const runBlend=clamp((speed-2)/5,0,.9),easing=smooth(u)*(1-runBlend)+u*runBlend;
                f.goalYaw=yaw;f.yaw=turn(f.startYaw,f.goalYaw,easing);f.position.lerpVectors(f.start,f.goal,easing);const oldLift=Math.sin(Math.PI*u)*THREE.MathUtils.lerp(.065,.21,clamp(speed/9,0,1));const height=speed<=5?THREE.MathUtils.lerp(.065,.28,clamp((speed-1.4)/3.6,0,1)):THREE.MathUtils.lerp(.28,.42,clamp((speed-5)/4,0,1));const runningLift=Math.sin(Math.PI*Math.pow(u,.65))*height;f.position.y+=THREE.MathUtils.lerp(oldLift,runningLift,recovery)*clamp(speed/.8,0,1);f.contact=false;f.swing=u;
                if(u>.98){f.anchor.copy(f.goal);}
            }
            if(f.mode==='correct'){
                f.settleTime+=delta;const t=clamp(f.settleTime/.14,0,1);f.goal.copy(position).addScaledVector(right,f.side*lateral).addScaledVector(velocity,.025);if(recovery){const side=(f.goal.x-position.x)*right.x+(f.goal.z-position.z)*right.z;f.goal.addScaledVector(right,f.side*clamp(f.side*side,lateral*.45,lateral+.22)-side);}f.goal.y=feetY;project(f.goal,feetY);f.position.lerpVectors(f.start,f.goal,smooth(t));f.position.y+=Math.sin(Math.PI*t)*.065;f.goalYaw=yaw;f.yaw=turn(f.startYaw,f.goalYaw,smooth(t));f.contact=false;f.swing=t;if(t>=1){f.anchor.copy(f.goal);f.mode='stance';f.contact=true;state.stepCount++;}
            }
            if(!f.contact){
                if(recovery){const side=(f.position.x-position.x)*right.x+(f.position.z-position.z)*right.z;if(f.side*side<lateral*.35)f.position.addScaledVector(right,f.side*lateral*.35-side);}
                const hx=position.x+right.x*f.side*lateral,hz=position.z+right.z*f.side*lateral,dx=f.position.x-hx,dz=f.position.z-hz,d=Math.hypot(dx,dz);
                const vertical=hipHeight-state.hipDrop-(f.position.y-feetY+ankleHeight),reachLimit=Math.sqrt(Math.max(.002,(legLength-.01)**2-vertical*vertical));
                if(d>reachLimit){f.position.x=hx+dx*reachLimit/d;f.position.z=hz+dz*reachLimit/d;}
            }
            f.previousPhase=phase;
        }
        return state;
    }
    return {update,reset,getStepCount(){return state.stepCount;},getState(){return{...state,feet:feet.map(f=>({position:f.position.clone(),contact:f.contact,swing:f.swing,mode:f.mode,yaw:f.yaw,stance:f.stance}))};}};
}
