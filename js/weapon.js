import * as THREE from 'three';
import { createWeaponModel } from './weapon-model.js';

export function createWeapon({ scene, camera, canvas, shootables = [], targets, onShot, onReload } = {}) {
    let enabled = false;
    let firstPersonVisible = true, aimCamera = camera, muzzleSource = null;
    let ammo = 30;
    let reloading = false;
    let reloadRemaining = 0;
    let cooldown = 0;
    let shotsFired = 0;
    let lastHitTarget = null;
    let triggerDown = false;
    let grounded = true, motionPhase = 0, motionBlend = 0, motionValid = false, gaitPhase = null;
    const previousPosition = new THREE.Vector3();

    const model = createWeaponModel();
    const weaponGroup = model.group;
    weaponGroup.position.set(0.16, -0.175, -0.38);
    weaponGroup.scale.setScalar(.78);
    weaponGroup.name = 'player-weapon';
    weaponGroup.visible = false;
    camera.add(weaponGroup);
    const flashMesh = model.muzzleFlash;
    scene.traverse(object => {
        if (object.isLight) object.layers.enable(1);
    });

    let flashTimer = 0;
    let freshFlash = false;
    let recoilOffsetZ = 0;
    let recoilPitch = 0;

    // Bullet hole marks instancing or FIFO array
    const marksGroup = new THREE.Group();
    marksGroup.name = 'bullet-marks';
    scene.add(marksGroup);
    const markGeo = new THREE.PlaneGeometry(0.08, 0.08);
    const markCanvas = document.createElement('canvas');
    markCanvas.width = markCanvas.height = 64;
    const markContext = markCanvas.getContext('2d');
    const hole = markContext.createRadialGradient(32, 32, 0, 32, 32, 30);
    hole.addColorStop(0, 'rgba(3, 4, 4, 1)');
    hole.addColorStop(0.28, 'rgba(10, 12, 12, 1)');
    hole.addColorStop(0.45, 'rgba(85, 86, 78, 0.9)');
    hole.addColorStop(0.65, 'rgba(124, 122, 109, 0.6)');
    hole.addColorStop(1, 'rgba(124, 122, 109, 0)');
    markContext.fillStyle = hole;
    markContext.fillRect(0, 0, 64, 64);
    const markTexture = new THREE.CanvasTexture(markCanvas);
    markTexture.colorSpace = THREE.SRGBColorSpace;
    const markMat = new THREE.MeshBasicMaterial({map: markTexture, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2});
    const bulletMarks = [];

    // Raycaster for center-screen hitscan
    const raycaster = new THREE.Raycaster();
    const screenCenter = new THREE.Vector2(0, 0);
    const normal = new THREE.Vector3();
    const normalMatrix = new THREE.Matrix3();
    const instanceMatrix = new THREE.Matrix4();
    const worldMatrix = new THREE.Matrix4();
    const forward = new THREE.Vector3(0, 0, 1);
    const combined = [], aimHits = [], guardHits = [];
    const aimPoint = new THREE.Vector3(), shotOrigin = new THREE.Vector3(), shotDirection = new THREE.Vector3(), aimForward = new THREE.Vector3();

    // DOM UI elements query once with nullsafe
    const ammoCurrentEl = document.querySelector('#ammo-current');
    const ammoCapacityEl = document.querySelector('#ammo-capacity');
    const weaponStatusEl = document.querySelector('#weapon-status');

    function updateHUD() {
        if (ammoCurrentEl) ammoCurrentEl.textContent = ammo;
        if (ammoCapacityEl) ammoCapacityEl.textContent = '30';
        if (weaponStatusEl) {
            if (reloading) {
                weaponStatusEl.textContent = 'ПЕРЕЗАРЯДКА …';
            } else if (ammo === 0) {
                weaponStatusEl.textContent = 'НЕТ ПАТРОНОВ (R)';
            } else {
                weaponStatusEl.textContent = 'R — ПЕРЕЗАРЯДКА';
            }
        }
    }
    updateHUD();


    function fire() {
        if (!enabled || reloading || cooldown > 0 || ammo <= 0) return false;

        ammo--;
        shotsFired++;
        onShot?.();
        cooldown = 0.125; // <=8 shots/s strict min interval 0.125s
        flashTimer = 0.05;
        freshFlash = true;
        flashMesh.visible = true;
        recoilOffsetZ = 0.03;
        recoilPitch = 0.015;

        document.body.classList.add('is-firing');
        updateHUD();

        // Third-person aim converges on the reticle, with an eye-to-muzzle cover guard.
        camera.updateMatrixWorld(true);aimCamera.updateMatrixWorld(true);scene.updateMatrixWorld(true);
        combined.length=0;combined.push(...shootables,...(targets?.objects||[]));
        raycaster.near=0;raycaster.far=200;raycaster.setFromCamera(screenCenter,aimCamera);
        let intersects;
        if(aimCamera!==camera&&muzzleSource){
            aimHits.length=0;raycaster.intersectObjects(combined,false,aimHits);
            if(aimHits.length)aimPoint.copy(aimHits[0].point);else raycaster.ray.at(150,aimPoint);
            muzzleSource(shotOrigin);
            shotDirection.subVectors(shotOrigin,camera.position);const barrelDistance=shotDirection.length();
            guardHits.length=0;
            if(barrelDistance>.001){raycaster.set(camera.position,shotDirection.multiplyScalar(1/barrelDistance));raycaster.far=barrelDistance;raycaster.intersectObjects(combined,false,guardHits);}
            if(guardHits.length)intersects=guardHits;
            else {
                shotDirection.subVectors(aimPoint,shotOrigin);camera.getWorldDirection(aimForward);
                if(shotDirection.dot(aimForward)<=.001)shotDirection.copy(aimForward).multiplyScalar(150);
                const targetDistance=shotDirection.length();
                if(targetDistance>.001){raycaster.set(shotOrigin,shotDirection.multiplyScalar(1/targetDistance));raycaster.far=targetDistance+.05;}
                else {camera.getWorldDirection(shotDirection);raycaster.set(shotOrigin,shotDirection);raycaster.far=150;}
                aimHits.length=0;raycaster.intersectObjects(combined,false,aimHits);intersects=aimHits;
            }
        }else intersects=raycaster.intersectObjects(combined,false);

        if (intersects.length > 0) {
            const hit = intersects[0];

            const damageableId = hit.object.userData.robotId ?? hit.object.userData.trainingTarget;
            if (damageableId !== undefined) {
                lastHitTarget = damageableId;
                if (targets?.hit(hit.object)) document.body.classList.add('is-hit');
            } else {
                lastHitTarget = null;
                // Static impact tiny dark procedural bullet hole plane offset along correct WORLD surface normal
                if (hit.face && hit.point) {
                    worldMatrix.copy(hit.object.matrixWorld);
                    if (hit.instanceId !== undefined) {
                        hit.object.getMatrixAt(hit.instanceId, instanceMatrix);
                        worldMatrix.multiply(instanceMatrix);
                    }
                    normalMatrix.getNormalMatrix(worldMatrix);
                    normal.copy(hit.face.normal).applyMatrix3(normalMatrix).normalize();
                    if (normal.dot(raycaster.ray.direction) > 0) normal.negate();
                    const markMesh = new THREE.Mesh(markGeo, markMat);
                    markMesh.position.copy(hit.point).addScaledVector(normal, 0.004);
                    markMesh.quaternion.setFromUnitVectors(forward, normal);
                    marksGroup.add(markMesh);
                    bulletMarks.push(markMesh);

                    if (bulletMarks.length > 50) {
                        const oldest = bulletMarks.shift();
                        marksGroup.remove(oldest);
                    }
                }
            }
        } else {
            lastHitTarget = null;
        }

        if (ammo === 0) reload();
        return true;
    }

    function reload() {
        if (!enabled || reloading || ammo >= 30) return false;
        reloading = true;
        reloadRemaining = 1.5;
        onReload?.();
        updateHUD();
        return true;
    }

    // Input event listeners
    function onMouseDown(e) {
        if (!enabled || (document.pointerLockElement !== canvas && e.target !== canvas)) return;
        if (e.button === 0) {
            // Guard: UI button clicking entering must never shoot
            if (e.target && e.target.tagName === 'BUTTON') return;
            triggerDown = true;
            fire();
        }
    }

    function onMouseUp(e) {
        if (e.button === 0) {
            triggerDown = false;
        }
    }

    function onKeyDown(e) {
        if (!enabled || e.repeat) return;
        if (e.code === 'KeyR') {
            reload();
            e.preventDefault();
        }
    }

    function onBlur() {
        triggerDown = false;
    }

    // Listen on canvas when unlocked, document when locked or general
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onBlur);
    canvas.addEventListener('mouseleave', onBlur);

    // Public getters
    const getPose = () => ({ reloading, reloadProgress: reloading ? 1 - reloadRemaining / 1.5 : 0, firing:flashTimer>0, recoil:recoilPitch });

    return {
        get group() { return weaponGroup; },
        setGaitPhase(value) { gaitPhase = Number.isFinite(value) ? value : null; },
        setGrounded(value) { grounded = value; },
        getPose,
        setViewCamera(value, originProvider = null) { aimCamera=value||camera;muzzleSource=originProvider; },
        setFirstPersonVisible(value) { firstPersonVisible=Boolean(value);weaponGroup.visible=enabled&&firstPersonVisible; },
        update(dt) {
            if (!enabled) return;
            const clampedDt = Math.max(0, Math.min(dt, 0.1));

            if (cooldown > 0) {
                cooldown = Math.max(0, cooldown - clampedDt);
                if (cooldown < 1e-8) cooldown = 0;
            }

            if (reloading) {
                reloadRemaining -= clampedDt;
                if (reloadRemaining <= 1e-8) {
                    reloading = false;
                    ammo = 30;
                    reloadRemaining = 0;
                    updateHUD();
                }
            }

            // Continuous trigger for holding LMB (max 8/s handled by cooldown)
            if (enabled && triggerDown && !reloading && cooldown <= 0 && ammo > 0) {
                fire();
            }

            // Flash timer
            const justFired = freshFlash;
            freshFlash = false;
            if (flashTimer > 0 && !justFired) {
                flashTimer -= clampedDt;
                if (flashTimer <= 0) {
                    flashMesh.visible = false;
                    document.body.classList.remove('is-firing', 'is-hit');
                }
            }

            // Recoil decay exp(-18dt)
            const recoilDecay = justFired ? 1 : Math.exp(-18 * clampedDt);
            recoilOffsetZ *= recoilDecay;
            recoilPitch *= recoilDecay;

            // Reload lower animation offset
            let reloadOffset = 0;
            if (reloading) {
                const progress = 1 - (reloadRemaining / 1.5);
                reloadOffset = Math.sin(progress * Math.PI) * -0.135;
            }

            const traveled=motionValid?Math.hypot(camera.position.x-previousPosition.x,camera.position.z-previousPosition.z):0;
            previousPosition.copy(camera.position);motionValid=true;
            const walking=grounded&&traveled<2?traveled:0;
            if(gaitPhase===null)motionPhase+=walking*3.3;else motionPhase=gaitPhase;
            const target=Math.min(1,walking/Math.max(.0001,clampedDt)/5);
            motionBlend+=(target-motionBlend)*(1-Math.exp(-14*clampedDt));
            weaponGroup.position.set(0.16+Math.sin(motionPhase)*.003*motionBlend, -0.175 - reloadOffset + Math.cos(motionPhase*2)*.002*motionBlend, -0.38 + recoilOffsetZ);
            model.update(clampedDt, {reloading, reloadProgress: reloading ? 1 - reloadRemaining / 1.5 : 0});
            weaponGroup.rotation.x = recoilPitch;
            weaponGroup.rotation.z = reloadOffset * 1.4 + Math.sin(motionPhase)*.006*motionBlend;
        },

        setEnabled(bool) {
            if (enabled !== bool) motionValid = false;
            enabled = bool;
            if (!enabled) {
                triggerDown = false;
                weaponGroup.visible = false;
                document.body.classList.remove('is-firing', 'is-hit');
            } else {
                weaponGroup.visible = firstPersonVisible;
            }
        },

        fire,
        reload,

        reset() {
            motionPhase=motionBlend=0;motionValid=false;gaitPhase=null;
            enabled = false;
            triggerDown = false;
            ammo = 30;
            reloading = false;
            reloadRemaining = 0;
            cooldown = 0;
            shotsFired = 0;
            lastHitTarget = null;
            flashTimer = 0;
            freshFlash = false;
            flashMesh.visible = false;
            recoilOffsetZ = recoilPitch = 0;
            weaponGroup.visible = false;
            weaponGroup.position.set(0.16, -0.175, -0.38);
            weaponGroup.scale.setScalar(.78);
            weaponGroup.rotation.set(0, 0, 0);
            model.update(0, {reloading: false, reloadProgress: 0});
            bulletMarks.forEach(mark => marksGroup.remove(mark));
            bulletMarks.length = 0;
            combined.length = 0;
            document.body.classList.remove('is-firing', 'is-hit');
            updateHUD();
        },

        render(renderer) {
            if (!enabled || !firstPersonVisible) return;
            const previousLayers = camera.layers.mask;
            const previousAutoClear = renderer.autoClear;
            const previousBackground = scene.background;
            try {
                renderer.autoClear = false;
                scene.background = null;
                renderer.clearDepth();
                camera.layers.set(1);
                renderer.render(scene, camera);
            } finally {
                camera.layers.mask = previousLayers;
                renderer.autoClear = previousAutoClear;
                scene.background = previousBackground;
            }
        },

        getState() {
            return {
                ammo,
                reloading,
                reloadRemaining,
                cooldown,
                shotsFired,
                markCount: bulletMarks.length,
                lastHitTarget
            };
        },

        dispose() {
            document.removeEventListener('mousedown', onMouseDown);
            window.removeEventListener('mouseup', onMouseUp);
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('blur', onBlur);
            canvas.removeEventListener('mouseleave', onBlur);

            weaponGroup.removeFromParent();
            document.body.classList.remove('is-firing', 'is-hit');
            scene.remove(marksGroup);

            model.dispose();
            markTexture.dispose();
            markGeo.dispose();
            markMat.dispose();

            bulletMarks.length = 0;
            combined.length = 0;
        }
    };
}
