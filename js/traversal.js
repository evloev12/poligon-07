// Height-aware collision and gravity. Fall damage is deliberately disabled.
export function createTraversal(position, colliders, terrain = {}, eyeHeight = 1.75) {
    const surfaces = terrain.surfaces || [];
    const ramps = terrain.ramps || surfaces.filter(s => s.kind === 'ramp');
    const radius = 0.4;
    const stepHeight = 0.32;
    const snapDistance = 0.35;
    const gravity = 18;
    const epsilon = 0.00001;
    let feetY = Math.max(0, position.y - eyeHeight);
    let verticalVelocity = 0;
    let grounded = false;

    function inside(s, x, z, padding = 0) {
        return x >= s.minX - padding - epsilon && x <= s.maxX + padding + epsilon && z >= s.minZ - padding - epsilon && z <= s.maxZ + padding + epsilon;
    }
    function surfaceHeight(s, z) {
        if (s.kind !== 'ramp') return s.height;
        const t = Math.max(0, Math.min(1, (z - s.minZ) / (s.maxZ - s.minZ)));
        return s.heightAtMin + (s.heightAtMax - s.heightAtMin) * t;
    }
    function supportBelow(x, z, maximum) {
        let height = 0;
        for (const s of surfaces) {
            if (!inside(s, x, z)) continue;
            const h = surfaceHeight(s, z);
            if (h <= maximum + epsilon && h > height) height = h;
        }
        for (const box of colliders) {
            if (box.isBoundary) continue;
            if (x >= box.min.x && x <= box.max.x && z >= box.min.z && z <= box.max.z && box.max.y <= maximum + epsilon && box.max.y > height) height = box.max.y;
        }
        return height;
    }
    function overlaps(box, x, z) {
        return x > box.min.x - radius + epsilon && x < box.max.x + radius - epsilon && z > box.min.z - radius + epsilon && z < box.max.z + radius - epsilon;
    }
    function moveAxis(axis, distance, velocity) {
        if (Math.abs(distance) < 1e-12) return;
        const old = position[axis];
        position[axis] += distance;
        let standingHeight = feetY;
        if (grounded) {
            const support = supportBelow(position.x, position.z, feetY + stepHeight);
            if (support >= feetY - snapDistance) standingHeight = support;
        }
        for (const box of colliders) {
            if (!overlaps(box, position.x, position.z)) continue;
            if ((distance < 0 && old <= box.min[axis] + epsilon) || (distance > 0 && old >= box.max[axis] - epsilon)) continue;
            if (!box.isBoundary && (standingHeight >= box.max.y - epsilon || standingHeight + eyeHeight <= box.min.y + epsilon)) continue;
            if (!box.isBoundary && grounded && box.max.y <= feetY + stepHeight) continue;
            const boundary = distance > 0 ? box.min[axis] - radius : box.max[axis] + radius;
            // Keep a resting player on the same side of the obstacle.
            if (distance > 0 && old <= boundary + epsilon) position[axis] = Math.min(position[axis], boundary);
            else if (distance < 0 && old >= boundary - epsilon) position[axis] = Math.max(position[axis], boundary);
            else position[axis] = old;
            velocity[axis] = 0;
        }
        for (const ramp of ramps) {
            if (!inside(ramp, position.x, position.z, radius)) continue;
            const min = axis === 'x' ? ramp.minX : ramp.minZ;
            const max = axis === 'x' ? ramp.maxX : ramp.maxZ;
            if ((distance < 0 && old <= min + epsilon) || (distance > 0 && old >= max - epsilon)) continue;
            const h = surfaceHeight(ramp, position.z);
            if (standingHeight >= h - epsilon || standingHeight + eyeHeight <= h - ramp.thickness + epsilon) continue;
            if (grounded && h <= feetY + stepHeight) continue;
            position[axis] = old;
            velocity[axis] = 0;
            break;
        }
        if (grounded) {
            const support = supportBelow(position.x, position.z, feetY + stepHeight);
            if (support >= feetY - snapDistance) feetY = support;
        }
    }
    function ceilingBetween(oldHead, nextHead) {
        let ceiling = Infinity;
        for (const box of colliders) {
            if (overlaps(box, position.x, position.z) && box.min.y >= oldHead - epsilon && box.min.y <= nextHead + epsilon) ceiling = Math.min(ceiling, box.min.y);
        }
        for (const ramp of ramps) {
            if (!inside(ramp, position.x, position.z)) continue;
            const bottom = surfaceHeight(ramp, position.z) - ramp.thickness;
            if (bottom >= oldHead - epsilon && bottom <= nextHead + epsilon) ceiling = Math.min(ceiling, bottom);
        }
        return ceiling;
    }
    function reset() {
        feetY = Math.max(0, position.y - eyeHeight);
        verticalVelocity = 0;
        grounded = Math.abs(supportBelow(position.x, position.z, feetY + epsilon) - feetY) <= epsilon;
    }
    reset();

    return {
        step(dx, dz, dt, velocity, jump) {
            if (dt <= 0) return;
            if (jump && grounded) {
                verticalVelocity = 9.4;
                grounded = false;
            }
            moveAxis('x', dx, velocity);
            moveAxis('z', dz, velocity);
            if (grounded) {
                const support = supportBelow(position.x, position.z, feetY + stepHeight);
                if (support >= feetY - snapDistance) {
                    feetY = support;
                    verticalVelocity = 0;
                } else {
                    grounded = false;
                    verticalVelocity = 0;
                }
            }
            if (!grounded) {
                const oldFeet = feetY;
                let nextFeet = feetY + verticalVelocity * dt - 0.5 * gravity * dt * dt;
                verticalVelocity -= gravity * dt;
                if (nextFeet > oldFeet) {
                    const ceiling = ceilingBetween(oldFeet + eyeHeight, nextFeet + eyeHeight);
                    if (ceiling !== Infinity) {
                        nextFeet = ceiling - eyeHeight;
                        verticalVelocity = 0;
                    }
                }
                const support = supportBelow(position.x, position.z, oldFeet + epsilon);
                if (verticalVelocity <= 0 && nextFeet <= support + epsilon && oldFeet >= support - epsilon) {
                    feetY = support;
                    verticalVelocity = 0;
                    grounded = true;
                } else {
                    feetY = Math.max(0, nextFeet);
                }
            }
            position.y = feetY + eyeHeight;
        },
        reset,
        getState() { return {feetY, grounded, verticalVelocity, health: 100}; }
    };
}
