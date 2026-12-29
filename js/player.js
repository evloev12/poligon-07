import * as THREE from 'three';
import { createTraversal } from './traversal.js';

export function createPlayer(camera, canvas, colliders, spawn, terrain = {}) {
    const eyeHeight = 1.75;
    const normalSpeed = 5;
    const sprintSpeed = 9;

    let enabled = false;
    let health = 100;
    let jumpQueued = false;
    let lastMouseX = null;
    let lastMouseY = null;

    // Look options & state
    let sensitivity = 0.0026; // radians/pixel default
    let smoothing = 40.0;     // response/sec default

    const position = new THREE.Vector3().copy(spawn);
    camera.position.copy(position);
    const body = createTraversal(position, colliders, terrain, eyeHeight);

    const euler = new THREE.Euler(0, 0, 0, 'YXZ');
    const targetEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    const PI_2 = Math.PI / 2;
    const maxPitch = PI_2 - 0.01;

    // Input state
    const input = {
        forward: false,
        backward: false,
        left: false,
        right: false,
        sprint: false
    };

    // Movement vectors (allocated once to avoid GC per frame)
    const moveDir = new THREE.Vector3();
    const targetVelocity = new THREE.Vector3();
    const currentVelocity = new THREE.Vector3();

    function onKeyDown(e) {
        if (!enabled || e.repeat) return;
        let handled = false;
        switch (e.code) {
            case 'KeyW':
            case 'ArrowUp':
                input.forward = true;
                handled = true;
                break;
            case 'KeyS':
            case 'ArrowDown':
                input.backward = true;
                handled = true;
                break;
            case 'KeyA':
            case 'ArrowLeft':
                input.left = true;
                handled = true;
                break;
            case 'KeyD':
            case 'ArrowRight':
                input.right = true;
                handled = true;
                break;
            case 'Space':
                if (!e.repeat) jumpQueued = true;
                handled = true;
                break;
            case 'ShiftLeft':
            case 'ShiftRight':
                input.sprint = true;
                handled = true;
                break;
        }
        if (handled) {
            e.preventDefault();
        }
    }

    function onKeyUp(e) {
        let handled = false;
        switch (e.code) {
            case 'KeyW':
            case 'ArrowUp':
                input.forward = false;
                handled = true;
                break;
            case 'KeyS':
            case 'ArrowDown':
                input.backward = false;
                handled = true;
                break;
            case 'KeyA':
            case 'ArrowLeft':
                input.left = false;
                handled = true;
                break;
            case 'KeyD':
            case 'ArrowRight':
                input.right = false;
                handled = true;
                break;
            case 'ShiftLeft':
            case 'ShiftRight':
                input.sprint = false;
                handled = true;
                break;
        }
        if (handled && enabled) {
            e.preventDefault();
        }
    }

    function onMouseMove(e) {
        if (!enabled) return;
        const locked = document.pointerLockElement === canvas;
        if (!locked && lastMouseX === null) {
            lastMouseX = e.clientX;
            lastMouseY = e.clientY;
            return;
        }
        const movementX = locked ? (e.movementX || 0) : e.clientX - lastMouseX;
        const movementY = locked ? (e.movementY || 0) : e.clientY - lastMouseY;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;

        // Accumulate TARGET yaw/pitch
        targetEuler.y -= movementX * sensitivity;
        targetEuler.x -= movementY * sensitivity;

        // Clamp target pitch to +/- (PI/2 - 0.01)
        targetEuler.x = Math.max(-maxPitch, Math.min(maxPitch, targetEuler.x));
    }

    function resetMousePosition() {
        lastMouseX = null;
        lastMouseY = null;
    }

    function onPointerLockChange() {
        if (document.pointerLockElement === canvas) {
            // locked
        } else {
            resetInput();
        }
    }

    function onBlur() {
        resetInput();
    }

    function resetInput() {
        resetMousePosition();
        jumpQueued = false;
        input.forward = false;
        input.backward = false;
        input.left = false;
        input.right = false;
        input.sprint = false;
        currentVelocity.set(0, 0, 0);
        targetVelocity.set(0, 0, 0);
        targetEuler.copy(euler);
    }

    // Attach listeners
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mouseleave', resetMousePosition);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    window.addEventListener('blur', onBlur);

    let previousEnabled = false;

    return {
        update(dt) {
            if (!enabled) return;

            const clampedDt = Math.max(0, Math.min(dt, 0.1));

            // Frame-independent exponential mouse smoothing interpolation toward target
            const lookAlpha = 1.0 - Math.exp(-smoothing * clampedDt);
            euler.y += (targetEuler.y - euler.y) * lookAlpha;
            euler.x += (targetEuler.x - euler.x) * lookAlpha;
            camera.quaternion.setFromEuler(euler);

            // Determine target speed
            const speed = input.sprint ? sprintSpeed : normalSpeed;

            moveDir.set(0, 0, 0);
            if (input.forward) moveDir.z -= 1;
            if (input.backward) moveDir.z += 1;
            if (input.left) moveDir.x -= 1;
            if (input.right) moveDir.x += 1;
            if (moveDir.lengthSq() > 0) {
                moveDir.normalize();
            }

            // Correct yaw rotation and diagonal normalization
            const yaw = euler.y;
            const cos = Math.cos(yaw);
            const sin = Math.sin(yaw);

            const rx = moveDir.x * cos + moveDir.z * sin;
            const rz = -moveDir.x * sin + moveDir.z * cos;

            targetVelocity.set(rx * speed, 0, rz * speed);

            // Movement smooth velocity response accel 20/sec, decel 28/sec
            const isAccelerating = moveDir.lengthSq() > 0;
            const accelRate = isAccelerating ? 20.0 : 28.0;

            // Integrate exponential velocity analytically per collision substep
            const substeps = Math.max(1, Math.ceil(clampedDt / (1 / 120)));
            const subDt = clampedDt / substeps;

            for (let s = 0; s < substeps; s++) {
                const decay = Math.exp(-accelRate * subDt);
                const integral = (1 - decay) / accelRate;

                const dx = targetVelocity.x * subDt + (currentVelocity.x - targetVelocity.x) * integral;
                const dz = targetVelocity.z * subDt + (currentVelocity.z - targetVelocity.z) * integral;

                currentVelocity.x = targetVelocity.x + (currentVelocity.x - targetVelocity.x) * decay;
                currentVelocity.z = targetVelocity.z + (currentVelocity.z - targetVelocity.z) * decay;

                body.step(dx, dz, subDt, currentVelocity, jumpQueued);
                jumpQueued = false;
            }

            camera.position.copy(position);
        },

        getPosition(out) { return out.copy(position); },
        getState() { return {...body.getState(), health}; },
        heal(amount = 100) {
            if (enabled && health > 0 && Number.isFinite(amount) && amount > 0) health = Math.min(100, health + amount);
            return health;
        },
        takeDamage(amount) {
            if (enabled && Number.isFinite(amount) && amount > 0) health = Math.max(0, health - amount);
            return health;
        },

        setLookOptions(options) {
            if (options) {
                if (typeof options.sensitivity === 'number' && Number.isFinite(options.sensitivity)) {
                    sensitivity = Math.max(0.0008, Math.min(0.006, options.sensitivity));
                }
                if (typeof options.smoothing === 'number' && Number.isFinite(options.smoothing)) {
                    smoothing = Math.max(15.0, Math.min(80.0, options.smoothing));
                }
            }
        },

        setEnabled(booleanVal) {
            const transition = !previousEnabled && booleanVal;
            previousEnabled = booleanVal;
            enabled = booleanVal;
            if (!enabled) {
                resetInput();
            } else if (transition) {
                resetMousePosition();
                targetEuler.copy(euler);
            }
        },

        reset() {
            health = 100;
            position.copy(spawn);
            body.reset();
            euler.set(0, 0, 0);
            targetEuler.set(0, 0, 0);
            camera.quaternion.setFromEuler(euler);
            camera.position.copy(position);
            resetInput();
        },

        dispose() {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
            document.removeEventListener('mousemove', onMouseMove);
            canvas.removeEventListener('mouseleave', resetMousePosition);
            document.removeEventListener('pointerlockchange', onPointerLockChange);
            window.removeEventListener('blur', onBlur);
        }
    };
}
