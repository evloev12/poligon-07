import * as THREE from 'three';
import { createArena } from './arena.js';
import { createPlayer } from './player.js';
import { createScreen } from './screen.js';
import { createRobots } from './robots.js';
import { createWeapon } from './weapon.js';
import { createWaves } from './waves.js';
import { createSupplies } from './supplies.js';
import { createAudio } from './audio.js';
import { createAvatar } from './avatar.js';
import { createViewCamera } from './view-camera.js';
import { createLightingEnvironment } from './environment.js';
import { createVisuals, choosePixelRatio } from './visuals.js';

try {
    const canvas = document.querySelector('#game-canvas');
    if (!canvas) {
        throw new Error('Не найден элемент #game-canvas в DOM.');
    }

    // Renderer setup
    const renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: true
    });
    renderer.setPixelRatio(choosePixelRatio());
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Arena geometry and lights are static: reuse the map between frames.
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Scene setup
    const scene = new THREE.Scene();
    const lightingEnvironment = createLightingEnvironment(renderer);
    scene.environment = lightingEnvironment.texture;
    scene.environmentIntensity = .78;
    scene.background = new THREE.Color(0x9fc7dc);
    scene.fog = new THREE.FogExp2(0xd9e3e5, 0.0035);

    // Camera setup (PerspectiveCamera 75 near 0.1 far 200)
    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 200);
    scene.add(camera);

    // Initialize modules
    const arena = createArena(scene);
    const player = createPlayer(camera, canvas, arena.colliders, arena.spawn, {surfaces: arena.surfaces, ramps: arena.ramps});
    const screen = createScreen(canvas);
    const audio = createAudio(camera);
    const supplies = createSupplies({scene,player,
        onChange: state => screen.setSupplyState(state),
        onPickup() { updateHUD(); screen.showHealing(); audio.pickup(); }
    });
    let waves;
    let simulationActive = false;
    let firstStart = true;
    let finished = false;
    let controlFailure = false;
    let previousTime = performance.now();
    let bestScore = 0;
    try {
        const saved = Number(localStorage.getItem('poligon07.bestScore'));
        if (Number.isFinite(saved) && saved >= 0) bestScore = Math.floor(saved);
    } catch { /* The game remains playable when browser storage is unavailable. */ }

    function updateHUD(state = waves?.getState()) {
        screen.setStats({...state, health: player.getState().health});
    }
    function finishGame() {
        if (finished) return;
        finished = true;
        simulationActive = false;
        waves.stop();
        const state = waves.getState();
        bestScore = Math.max(bestScore, state.score);
        try { localStorage.setItem('poligon07.bestScore', String(bestScore)); } catch { /* Keep the in-memory record. */ }
        screen.showGameOver({score: state.score, best: bestScore, wave: state.wave});
    }
    const robots = createRobots({scene, arena, player,
        onRobotShot: position => audio.robotShot(position),
        onRobotStep: position => audio.robotStep(position),
        onPlayerHit(amount) {
            if (!simulationActive || finished) return;
            const health = player.takeDamage(amount);
            screen.showDamage();
            updateHUD();
            if (health <= 0) finishGame();
        },
        onRobotKilled(position) {
            audio.robotDown(position);
            if (!finished) waves?.onRobotKilled();
        }
    });
    waves = createWaves({robots, player, onChange: updateHUD, onWaveCompleted: wave => supplies.spawn(wave)});
    const weapon = createWeapon({scene, camera, canvas, shootables: arena.shootables, targets: robots, onShot: () => audio.shot(), onReload: () => audio.reload()});

    const avatar = createAvatar({scene,camera,weaponGroup:weapon.group,arena});
    const view = createViewCamera({camera,arena});
    const visuals = createVisuals({renderer,scene,camera});
    const viewAngles = new THREE.Euler(0,0,0,'YXZ');
    function applyPerspective() {
        weapon.setFirstPersonVisible(!view.thirdPerson);
        weapon.setViewCamera(view.camera,view.thirdPerson?out=>avatar.getMuzzleWorldPosition(out):null);
        avatar.setThirdPerson(view.thirdPerson);
        viewAngles.setFromQuaternion(view.camera.quaternion);
        avatar.update(0,{...player.getState(),...weapon.getPose(),aimPitch:viewAngles.x});
        avatar.setCameraDistance(view.thirdPerson?view.getState().distance:4);
        screen.setViewMode(view.thirdPerson);
    }
    window.addEventListener('keydown',event=>{
        if(event.code!=='KeyV'||event.repeat||!simulationActive)return;
        event.preventDefault();view.toggle();applyPerspective();
    });

    // A fixed overview before the first entry.
    camera.position.set(43, 25, 39);
    camera.lookAt(0, 0, -5);

    function resetGame() {
        simulationActive = false;
        finished = false;
        waves.reset();
        supplies.reset();
        robots.setEnabled(false);
        player.setEnabled(false);
        player.reset();
        weapon.reset();
        avatar.setEnabled(false);
        avatar.reset();
        view.reset();
        applyPerspective();
        screen.resetRun();
        waves.start();
        robots.prepareRender(renderer, camera);
        supplies.prepareRender(renderer, camera);
        avatar.prepareRender(renderer,camera);
        visuals.prepare(()=>{
            robots.prepareRender(renderer,camera);
            supplies.prepareRender(renderer,camera);
            avatar.prepareRender(renderer,camera);
        });
        const layerMask=camera.layers.mask;
        camera.layers.enable(1);
        renderer.compile(scene,camera);
        camera.layers.mask=layerMask;
        updateHUD();
        firstStart = false;
        previousTime = performance.now();
        renderer.shadowMap.needsUpdate = true;
    }
    window.addEventListener('game-restart-request', resetGame);
    window.addEventListener('look-settings-change', ({detail}) => player.setLookOptions(detail));
    window.addEventListener('game-control-change', ({detail}) => {
        if (controlFailure) return;
        try {
            if (detail.active && firstStart) resetGame();
            simulationActive = detail.active && !finished;
            previousTime = performance.now();
            audio.setActive(simulationActive);
            player.setEnabled(simulationActive);
            weapon.setEnabled(simulationActive);
            robots.setEnabled(simulationActive);
            avatar.setEnabled(simulationActive);
            applyPerspective();
        } catch (error) {
            // Never leave a visible HUD with a half-started, disabled simulation.
            controlFailure = true;
            simulationActive = false;
            console.error('Не удалось запустить игру:', error);
            waves.stop();audio.setActive(false);
            player.setEnabled(false);weapon.setEnabled(false);robots.setEnabled(false);avatar.setEnabled(false);
            screen.showError('Не удалось запустить обновлённую игру. Нажмите «Повторить запуск».');
            const retry=document.querySelector('#start-button');
            retry.disabled=false;
            document.querySelector('#start-label').textContent='ПОВТОРИТЬ ЗАПУСК';
            retry.onclick=()=>location.reload();
        }
    });

    // WebGL context loss handling
    canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        screen.showError('Потерян контекст WebGL. Пожалуйста, перезагрузите страницу (F5).');
    }, false);

    // Resize handling
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        view.resize(camera.aspect);
        renderer.setPixelRatio(choosePixelRatio());
        renderer.setSize(window.innerWidth, window.innerHeight);
        visuals.resize(window.innerWidth,window.innerHeight);
    });

    // Main animation loop
    function animate(now) {
        requestAnimationFrame(animate);

        const dt = Math.min(Math.max((now - previousTime) / 1000, 0), 0.1);
        previousTime = now;

        if (simulationActive) {
            arena.update(dt);
            player.update(dt);
            waves.update(dt);
            robots.update(dt);
            if (simulationActive) {
                supplies.update(dt);
                const state=player.getState();
                weapon.setGrounded(state.grounded);
                view.update(dt);
                viewAngles.setFromQuaternion(view.camera.quaternion);
                avatar.advance(dt,{...state,...weapon.getPose(),aimPitch:viewAngles.x});
                avatar.setCameraDistance(view.thirdPerson?view.getState().distance:4);
                weapon.setGaitPhase(avatar.getGaitPhase());
                weapon.update(dt);
                avatar.update(0,{...state,...weapon.getPose(),aimPitch:viewAngles.x});
                screen.update(dt);
                audio.update(dt, {...state,stepCount:avatar.getStepCount()});
            }
        }

        visuals.render(view.camera,dt);
        weapon.render(renderer);
    }

    renderer.shadowMap.needsUpdate = true;
    requestAnimationFrame(animate);
    screen.setReady();

} catch (err) {
    console.error(err);
    // Visible Russian error message fallback
    const errDiv = document.createElement('div');
    errDiv.style.position = 'fixed';
    errDiv.style.top = '0';
    errDiv.style.left = '0';
    errDiv.style.width = '100vw';
    errDiv.style.height = '100vh';
    errDiv.style.background = '#1a0000';
    errDiv.style.color = '#ff6b6b';
    errDiv.style.fontFamily = 'monospace';
    errDiv.style.display = 'flex';
    errDiv.style.flexDirection = 'column';
    errDiv.style.justifyContent = 'center';
    errDiv.style.alignItems = 'center';
    errDiv.style.padding = '40px';
    errDiv.style.zIndex = '99999';
    errDiv.innerHTML = `<h2 style="margin:0 0 15px 0; font-size:22px;">ОШИБКА ИНИЦИАЛИЗАЦИИ FPS ПРОТОТИПА</h2><p style="margin:0; font-size:14px; color:#ddd; text-align:center; max-width:600px;">${err.message}</p><p style="margin:20px 0 0 0; font-size:12px; color:#888;">Проверьте подключение к интернету (Three.js CDN) или обновите страницу.</p>`;
    document.body.appendChild(errDiv);
}
