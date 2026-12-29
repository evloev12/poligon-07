// Short procedural effects only. One shared noise buffer, bounded voices, no music.
export function createAudio(camera) {
    let context,master,compressor,noise,active=false,unlocked=false,clock=0,lastRobotStep=-1,lastPlayerStep=0;
    let oldPosition=null,walkDistance=0,lastGaitStep=null;
    const voices=new Set();
    function initialize(){
        if(context)return true;
        const AudioContext=window.AudioContext||window.webkitAudioContext;if(!AudioContext)return false;
        try{context=new AudioContext();master=context.createGain();master.gain.value=active?.45:0;compressor=context.createDynamicsCompressor();compressor.threshold.value=-16;compressor.ratio.value=5;master.connect(compressor);compressor.connect(context.destination);
            noise=context.createBuffer(1,context.sampleRate,context.sampleRate);const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
            return true;
        }catch{return false;}
    }
    function unlock(){if(initialize()){unlocked=true;context.resume().catch(()=>{});}}
    document.addEventListener('pointerdown',unlock);document.addEventListener('keydown',unlock);
    function spatial(position){
        if(!position)return[1,0];const dx=position.x-camera.position.x,dy=position.y-camera.position.y,dz=position.z-camera.position.z,d=Math.hypot(dx,dy,dz);if(d>36)return[0,0];
        const e=camera.matrixWorld.elements;return[Math.min(1,4/Math.max(4,d))**1.25,Math.max(-1,Math.min(1,(dx*e[0]+dz*e[2])/Math.max(1,d)))];
    }
    function voice({frequency=80,end=35,duration=.12,volume=.2,type='noise',filter=1200,position}){
        if(!active||!unlocked||!context||context.state!=='running'||voices.size>=32)return;
        const [attenuation,pan]=spatial(position);if(attenuation<.015)return;
        const now=context.currentTime,source=type==='noise'?context.createBufferSource():context.createOscillator(),gain=context.createGain(),lowpass=context.createBiquadFilter(),panner=context.createStereoPanner();
        if(type==='noise'){source.buffer=noise;source.loop=true;}else{source.type=type;source.frequency.setValueAtTime(frequency,now);source.frequency.exponentialRampToValueAtTime(Math.max(10,end),now+duration);}
        lowpass.type='lowpass';lowpass.frequency.value=filter;gain.gain.setValueAtTime(.001,now);gain.gain.linearRampToValueAtTime(volume*attenuation,now+.004);gain.gain.exponentialRampToValueAtTime(.001,now+duration);panner.pan.value=pan;
        source.connect(lowpass);lowpass.connect(gain);gain.connect(panner);panner.connect(master);voices.add(source);
        source.onended=()=>{voices.delete(source);source.disconnect();lowpass.disconnect();gain.disconnect();panner.disconnect();};source.start(now,type==='noise'?Math.random()*.8:0);source.stop(now+duration+.01);
    }
    function shot(position,robot=false){voice({duration:.12,volume:robot?.28:.48,filter:robot?2200:3300,position});voice({type:'triangle',frequency:robot?155:110,end:38,duration:.11,volume:robot?.23:.4,position});}
    return {
        setActive(value){active=value;oldPosition=null;walkDistance=0;lastGaitStep=null;if(!context)return;master.gain.value=active?.45:0;if(active&&unlocked)context.resume().catch(()=>{});else{for(const source of voices){try{source.stop();}catch{}}context.suspend().catch(()=>{});}},
        shot,robotShot(position){shot(position,true);},
        robotStep(position){if(clock-lastRobotStep<.085)return;const [v]=spatial(position);if(v<.1)return;lastRobotStep=clock;voice({type:'triangle',frequency:160,end:65,duration:.07,volume:.11,position});voice({duration:.065,volume:.12,filter:800,position});},
        reload(){voice({duration:.16,volume:.23,filter:2400});voice({type:'square',frequency:135,end:75,duration:.045,volume:.04});},
        robotDown(position){voice({duration:.25,volume:.24,filter:1500,position});voice({type:'sawtooth',frequency:180,end:28,duration:.23,volume:.1,position});},
        pickup(){voice({type:'sine',frequency:430,end:850,duration:.25,volume:.2});},
        update(dt,state){if(!active)return;clock+=dt;if(Number.isFinite(state.stepCount)){if(lastGaitStep!==null&&state.stepCount>lastGaitStep&&state.grounded){lastPlayerStep=clock;voice({duration:.085,volume:.23,filter:650});voice({type:'sine',frequency:95,end:43,duration:.09,volume:.15});}lastGaitStep=state.stepCount;return;}const p=camera.position;if(oldPosition){const distance=Math.hypot(p.x-oldPosition.x,p.z-oldPosition.z);if(distance<2&&state.grounded){walkDistance+=distance;if(walkDistance>.95&&clock-lastPlayerStep>.12){walkDistance%=.95;lastPlayerStep=clock;voice({duration:.085,volume:.23,filter:650});voice({type:'sine',frequency:95,end:43,duration:.09,volume:.15});}}else walkDistance=0;oldPosition.copy(p);}else oldPosition=p.clone();},
        getState(){return{active,unlocked,voices:voices.size,contextState:context?.state||'uninitialized'};},
        dispose(){document.removeEventListener('pointerdown',unlock);document.removeEventListener('keydown',unlock);for(const s of voices){try{s.stop();}catch{}}context?.close();}
    };
}
