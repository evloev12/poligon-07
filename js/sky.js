import * as THREE from 'three';

// A procedural clear sky; no downloaded images or per-frame work.
export function createSky(group) {
    const material = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
            zenith: {value: new THREE.Color(0x6b9ebd)},
            horizon: {value: new THREE.Color(0xdbe2e1)},
            sunDirection: {value: new THREE.Vector3(35, 45, 25).normalize()}
        },
        vertexShader: `varying vec3 direction;
            void main() {
                direction = position;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }`,
        fragmentShader: `uniform vec3 zenith;
            uniform vec3 horizon;
            uniform vec3 sunDirection;
            varying vec3 direction;
            void main() {
                vec3 ray = normalize(direction);
                float altitude = clamp(ray.y, 0.0, 1.0);
                vec3 color = mix(horizon, zenith, pow(altitude, 0.55));
                float sun = max(dot(ray, sunDirection), 0.0);
                color += vec3(1.0, 0.85, 0.63) * pow(sun, 80.0) * 0.12;
                color = mix(color, vec3(1.0, 0.96, 0.82), smoothstep(0.9997, 0.9999, sun));
                gl_FragColor = vec4(color, 1.0);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), material);
    sky.renderOrder = -100;
    group.add(sky);
    return material;
}
