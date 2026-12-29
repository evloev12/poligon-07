export function createScreen(canvas) {
    const button = document.querySelector('#start-button');
    const label = document.querySelector('#start-label');
    const status = document.querySelector('#system-status');
    const message = document.querySelector('#screen-message');
    const title = document.querySelector('#intro-title');
    const help = document.querySelector('.hud-help');
    const sensitivity = document.querySelector('#mouse-sensitivity');
    const sensitivityValue = document.querySelector('#sensitivity-value');
    const healthValue = document.querySelector('#health-value');
    const waveValue = document.querySelector('#wave-value');
    const scoreValue = document.querySelector('#score-value');
    const waveStatus = document.querySelector('#wave-status');
    const damage = document.querySelector('#damage-vignette');
    const result = document.querySelector('#result-panel');
    const supplyStatus = document.querySelector('#supply-status');
    let supplyAvailable = false, healingTimer = 0;
    function updateSupplyStatus() {
        supplyStatus.textContent = healingTimer > 0 ? 'ЗДОРОВЬЕ ВОССТАНОВЛЕНО · 100 HP' : supplyAvailable ? 'АПТЕЧНЫЙ ЯЩИК В ЦЕНТРЕ · ПОДОЙДИТЕ ДЛЯ ЛЕЧЕНИЯ' : '';
    }
    let gameOver = false;
    let damageTimer = 0;
    let ready = false;
    let started = false;
    let active = false;
    let locked = false;
    let pending = false;
    let attempt = 0;
    let timer;

    function clearPending() {
        pending = false;
        attempt++;
        clearTimeout(timer);
    }
    function notify() {
        document.body.classList.toggle('is-playing', active);
        document.body.dataset.controlMode = locked ? 'locked' : 'free';
        window.dispatchEvent(new CustomEvent('game-control-change', {detail: {active, locked}}));
    }
    function enter(withLock) {
        clearPending();
        active = true;
        locked = withLock;
        started = true;
        help.textContent = 'ЛКМ — выстрел / R — перезарядка / V — вид / ESC — пауза';
        button.blur();
        notify();
    }
    function fallback(id) {
        if (pending && id === attempt && ready) enter(false);
    }
    function start() {
        if (!ready || active || pending) return;
        if (gameOver) window.dispatchEvent(new Event('game-restart-request'));
        pending = true;
        const id = ++attempt;
        timer = setTimeout(() => fallback(id), 800);
        if (!canvas.requestPointerLock) {
            fallback(id);
            return;
        }
        try {
            const request = canvas.requestPointerLock();
            if (request && typeof request.catch === 'function') request.catch(() => fallback(id));
        } catch {
            fallback(id);
        }
    }
    function pause() {
        clearPending();
        active = false;
        locked = false;
        notify();
        if (started && ready && !gameOver) {
            title.innerHTML = 'ПАУЗА<span>.</span>';
            label.textContent = 'ПРОДОЛЖИТЬ';
            message.textContent = 'Площадка ждёт. Нажмите «Продолжить», чтобы вернуться.';
        }
        if (document.pointerLockElement === canvas) document.exitPointerLock();
    }
    function onLockChange() {
        if (document.pointerLockElement === canvas) {
            if (ready && (pending || active)) enter(true);
            else document.exitPointerLock();
        } else if (active && locked) {
            pause();
        }
    }
    function onLockError() { fallback(attempt); }
    function onKeyDown(event) {
        if (event.code === 'Escape' && (active || pending)) {
            event.preventDefault();
            pause();
        }
    }
    function onSensitivityChange() {
        const value = Number(sensitivity.value);
        sensitivityValue.textContent = `${value.toFixed(1)}×`;
        window.dispatchEvent(new CustomEvent('look-settings-change', {detail: {sensitivity: value * 0.0026}}));
    }
    function onVisibilityChange() {
        if (document.hidden) pause();
    }
    sensitivity.addEventListener('input', onSensitivityChange);
    button.addEventListener('click', start);
    document.addEventListener('pointerlockchange', onLockChange);
    document.addEventListener('pointerlockerror', onLockError);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return {
        pause,
        setViewMode(third) { document.body.dataset.cameraView=third?'third':'first'; help.textContent = `ЛКМ — выстрел / R — перезарядка / V — ${third?'от первого лица':'от третьего лица'} / ESC — пауза`; },
        setSupplyState({available}) { supplyAvailable = available; updateSupplyStatus(); },
        showHealing() { healingTimer = 2.5; updateSupplyStatus(); },
        resetRun() {
            supplyAvailable = false; healingTimer = 0; updateSupplyStatus();
            gameOver = false;
            damageTimer = 0;
            damage.style.opacity = '0';
            result.hidden = true;
            document.body.classList.remove('game-over');
            title.innerHTML = 'ПРОЙДИ<br>ВОЛНУ<span>.</span>';
            status.textContent = 'СИСТЕМА ГОТОВА';
            label.textContent = 'ВОЙТИ НА ПОЛИГОН';
        },
        setStats({health, wave, score, remaining, alive, pending = 0, intermission = 0}) {
            if (health !== undefined) {
                healthValue.textContent = String(health);
                healthValue.classList.toggle('health-low', health <= 30);
            }
            if (wave !== undefined) waveValue.textContent = String(wave);
            if (score !== undefined) scoreValue.textContent = String(score);
            if (remaining !== undefined) waveStatus.textContent = intermission > 0
                ? `СЛЕДУЮЩАЯ ВОЛНА: ${Math.ceil(intermission)} С`
                : pending > 0 ? `НА АРЕНЕ: ${alive} · В РЕЗЕРВЕ: ${pending}` : `РОБОТОВ ОСТАЛОСЬ: ${remaining}`;
        },
        showDamage() {
            damageTimer = 0.45;
            damage.style.opacity = '1';
        },
        update(dt) {
            if (healingTimer > 0) { healingTimer = Math.max(0, healingTimer - Math.min(dt, .1)); updateSupplyStatus(); }
            if (damageTimer > 0) {
                damageTimer = Math.max(0, damageTimer - Math.min(dt, 0.1));
                damage.style.opacity = String(damageTimer / 0.45);
            }
        },
        showGameOver({score, best, wave}) {
            gameOver = true;
            pause();
            damageTimer = 0;
            damage.style.opacity = '0';
            document.body.classList.add('game-over');
            title.innerHTML = 'КОНЕЦ<br>ИГРЫ<span>.</span>';
            label.textContent = 'ЕЩЁ РАЗ';
            status.textContent = 'СЕАНС ЗАВЕРШЁН';
            message.textContent = 'Новая попытка начнётся с первой волны и полным здоровьем.';
            document.querySelector('#result-score').textContent = String(score);
            document.querySelector('#result-best').textContent = String(best);
            document.querySelector('#result-wave').textContent = String(wave);
            result.hidden = false;
        },
        setReady() {
            ready = true;
            button.disabled = false;
            label.textContent = started ? 'ПРОДОЛЖИТЬ' : 'ВОЙТИ НА ПОЛИГОН';
            status.textContent = 'СИСТЕМА ГОТОВА';
        },
        showError(text) {
            ready = false;
            pause();
            button.disabled = true;
            label.textContent = 'ОБНОВИТЕ СТРАНИЦУ';
            status.textContent = 'ОШИБКА';
            message.textContent = text;
        },
        dispose() {
            pause();
            button.removeEventListener('click', start);
            document.removeEventListener('pointerlockchange', onLockChange);
            document.removeEventListener('pointerlockerror', onLockError);
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('blur', pause);
            sensitivity.removeEventListener('input', onSensitivityChange);
            document.removeEventListener('visibilitychange', onVisibilityChange);
        }
    };
}
