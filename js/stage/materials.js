// Материали и отражения: порцелан, син емайл, злато, лак.
import * as THREE from '../../vendor/three/three.module.min.js';

export const COLORS = {
  navy: '#010717',
  gold: '#C2A569',
  goldLight: '#EBD7A4',
  royal: '#042CAF',
  white: '#F4F4F2',
};

// Малка тъмна „стая“ със светлинни панели. От нея идват отблясъците по златото и емайла.
// Единият панел е прозорец с четири стъкла, за да се вижда формата от логото и в отраженията.
function reflectionRoom() {
  const room = new THREE.Scene();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const panel = (color, power, sx, sy, sz, x, y, z) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });
    const mesh = new THREE.Mesh(box, m);
    mesh.scale.set(sx, sy, sz);
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  const walls = new THREE.Mesh(
    new THREE.SphereGeometry(30, 24, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#0A1744').multiplyScalar(0.55), side: THREE.BackSide }),
  );
  room.add(walls);
  // прозорец с четири стъкла, горе вляво
  for (const dx of [-1, 1]) for (const dy of [-1, 1]) panel('#FFFFFF', 13, 3.3, 3.3, 0.1, -9 + dx * 1.95, 10 + dy * 1.95, 10);
  panel('#FFFFFF', 5, 15, 1.6, 0.1, 6, 15, 3);
  panel('#FFE3AE', 5.5, 2.2, 13, 0.1, 16, 1, 5);
  panel('#2F63FF', 5, 2.4, 15, 0.1, -17, -2, 0);
  panel('#FFDCA0', 2.4, 20, 1.4, 0.1, 0, -14, 6);
  panel('#4A6FE6', 1.3, 14, 6, 0.1, 0, 3, -18);
  // мек панел зад камерата, за да светят и плоските златни линии
  panel('#FFF1D2', 1.5, 13, 5, 0.1, 3, 5, 19);
  return room;
}

export function createReflections(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = reflectionRoom();
  const target = pmrem.fromScene(room, 0.025);
  room.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
  pmrem.dispose();
  return target.texture;
}

export function createMaterials(rich) {
  const Coated = rich ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const coat = (o) => (rich ? o : {});
  return {
    porcelain: new Coated({
      color: COLORS.white,
      roughness: 0.38,
      metalness: 0,
      envMapIntensity: 0.62,
      ...coat({ clearcoat: 0.8, clearcoatRoughness: 0.18 }),
    }),
    enamel: new Coated({
      color: '#0633C8',
      roughness: 0.3,
      metalness: 0.38,
      envMapIntensity: 1.25,
      emissive: '#02145C',
      emissiveIntensity: 0.55,
      ...coat({ clearcoat: 1, clearcoatRoughness: 0.06 }),
    }),
    gold: new THREE.MeshStandardMaterial({ color: '#D2B273', roughness: 0.24, metalness: 1, envMapIntensity: 1.35 }),
    // тоновете са в самата геометрия, за да не потъмнява ромбът под никакъв ъгъл
    goldFacet: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    enamelFacet: new THREE.MeshStandardMaterial({
      color: '#0B3FE0',
      roughness: 0.22,
      metalness: 0.45,
      envMapIntensity: 1.6,
      emissive: '#02188A',
      emissiveIntensity: 0.6,
      flatShading: true,
    }),
    lacquer: new Coated({
      color: '#071233',
      roughness: 0.4,
      metalness: 0.1,
      envMapIntensity: 0.75,
      ...coat({ clearcoat: 0.8, clearcoatRoughness: 0.2 }),
    }),
    goldLine: new THREE.MeshStandardMaterial({
      color: '#D2B273',
      roughness: 0.34,
      metalness: 1,
      envMapIntensity: 1.5,
      emissive: '#C2A569',
      emissiveIntensity: 0.34,
    }),
    // почти цветът на фона: стената се усеща само по златния кант и светлината от прозореца
    wall: new THREE.MeshBasicMaterial({ color: '#020A20', toneMapped: false }),
    rubber: new THREE.MeshStandardMaterial({ color: '#05070D', roughness: 0.6, metalness: 0, envMapIntensity: 0.4 }),
  };
}
