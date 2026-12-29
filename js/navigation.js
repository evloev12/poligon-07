import * as THREE from 'three';

export function createNavigation(arena) {
    const colliders = arena.colliders || [], surfaces = arena.surfaces || [];
    const ramps = arena.ramps || surfaces.filter(s => s.kind === 'ramp');
    const bounds=arena.bounds||{minX:-31.05,maxX:31.05,minZ:-31.05,maxZ:31.05};
    const minX=Math.ceil(bounds.minX),minZ=Math.ceil(bounds.minZ);
    const sizeX=Math.floor(bounds.maxX)-minX+1,sizeZ=Math.floor(bounds.maxZ)-minZ+1,radius=.43,bodyHeight=1.8;
    const nodes = [], buckets = Array.from({length:sizeX*sizeZ},()=>[]);
    function inside(s,x,z,padding=0){return x>=s.minX-padding&&x<=s.maxX+padding&&z>=s.minZ-padding&&z<=s.maxZ+padding;}
    function heightAt(s,z){return s.kind==='ramp'?s.heightAtMin+(s.heightAtMax-s.heightAtMin)*Math.max(0,Math.min(1,(z-s.minZ)/(s.maxZ-s.minZ))):s.height;}
    function isWalkable(x,z,y){
        if(x<bounds.minX||x>bounds.maxX||z<bounds.minZ||z>bounds.maxZ)return false;
        if(y>.015&&!surfaces.some(s=>inside(s,x,z,.0001)&&Math.abs(heightAt(s,z)-y)<.03))return false;
        for(const b of colliders){
            if(x<=b.min.x-radius+.001||x>=b.max.x+radius-.001||z<=b.min.z-radius+.001||z>=b.max.z+radius-.001)continue;
            if(b.isBoundary||y<b.max.y-.32&&y+bodyHeight>b.min.y+.02)return false;
        }
        for(const s of ramps){
            if(!inside(s,x,z,radius))continue;
            const h=heightAt(s,z);
            if(y<h-.03&&y+bodyHeight>h-(s.thickness||.18)+.02)return false;
        }
        return true;
    }
    for(let c=0;c<sizeX;c++)for(let r=0;r<sizeZ;r++){
        const x=minX+c,z=minZ+r,heights=[0];
        for(const s of surfaces)if(inside(s,x,z)){const h=heightAt(s,z);if(!heights.some(y=>Math.abs(y-h)<.02))heights.push(h);}
        for(const y of heights)if(isWalkable(x,z,y)){
            const node={id:nodes.length,x,y,z,c,r,edges:[]};nodes.push(node);buckets[c*sizeZ+r].push(node);
        }
    }
    function bucket(c,r){return c>=0&&c<sizeX&&r>=0&&r<sizeZ?buckets[c*sizeZ+r]:[];}
    const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
    for(const n of nodes)for(const [dc,dr]of directions)for(const next of bucket(n.c+dc,n.r+dr)){
        if(Math.abs(n.y-next.y)>.35)continue;
        if(dc&&dr){
            const a=bucket(n.c+dc,n.r).some(p=>Math.abs(p.y-n.y)<=.35&&Math.abs(p.y-next.y)<=.35);
            const b=bucket(n.c,n.r+dr).some(p=>Math.abs(p.y-n.y)<=.35&&Math.abs(p.y-next.y)<=.35);
            if(!a||!b)continue;
        }
        if(!isWalkable((n.x+next.x)/2,(n.z+next.z)/2,(n.y+next.y)/2))continue;
        n.edges.push([next.id,Math.hypot(dc,dr,next.y-n.y)]);
    }
    const spawnPoints=nodes.filter(n=>Math.abs(n.y)<.001&&n.c%2===0&&n.r%2===0).map(n=>new THREE.Vector3(n.x,0,n.z));
    const costs=new Float64Array(nodes.length),parents=new Int32Array(nodes.length),closed=new Uint8Array(nodes.length);
    function nearest(v){let best=null,distance=Infinity;for(const n of nodes){const d=(n.x-v.x)**2+(n.z-v.z)**2+(n.y-v.y)**2*2;if(d<distance){distance=d;best=n;}}return best;}
    function findPath(start,goal){
        const from=nearest(start),to=nearest(goal);if(!from||!to)return[];
        costs.fill(Infinity);parents.fill(-1);closed.fill(0);
        const heap=[];
        function push(id,f){let i=heap.length;heap.push({id,f});while(i>0){const p=(i-1)>>1;if(heap[p].f<=f)break;[heap[i],heap[p]]=[heap[p],heap[i]];i=p;}}
        function pop(){const first=heap[0],last=heap.pop();if(heap.length){heap[0]=last;let i=0;while(true){let j=i*2+1;if(j>=heap.length)break;if(j+1<heap.length&&heap[j+1].f<heap[j].f)j++;if(heap[i].f<=heap[j].f)break;[heap[i],heap[j]]=[heap[j],heap[i]];i=j;}}return first.id;}
        const estimate=n=>Math.hypot(n.x-to.x,n.y-to.y,n.z-to.z);
        // Connect the actual continuous position to nearby supported nodes.
        // This avoids cutting across a gap when replanning halfway up a ramp.
        for(const n of nodes){
            const distance=Math.hypot(n.x-start.x,n.z-start.z);
            if(distance>1.45||Math.abs(n.y-start.y)>.35)continue;
            let clear=true;
            for(let i=1;i<=8;i++){const t=i/8;if(!isWalkable(start.x+(n.x-start.x)*t,start.z+(n.z-start.z)*t,start.y+(n.y-start.y)*t)){clear=false;break;}}
            if(clear){costs[n.id]=Math.hypot(distance,n.y-start.y);push(n.id,costs[n.id]+estimate(n));}
        }
        if(!heap.length)return[];
        let best=from,bestDistance=Infinity;
        while(heap.length){
            const id=pop();if(closed[id])continue;closed[id]=1;const n=nodes[id],d=estimate(n);
            if(d<bestDistance){best=n;bestDistance=d;}if(id===to.id){best=n;break;}
            for(const [other,cost]of n.edges){if(closed[other])continue;const candidate=costs[id]+cost;if(candidate<costs[other]){costs[other]=candidate;parents[other]=id;push(other,candidate+estimate(nodes[other]));}}
        }
        const path=[];for(let id=best.id;id>=0;id=parents[id]){const n=nodes[id];path.push(new THREE.Vector3(n.x,n.y,n.z));}
        path.reverse();return path;
    }
    return{findPath,spawnPoints,isWalkable,nodeCount:nodes.length};
}
