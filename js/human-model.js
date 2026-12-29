import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// Original procedural tailoring and skinning: no downloaded character assets.
export function createHumanModel(){
    const geometries=new Set(),skeletons=[],textures=[];
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d'),image=ctx.createImageData(256,256);let seed=317;
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const i=(y*256+x)*4,v=228+(seed%9)-4+Math.sin(x*.071)*4+Math.sin(y*.053)*3+((x+y*2)%6<2?8:-2);image.data[i]=image.data[i+1]=image.data[i+2]=v;image.data[i+3]=255;}
    ctx.putImageData(image,0,0);const fabric=new THREE.CanvasTexture(canvas);fabric.colorSpace=THREE.SRGBColorSpace;fabric.wrapS=fabric.wrapT=THREE.RepeatWrapping;fabric.repeat.set(4,4);textures.push(fabric);
    const bump=fabric.clone();bump.colorSpace=THREE.NoColorSpace;bump.needsUpdate=true;textures.push(bump);
    const cloth=(color,roughness=.95)=>new THREE.MeshStandardMaterial({color,map:fabric,bumpMap:bump,bumpScale:.003,roughness,metalness:0,envMapIntensity:.45});
    const materials={shirt:cloth(0x697164),pants:cloth(0x3c4443),nylon:cloth(0x555b49,.88),webbing:cloth(0x3a4436,.92),skin:new THREE.MeshStandardMaterial({color:0xc39e85,roughness:.83,metalness:0,bumpMap:bump,bumpScale:.00035}),gloves:new THREE.MeshStandardMaterial({color:0x30352d,roughness:.72,bumpMap:bump,bumpScale:.001,metalness:0}),boots:new THREE.MeshStandardMaterial({color:0x262b27,roughness:.68,bumpMap:bump,bumpScale:.0015}),sole:new THREE.MeshStandardMaterial({color:0x171b18,roughness:.97}),helmet:cloth(0x444d3e,.82),faceSkin:new THREE.MeshStandardMaterial({color:0xc39e85,vertexColors:true,roughness:.83,bumpMap:bump,bumpScale:.00035}),lip:new THREE.MeshStandardMaterial({color:0x8d6156,roughness:.85}),eyeWhite:new THREE.MeshStandardMaterial({color:0xbebbb0,roughness:.36}),iris:new THREE.MeshStandardMaterial({color:0x4b4937,roughness:.38}),pupil:new THREE.MeshStandardMaterial({color:0x101713,roughness:.26}),seams:cloth(0x525c51,.97),hair:new THREE.MeshStandardMaterial({color:0x211d18,roughness:.98}),goggles:new THREE.MeshStandardMaterial({color:0x263331,roughness:.18,metalness:.35,envMapIntensity:1}),metal:new THREE.MeshStandardMaterial({color:0x68736c,roughness:.45,metalness:.65})};
    // Skin has pores and oil variation, rather than textile weave.
    const skinCanvas=document.createElement('canvas');skinCanvas.width=skinCanvas.height=256;
    const skinContext=skinCanvas.getContext('2d'),skinPixels=skinContext.createImageData(256,256);let skinSeed=29017;
    for(let i=0;i<skinPixels.data.length;i+=4){skinSeed=(Math.imul(skinSeed,1664525)+1013904223)>>>0;const value=173+(skinSeed%31)-15-(skinSeed%41===0?25:0);skinPixels.data[i]=skinPixels.data[i+1]=skinPixels.data[i+2]=value;skinPixels.data[i+3]=255;}
    skinContext.putImageData(skinPixels,0,0);const skinDetail=new THREE.CanvasTexture(skinCanvas);skinDetail.wrapS=skinDetail.wrapT=THREE.RepeatWrapping;skinDetail.repeat.set(4,4);skinDetail.colorSpace=THREE.NoColorSpace;textures.push(skinDetail);
    for(const mat of [materials.skin,materials.faceSkin]){mat.bumpMap=mat.roughnessMap=skinDetail;mat.bumpScale=.00018;mat.roughness=.95;mat.envMapIntensity=.45;}
    // Original, seamless field camouflage, with subdued pigment and visible textile weave.
    const uniformCanvas=document.createElement('canvas');uniformCanvas.width=uniformCanvas.height=512;
    const uniformContext=uniformCanvas.getContext('2d');uniformContext.fillStyle='#7b8067';uniformContext.fillRect(0,0,512,512);
    let uniformSeed=1871;const rand=()=>{uniformSeed=(Math.imul(uniformSeed,1664525)+1013904223)>>>0;return uniformSeed/4294967296;};
    const palette=[[113,119,99],[98,107,87],[139,136,109],[75,86,69]];
    function noise(x,y,n,seed){
        const fx=x*n/512,fy=y*n/512,ix=Math.floor(fx),iy=Math.floor(fy);let tx=fx-ix,ty=fy-iy;tx=tx*tx*(3-2*tx);ty=ty*ty*(3-2*ty);
        const hash=(a,b)=>{let h=Math.imul((a+n)%n+seed,374761393)^Math.imul((b+n)%n,668265263);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;};
        return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(ix,iy),hash(ix+1,iy),tx),THREE.MathUtils.lerp(hash(ix,iy+1),hash(ix+1,iy+1),tx),ty);
    }
    const uniformPixels=uniformContext.createImageData(512,512);
    for(let y=0;y<512;y++)for(let x=0;x<512;x++){
        const f=noise(x,y,7,173)*.45+noise(x,y,19,241)*.30+noise(x,y,43,127)*.25;
        const paint=palette[f<.39?3:f<.49?1:f<.60?0:2],i=(y*512+x)*4;
        const weave=(rand()-.5)*5+((x+y*2)%5===0?3:-1);
        for(let c=0;c<3;c++)uniformPixels.data[i+c]=paint[c]+weave;uniformPixels.data[i+3]=255;
    }
    uniformContext.putImageData(uniformPixels,0,0);
    const uniformTexture=new THREE.CanvasTexture(uniformCanvas);uniformTexture.colorSpace=THREE.SRGBColorSpace;uniformTexture.wrapS=uniformTexture.wrapT=THREE.RepeatWrapping;uniformTexture.anisotropy=8;textures.push(uniformTexture);
    materials.shirt.map=materials.pants.map=uniformTexture;materials.shirt.color.setHex(0xffffff);materials.pants.color.setHex(0xd3d4c8);
    materials.nylon.color.setHex(0x4c5443);materials.gloves.color.setHex(0x3a3b31);
    const own=g=>(geometries.add(g),g);
    const box=own(new RoundedBoxGeometry(1,1,1,3,.10)),sphere=own(new THREE.SphereGeometry(1,20,12)),cylinder=own(new THREE.CylinderGeometry(1,1,1,10));
    const detailBox=own(new THREE.BoxGeometry(1,1,1)),detailSphere=own(new THREE.SphereGeometry(1,12,8));
    const matrix=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),p=new THREE.Vector3(),s=new THREE.Vector3();
    function transformed(source,x,y,z,w,h,d,rx=0,ry=0,rz=0){const g=source.index?source.toNonIndexed():source.clone();p.set(x,y,z);s.set(w,h,d);q.setFromEuler(e.set(rx,ry,rz));matrix.compose(p,q,s);g.applyMatrix4(matrix);return g;}
    function loft(rings,segments=24,fold=0){
        const v=[],uv=[],indices=[];
        for(let j=0;j<rings.length;j++){const [y,rx,rz,cx=0,cz=0]=rings[j];for(let i=0;i<=segments;i++){const a=i/segments*Math.PI*2,wrinkle=1+fold*Math.sin(j*2.37+a*3)*Math.sin(Math.PI*j/(rings.length-1));v.push(cx+Math.cos(a)*rx*wrinkle,y,cz+Math.sin(a)*rz*wrinkle);uv.push(i/segments,j/(rings.length-1));}}
        for(let j=0;j<rings.length-1;j++)for(let i=0;i<segments;i++){const a=j*(segments+1)+i,b=a+segments+1;if(rings[rings.length-1][0]>=rings[0][0])indices.push(a,b,a+1,a+1,b,b+1);else indices.push(a,a+1,b,a+1,b+1,b);}
        const increasing=rings[rings.length-1][0]>=rings[0][0];
        for(const end of [0,rings.length-1]){const ring=rings[end],center=v.length/3;v.push(ring[3]||0,ring[0],ring[4]||0);uv.push(.5,end===0?0:1);for(let i=0;i<segments;i++){const a=end*(segments+1)+i,b=a+1;if((end===0)===increasing)indices.push(center,a,b);else indices.push(center,b,a);}}
        const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
        // Join the duplicated UV seam without a visible hard edge.
        const n=g.attributes.normal;for(let j=0;j<rings.length;j++){const a=j*(segments+1),b=a+segments;p.set(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize();n.setXYZ(a,p.x,p.y,p.z);n.setXYZ(b,p.x,p.y,p.z);}return own(g);
    }
    function denseRings(rings,spacing=.020){const result=[];for(let i=0;i<rings.length-1;i++){const a=rings[i],b=rings[i+1],n=Math.max(1,Math.ceil(Math.abs(b[0]-a[0])/spacing));for(let j=0;j<n;j++){const t=j/n;result.push(Array.from({length:5},(_,k)=>THREE.MathUtils.lerp(a[k]||0,b[k]||0,t)));}}result.push(rings.at(-1));return result;}
    function finishSurface(g,rings,segments){g.computeVertexNormals();const n=g.attributes.normal;for(let j=0;j<rings.length;j++){const a=j*(segments+1),b=a+segments;p.set(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize();n.setXYZ(a,p.x,p.y,p.z);n.setXYZ(b,p.x,p.y,p.z);}}
    function clothFolds(g,rings,segments,joint,cuff){const v=g.attributes.position;for(let i=0;i<rings.length*(segments+1);i++){const x=v.getX(i),y=v.getY(i),z=v.getZ(i),angle=Math.atan2(z,x),fold=Math.exp(-(((y-joint)/.075)**2))*.075+Math.exp(-(((y-cuff)/.032)**2))*.055,amount=1+Math.sin(y*160+Math.sin(angle*2))*fold*(.45+.55*Math.max(0,Math.sin(angle)));v.setXYZ(i,x*amount,y,z*amount);}finishSurface(g,rings,segments);}
    function batch(){return new Map();}
    function add(b,mat,source,...transform){if(!b.has(mat))b.set(mat,[]);b.get(mat).push(transformed(source,...transform));}
    function flush(b,parent,name){const meshes=[];for(const [mat,parts]of b){const raw=mergeGeometries(parts),g=own(mergeVertices(raw,.00001));raw.dispose();parts.forEach(g=>g.dispose());const m=new THREE.Mesh(g,mat);m.receiveShadow=true;m.name=name;parent.add(m);meshes.push(m);}return meshes;}
    const body=new THREE.Group();body.name='player-body';
    const torsoRig=new THREE.Group();torsoRig.name='player-torso-rig';body.add(torsoRig);
    
    // Natural anatomical upper torso contour with organic pectorals/deltoid roots and cloth drape
    const trunk=loft([
        [.96,.17,.11,0,.06],
        [1.02,.19,.125,0,.06],
        [1.12,.205,.135,0,.055],
        [1.24,.235,.14,0,.05],
        [1.35,.245,.132,0,.048], // broad natural shoulder span without toy ball shoulders
        [1.43,.21,.105,0,.048],
        [1.48,.13,.078,0,.048],
        [1.52,.072,.062,0,.048]
    ],32,.04);
    const torso=new THREE.Mesh(trunk,materials.shirt);torso.name='player-torso';torso.receiveShadow=true;torsoRig.add(torso);
    
    const tailoring=batch();
    for(const side of [-1,1]){
        // Anatomical shoulder caps flowing seamlessly into the torso without isolated spherical bumps
        
        add(tailoring,materials.seams,box,side*.192,1.43,.042,.024,.010,.180,0,0,side*.14);
    }
    add(tailoring,materials.seams,box,0,1.42,-.045,.020,.115,.007);
    for(const side of [-1,1])add(tailoring,materials.shirt,box,side*.042,1.49,.045,.026,.058,.125,0,0,side*.22);
    flush(tailoring,torsoRig,'player-tailoring');
    
    const gear=batch();
    add(gear,materials.nylon,box,0,1.265,-.089,.32,.37,.048);add(gear,materials.nylon,box,0,1.265,.207,.31,.35,.044);
    for(const x of [-.13,.13]){add(gear,materials.webbing,box,x,1.45,.045,.045,.026,.30);add(gear,materials.webbing,box,x,1.30,-.118,.033,.28,.012);}
    for(const y of [1.14,1.20,1.26,1.32])for(const z of [-.118,.233]){add(gear,materials.webbing,box,0,y,z,.28,.016,.009);for(const x of [-.10,0,.10])add(gear,materials.nylon,box,x,y,z+Math.sign(z)*.005,.007,.019,.006);}
    for(const x of [-.105,0,.105]){add(gear,materials.nylon,box,x,1.16,-.145,.083,.14,.05);add(gear,materials.webbing,box,x,1.21,-.174,.072,.026,.012);}
    add(gear,materials.nylon,box,-.13,1.30,.251,.07,.14,.038);add(gear,materials.sole,cylinder,-.14,1.43,.25,.004,.18,.004);add(gear,materials.metal,box,.17,1.36,-.12,.024,.034,.012);
    // Stitching and exposed zip teeth share the carrier's existing material batches.
    const sewing=gear;
    for(const x of [-.105,0,.105])for(let j=0;j<7;j++){add(sewing,materials.webbing,detailBox,x-.031+j*.010,1.214,-.182,.004,.0014,.0015);}
    for(let j=0;j<8;j++)for(const side of [-1,1])add(sewing,materials.metal,detailBox,.018+side*.0025,1.463+j*.0055,-.035,.003,.002,.0018);
    add(sewing,materials.nylon,detailBox,.018,1.503,-.039,.008,.014,.003);
    flush(gear,torsoRig,'player-carrier');
    
    const pelvis=new THREE.Group();pelvis.name='player-pelvis';body.add(pelvis);
    const hip=loft([[.84,.10,.080,0,.055],[.875,.175,.115,0,.055],[.91,.21,.13,0,.055],[.99,.195,.115,0,.055],[1.02,.18,.102,0,.055]],28,.015);const hipMesh=new THREE.Mesh(hip,materials.pants);hipMesh.receiveShadow=true;pelvis.add(hipMesh);
    
    const belt=batch(),beltShape=loft([[.987,.192,.122,0,.055],[1.024,.190,.120,0,.055]],32);add(belt,materials.webbing,beltShape,0,0,0,1,1,1);add(belt,materials.metal,box,.025,1.005,-.076,.055,.028,.01);add(belt,materials.nylon,box,.207,.94,.04,.042,.13,.085);flush(belt,pelvis,'player-belt');
    
    const neck=batch();const neckShape=loft([[1.50,.060,.051],[1.53,.052,.048],[1.565,.047,.043],[1.592,.044,.041]],24);add(neck,materials.skin,neckShape,0,0,.055,1,1,1);flush(neck,torsoRig,'player-neck');
    
    const head=new THREE.Group();head.name='player-head';head.position.set(0,1.68,.05);body.add(head);
    // Refined continuous sculpted face mesh with prominent cheekbones, jaw, eye sockets, subtle skin/stubble details
    const profiles=[[-.118,.034,.049,-.006],[-.102,.052,.061,-.007],[-.072,.067,.069,-.003],[-.040,.078,.073,0],[-.006,.083,.077,.002],[.032,.082,.079,.006],[.070,.077,.075,.009],[.104,.062,.060,.010],[.126,.014,.020,.010]];
    const headRings=[];
    for(let j=0;j<=52;j++){const y=-.118+j/52*.244;let k=0;while(k<profiles.length-2&&profiles[k+1][0]<y)k++;const a=profiles[k],b=profiles[k+1],t=(y-a[0])/(b[0]-a[0]);headRings.push([y,THREE.MathUtils.lerp(a[1],b[1],t),THREE.MathUtils.lerp(a[2],b[2],t),0,THREE.MathUtils.lerp(a[3],b[3],t)]);}
    const skull=loft(headRings,64),pos=skull.attributes.position,colors=[];
    const gaussian=(x,y,cx,cy,wx,wy)=>Math.exp(-(((x-cx)/wx)**2+((y-cy)/wy)**2));
    for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),front=THREE.MathUtils.smoothstep(-z,.022,.066);
        let depth=.017*gaussian(x,y,0,.010,.012,.034)+.022*gaussian(x,y,0,-.016,.013,.013);
        for(const side of [-1,1]){
            depth+=.0065*gaussian(x,y,side*.050,-.014,.020,.022); // refined cheekbones
            depth-=.008*gaussian(x,y,side*.033,.022,.015,.010); // deeper eye sockets
            depth+=.005*gaussian(x,y,side*.032,.044,.024,.008); // jaw contour
        }
        depth+=.006*gaussian(x,y,0,-.052,.026,.012)+.007*gaussian(x,y,0,-.090,.029,.016);
        pos.setZ(i,z-front*depth);
        const beard=front*(1-THREE.MathUtils.smoothstep(y,-.078,-.030))*.19;
        const cheeks=front*(gaussian(x,y,-.052,-.018,.022,.022)+gaussian(x,y,.052,-.018,.022,.022))*.04;
        const grain=Math.sin(i*37.21)*Math.sin(i*.79)*.009;
        const eyeShadow=front*(gaussian(x,y,-.033,.008,.018,.007)+gaussian(x,y,.033,.008,.018,.007))*.035;
        const hairFade=(1-front)*THREE.MathUtils.smoothstep(y,-.060,.008);colors.push(THREE.MathUtils.lerp(.97-beard-eyeShadow+grain,.13+grain,hairFade),THREE.MathUtils.lerp(.97-beard-cheeks-eyeShadow+grain,.14+grain,hairFade),THREE.MathUtils.lerp(.97-beard-cheeks-eyeShadow+grain,.13+grain,hairFade));
    }
    skull.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));finishSurface(skull,headRings,64);
    const skinHead=new THREE.Mesh(skull,materials.faceSkin);skinHead.name='player-sculpted-face';skinHead.receiveShadow=true;head.add(skinHead);
    const face=batch();
    function line(b,mat,points,radius){const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));const g=own(new THREE.TubeGeometry(curve,Math.max(8,points.length*4),radius,5,false));add(b,mat,g,0,0,0,1,1,1);}
    for(const side of [-1,1]){
        add(face,materials.skin,sphere,side*.084,-.006,.011,.011,.023,.014);
        add(face,materials.lip,sphere,side*.090,-.004,.003,.003,.014,.007);
        // Natural small eyes recessed in socket with eyelid contours
        add(face,materials.eyeWhite,sphere,side*.033,.022,-.074,.012,.0055,.0065);
        add(face,materials.iris,sphere,side*.033,.022,-.080,.004,.0042,.0016);
        add(face,materials.pupil,sphere,side*.033,.022,-.0815,.0018,.0022,.0007);
        add(face,materials.eyeWhite,sphere,side*.032,.023,-.0821,.00065,.0009,.0003);
        add(face,materials.lip,sphere,side*.020,.022,-.078,.0016,.0013,.001);
        line(face,materials.skin,[[side*.018,.023,-.078],[side*.028,.028,-.080],[side*.038,.028,-.079],[side*.046,.023,-.074]],.0022);
        line(face,materials.skin,[[side*.018,.021,-.078],[side*.032,.019,-.080],[side*.046,.023,-.074]],.0018);
        line(face,materials.hair,[[side*.018,.039,-.078],[side*.032,.041,-.079],[side*.047,.038,-.074]],.0016);
        add(face,materials.lip,sphere,side*.008,-.029,-.096,.0038,.0019,.0024);
    }
    line(face,materials.lip,[[-.018,-.055,-.076],[-.008,-.053,-.081],[0,-.054,-.082],[.008,-.053,-.081],[.018,-.055,-.076]],.0017);
    line(face,materials.skin,[[-.016,-.057,-.077],[0,-.059,-.082],[.016,-.057,-.077]],.0022);

    const cap=own(new THREE.SphereGeometry(1,36,20,0,Math.PI*2,0,1.54));add(face,materials.helmet,cap,0,.039,.008,.104,.122,.102);
    for(const side of [-1,1]){add(face,materials.sole,box,side*.100,.032,.016,.010,.024,.080);line(face,materials.webbing,[[side*.079,.010,.006],[side*.071,-.060,-.013],[side*.042,-.102,-.032]],.0038);}
    add(face,materials.metal,box,0,.082,-.092,.037,.026,.014);add(face,materials.helmet,box,0,.044,-.088,.158,.012,.036);flush(face,head,'player-head-detail');

    // Continuous tailored trousers with shaped cross-sections and irregular knee/thigh folds
    const legs=[];const trouserMaterial=materials.trouser=materials.pants.clone();trouserMaterial.vertexColors=true;
    const legRings=[[.045,.10,.09],[0,.11,.093],[-.12,.105,.089],[-.25,.092,.080],[-.34,.074,.068],[-.395,.069,.063],[-.445,.070,.064],[-.50,.073,.065],[-.58,.078,.070],[-.67,.072,.066],[-.72,.069,.062],[-.76,.073,.065],[-.79,.065,.059],[-.82,.068,.060],[-.86,.061,.055]];
    for(const side of [-1,1]){
        const sampledLeg=denseRings(legRings),base=loft(sampledLeg,32,.025);clothFolds(base,sampledLeg,32,-.43,-.79);const parts=[transformed(base,0,0,0,1,1,1)];
        parts.push(transformed(box,side*.078,-.19,.015,.050,.16,.125),transformed(box,side*.094,-.12,.015,.023,.035,.128));
        const raw=mergeGeometries(parts),g=own(mergeVertices(raw,.00001));raw.dispose();parts.forEach(g=>g.dispose());const indices=[],weights=[],a=g.attributes.position;
        for(let i=0;i<a.count;i++){const y=a.getY(i),t=THREE.MathUtils.smoothstep(-y,.39,.47);indices.push(0,1,0,0);weights.push(1-t,t,0,0);}
        g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4));g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
        const shades=[];
        for(let i=0;i<a.count;i++){const y=a.getY(i),theta=Math.atan2(a.getZ(i),a.getX(i));const seam=Math.exp(-((Math.sin(theta)*10)**2))*.095;const crease=Math.exp(-(((y+.43)/.055)**2))*(.045+.03*Math.sin(y*250));const shade=.98-seam-crease;shades.push(shade,shade,shade);}
        g.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));
        const skin=new THREE.SkinnedMesh(g,trouserMaterial);skin.position.set(side*.112,.94,.055);skin.name=side<0?'left-pants':'right-pants';skin.receiveShadow=true;skin.frustumCulled=false;body.add(skin);
        const thigh=new THREE.Bone(),shin=new THREE.Bone(),foot=new THREE.Bone();thigh.name=side<0?'left-thigh':'right-thigh';shin.name=side<0?'left-shin':'right-shin';shin.position.y=-.43;foot.position.y=-.43;thigh.add(shin);shin.add(foot);skin.add(thigh);
        body.updateMatrixWorld(true);const skeleton=new THREE.Skeleton([thigh,shin,foot]);skin.bind(skeleton);skeletons.push(skeleton);
        const boot=batch();
        const soleShape=new THREE.Shape();soleShape.moveTo(-.060,-.080);soleShape.quadraticCurveTo(0,-.102,.060,-.080);soleShape.quadraticCurveTo(.085,-.035,.083,.10);soleShape.quadraticCurveTo(.084,.205,.060,.244);soleShape.quadraticCurveTo(0,.274,-.060,.244);soleShape.quadraticCurveTo(-.084,.205,-.083,.10);soleShape.quadraticCurveTo(-.085,-.035,-.060,-.080);soleShape.closePath();
        const soleGeo=own(new THREE.ExtrudeGeometry(soleShape,{depth:.028,bevelEnabled:true,bevelThickness:.004,bevelSize:.004,bevelSegments:2,steps:1,curveSegments:12}));soleGeo.rotateX(-Math.PI/2);add(boot,materials.sole,soleGeo,0,-.076,0,1,1,1);
        const vamp=loft([[.078,.056,.064,0,.034],[.02,.071,.065,0,.015],[-.06,.080,.055,0,.004],[-.15,.077,.042,0,-.009],[-.222,.060,.032,0,-.015],[-.254,.012,.013,0,-.031]],28);
        const vp=vamp.attributes.position;for(let i=0;i<vp.count;i++){const y=vp.getY(i),z=vp.getZ(i);vp.setY(i,z);vp.setZ(i,y);}vamp.setIndex(Array.from(vamp.index.array).reduce((out,value,index,array)=>{if(index%3===0)out.push(array[index],array[index+2],array[index+1]);return out;},[]));vamp.computeVertexNormals();add(boot,materials.boots,vamp,0,0,0,1,1,1);
        const shaft=loft([[-.015,.061,.068],[.025,.065,.070],[.075,.063,.064],[.125,.059,.057],[.16,.057,.054]],24,.014);add(boot,materials.boots,shaft,0,0,.018,1,1,1);
        for(const [z,y]of [[-.032,.071],[-.065,.064],[-.10,.058],[-.135,.048]]){add(boot,materials.webbing,box,0,y,z,.083,.004,.005,0,.26);add(boot,materials.webbing,box,0,y+.003,z,.083,.004,.005,0,-.26);}
        for(const z of [-.20,-.12,-.04,.055])for(const x of [-.065,.065])add(boot,materials.sole,box,x,-.075,z,.021,.010,.030);const bootMeshes=flush(boot,foot,'player-boot');bootMeshes.forEach(m=>m.scale.set(.82,1,.84));legs.push({thigh,shin,foot,skin});
    }

    // Anatomical arms with shaped cross-sections, elbow folds, seams, and real glove palm/knuckle silhouettes & fingers
    const armUpper=loft([[-.5,1.05,.92],[-.38,1.12,.96],[-.17,1.02,.92],[.10,.89,.79],[.24,.82,.76],[.34,.85,.78],[.40,.75,.70],[.5,.73,.68]],24,.03);
    const armLower=loft([[-.5,1.02,.87],[-.30,1.04,.89],[-.06,.96,.82],[.16,.88,.76],[.28,.92,.78],[.36,.80,.69],[.46,.73,.65],[.5,.72,.64]],24,.03);
    const fingerShape=own(new THREE.CylinderGeometry(.80,1,1,12));
    const rightPalm=loft([[-.046,.009,.018,.003,.008],[-.030,.015,.028,.001,.003],[0,.018,.030,0,0],[.029,.015,.026,-.001,-.003],[.045,.009,.018,-.003,-.004]],24,.012);
    const leftPalm=loft([[-.057,.015,.020],[-.042,.029,.026],[0,.033,.028],[.036,.028,.025],[.057,.017,.016]],24,.012);
    const direction=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
    function handGeometry(left){
        const pieces=[];const piece=(geo,...args)=>pieces.push(transformed(geo,...args));
        // Real glove palm and padded knuckle silhouettes
        if(left)piece(leftPalm,-.010,-.015,0,1,1,1,Math.PI/2);else {piece(rightPalm,.043,-.003,.007,1,1,1);piece(sphere,.059,-.025,.029,.014,.026,.024);}
        function finger(points,radius){for(let j=0;j<points.length-1;j++){const a=new THREE.Vector3(...points[j]),b=new THREE.Vector3(...points[j+1]);direction.subVectors(b,a);const length=direction.length();q.setFromUnitVectors(up,direction.multiplyScalar(1/length));e.setFromQuaternion(q);piece(fingerShape,(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2,radius*(1-j*.09),length,radius*(1-j*.09),e.x,e.y,e.z);piece(sphere,b.x,b.y,b.z,radius*(.86-j*.08),radius*(.86-j*.08),radius*(.86-j*.08));}}
        for(let i=0;i<4;i++){
            if(left){const z=-.039+i*.026;finger([[-.032,-.023,z],[.014,-.026,z],[.042,.002,z],[.039,.041,z]],.0074);}
            else {const y=-.031+i*.019;if(i===3)finger([[.052,.028,-.011],[.035,.041,-.04],[.028,.041,-.072],[.009,.034,-.071]],.0072);else{const length=[.84,.94,1][i];finger([[.053,y,-.011],[.035,y,-.038],[-.001*length,y,-.049],[-.033*length,y,-.030]],.0076);}}
        }
        if(left)finger([[-.034,-.010,.036],[-.046,.036,.04],[-.021,.085,.036]],.0098);else finger([[.056,.031,.022],[.026,.048,.046],[-.009,.040,.036]],.0102);
        // Shallow glove knuckle pads rather than spherical fingertips used as detail.
        for(let i=0;i<3;i++){if(left)piece(detailSphere,.044,.010,-.039+i*.026,.007,.0035,.007);else piece(detailSphere,.061,-.031+i*.019,.005,.0038,.0075,.009);}
        const raw=mergeGeometries(pieces),g=own(mergeVertices(raw,.00001));raw.dispose();pieces.forEach(g=>g.dispose());
        const a=g.attributes.position,tints=[];
        for(let i=0;i<a.count;i++){const y=a.getY(i),x=a.getX(i),seam=left?Math.exp(-(((a.getZ(i)-.025)/.003)**2)):Math.exp(-(((y+.015)/.003)**2));const shade=.97-seam*.10*(x>.035?1:.3);tints.push(shade,shade,shade);}
        g.setAttribute('color',new THREE.Float32BufferAttribute(tints,3));return g;
    }
    materials.gloves.vertexColors=true;
    const armGeometries={upper:armUpper,lower:armLower,leftHand:handGeometry(true),rightHand:handGeometry(false)};
    const upperLength=.33,lowerLength=.28,totalLength=upperLength+lowerLength;
    const sleeveRings=[[.065,.015,.018],[.045,.043,.040],[.018,.060,.055],[0,.064,.058],[-.045,.068,.062],[-.10,.066,.060],[-.16,.062,.056],[-.23,.056,.050],[-.28,.050,.045],[-.307,.052,.047],[-.324,.048,.044],[-.340,.052,.047],[-.36,.049,.044],[-.390,.052,.045],[-.42,.049,.043],[-.46,.047,.042],[-.50,.044,.039],[-.545,.040,.036],[-.570,.042,.037],[-.584,.037,.034],[-.595,.038,.035],[-.610,.035,.032]];
    const sampledSleeve=denseRings(sleeveRings,.015),sleeveShape=loft(sampledSleeve,32,.020);clothFolds(sleeveShape,sampledSleeve,32,-.33,-.58);
    const sleeveColors=[];
    for(let i=0;i<sleeveShape.attributes.position.count;i++){
        const v=sleeveShape.attributes.position,y=v.getY(i),x=v.getX(i),z=v.getZ(i);
        const cuff=1-THREE.MathUtils.smoothstep(y,-.596,-.578),crease=Math.exp(-(((y+.326)/.017)**2))*.09;
        const seam=Math.exp(-(((Math.atan2(z,x)-.25)/.055)**2))*.095;
        const shade=.97-cuff*.12-crease-seam;
        sleeveColors.push(shade,shade,shade);
    }
    sleeveShape.setAttribute('color',new THREE.Float32BufferAttribute(sleeveColors,3));
    const sleeveMaterial=materials.sleeve=materials.shirt.clone();sleeveMaterial.vertexColors=true;
    const sleeveIndices=[],sleeveWeights=[];
    for(let i=0;i<sleeveShape.attributes.position.count;i++){const y=sleeveShape.attributes.position.getY(i),t=THREE.MathUtils.smoothstep(-y,.305,.355);sleeveIndices.push(0,1,0,0);sleeveWeights.push(1-t,t,0,0);}
    sleeveShape.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(sleeveIndices,4));sleeveShape.setAttribute('skinWeight',new THREE.Float32BufferAttribute(sleeveWeights,4));
    function createSleevedArm(parent,name){
        const skin=new THREE.SkinnedMesh(sleeveShape,sleeveMaterial);skin.name=name;skin.frustumCulled=false;skin.receiveShadow=true;parent.add(skin);
        const upperBone=new THREE.Bone(),lowerBone=new THREE.Bone(),wristBone=new THREE.Bone();lowerBone.position.y=-upperLength;wristBone.position.y=-lowerLength;upperBone.add(lowerBone);lowerBone.add(wristBone);skin.add(upperBone);
        parent.updateWorldMatrix(true,true);const skeleton=new THREE.Skeleton([upperBone,lowerBone,wristBone]);skin.bind(skeleton);skeletons.push(skeleton);return{skin,upperBone,lowerBone,wristBone};
    }
    const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=64;const c=shadowCanvas.getContext('2d'),gradient=c.createRadialGradient(32,32,3,32,32,31);gradient.addColorStop(0,'rgba(0,0,0,.5)');gradient.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=gradient;c.fillRect(0,0,64,64);const shadowTexture=new THREE.CanvasTexture(shadowCanvas);textures.push(shadowTexture);const shadowMaterial=new THREE.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false});const shadowGeometry=own(new THREE.PlaneGeometry(.85,.65));shadowGeometry.rotateX(-Math.PI/2);const contactShadow=new THREE.Mesh(shadowGeometry,shadowMaterial);contactShadow.position.set(0,.015,.055);body.add(contactShadow);
    for(const child of torsoRig.children)child.position.y-=1.02;
    torsoRig.position.y=1.02;body.updateMatrixWorld(true);torsoRig.attach(head);
    return {body,torsoRig,pelvis,head,legs,contactShadow,materials,geometries,armGeometries,createSleevedArm,dispose(){skeletons.forEach(s=>s.dispose());geometries.forEach(g=>g.dispose());Object.values(materials).forEach(m=>m.dispose());textures.forEach(t=>t.dispose());shadowMaterial.dispose();}};
}
