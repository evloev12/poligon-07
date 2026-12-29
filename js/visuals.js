import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

// Bound scene fill rate on Retina displays; DOM text remains at native screen density.
export function choosePixelRatio(width=window.innerWidth,height=window.innerHeight,density=window.devicePixelRatio){
    return Math.max(.75,Math.min(density||1,1.5,Math.sqrt(2_000_000/Math.max(1,width*height))));
}

// Contact shading in linear light; the first-person weapon is rendered afterwards.
export function createVisuals({renderer,scene,camera}) {
    const composer=new EffectComposer(renderer);
    // All pass sizes below are physical pixels, avoiding repeated DPR reallocations.
    composer.setPixelRatio(1);
    const world=new RenderPass(scene,camera);
    const ao=new GTAOPass(scene,camera,720,450);
    ao.updateGtaoMaterial({radius:.38,thickness:.65,distanceExponent:1.5,distanceFallOff:.85,scale:1,samples:12,screenSpaceRadius:false});
    ao.updatePdMaterial({radius:5,samples:8,rings:2,lumaPhi:10,depthPhi:2,normalPhi:3});
    ao.blendIntensity=.65;
    const detailShader={...FXAAShader,name:'DetailPreservingFXAA',uniforms:{...FXAAShader.uniforms,detailStrength:{value:.18}},
        fragmentShader:FXAAShader.fragmentShader
            .replace('uniform vec2 resolution;','uniform vec2 resolution; uniform float detailStrength;')
            .replace(/float _SubpixelBlending\s*=\s*1\.0;/,'float _SubpixelBlending = 0.50;')
            .replace(/return Sample\(\s*tex2D,\s*uv\s*\);/,`vec4 center=Sample(tex2D,uv);
                float average=(luminance.n+luminance.e+luminance.s+luminance.w)*0.25;
                float target=clamp(luminance.m+(luminance.m-average)*detailStrength,luminance.lowest,luminance.highest);
                if(luminance.m>0.001)center.rgb=clamp(center.rgb*(target/luminance.m),0.0,1.0);
                return center;`)};
    const antialias=new ShaderPass(detailShader);
    const output=new OutputPass();
    composer.addPass(world);composer.addPass(ao);composer.addPass(output);composer.addPass(antialias);
    const size=new THREE.Vector2();let lastWidth=0,lastHeight=0;
    function resize(width,height){
        renderer.getDrawingBufferSize(size);
        if(size.x===lastWidth&&size.y===lastHeight)return;
        lastWidth=size.x;lastHeight=size.y;
        composer.setSize(size.x,size.y);
        antialias.material.uniforms.resolution.value.set(1/size.x,1/size.y);
        const scale=Math.min(.5,960/size.x,600/size.y);
        ao.setSize(Math.max(1,Math.round(size.x*scale)),Math.max(1,Math.round(size.y*scale)));
    }
    resize(window.innerWidth,window.innerHeight);
    return {
        render(renderCamera,dt=0){world.camera=ao.camera=renderCamera;composer.render(dt);},
        prepare(compileVariants){
            const target=renderer.getRenderTarget(),override=scene.overrideMaterial;
            try {
                // Offscreen linear colour and the normal pass use different shader variants
                // from the display framebuffer; compile against the actual targets.
                renderer.setRenderTarget(composer.readBuffer);compileVariants();
                scene.overrideMaterial=ao.normalMaterial;
                renderer.setRenderTarget(ao.normalRenderTarget);compileVariants();
            } finally {scene.overrideMaterial=override;renderer.setRenderTarget(target);}
        },
        resize,
        getState(){return{aoWidth:ao.width,aoHeight:ao.height,intensity:ao.blendIntensity,detailStrength:antialias.uniforms.detailStrength.value};},
        dispose(){world.dispose();ao.dispose();ao.gtaoMaterial.dispose();ao.blendMaterial.dispose();antialias.dispose();output.dispose();composer.dispose();}
    };
}
