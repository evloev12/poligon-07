import * as THREE from 'three';

export function createWaves({robots,player,onChange,onWaveCompleted}) {
    let wave=0,score=0,pending=0,intermission=0,active=false,spawnTimer=0,lastDisplay='';
    const position=new THREE.Vector3();
    const points=robots.getSpawnPoints();
    function getState(){return{wave,score,pending,remaining:robots.count+pending,alive:robots.count,intermission,active};}
    function notify(force=false){const key=[wave,score,pending,robots.count,Math.ceil(intermission)].join('/');if(force||key!==lastDisplay){lastDisplay=key;onChange?.(getState());}}
    function spawnOne(){
        if(robots.count>=12||pending===0||points.length===0)return false;
        player.getPosition(position);const others=robots.getState(),offset=Math.floor(Math.random()*points.length);
        for(let i=0;i<points.length;i++){
            const p=points[(offset+i)%points.length];
            if((p.x-position.x)**2+(p.z-position.z)**2<144)continue;
            if(others.some(r=>(r.position.x-p.x)**2+(r.position.z-p.z)**2<4))continue;
            if(robots.spawn(p)){pending--;return true;}
        }
        return false;
    }
    function beginWave(){wave++;pending=Math.min(12,3+2*(wave-1));intermission=0;spawnTimer=0;while(pending&&robots.count<12){if(!spawnOne())break;}notify(true);}
    let completedWave=0;
    function completeWave(){if(completedWave===wave)return;completedWave=wave;intermission=5;onWaveCompleted?.(wave);}
    function reset(){completedWave=0;active=false;wave=0;score=0;pending=0;intermission=0;spawnTimer=0;lastDisplay='';robots.clear();notify(true);}
    return{
        start(){reset();active=true;beginWave();},reset,
        stop(){active=false;robots.setEnabled(false);},
        onRobotKilled(){if(!active)return;score+=100;if(!pending&&!robots.count)completeWave();notify(true);},
        update(dt){
            if(!active)return;const delta=Math.max(0,Math.min(dt,.1));
            if(intermission>0){intermission=Math.max(0,intermission-delta);if(intermission<1e-8)beginWave();else notify();return;}
            spawnTimer-=delta;if(pending&&robots.count<12&&spawnTimer<=0){spawnTimer=.35;spawnOne();notify();}
            if(!pending&&!robots.count){completeWave();notify();}
        },getState
    };
}
