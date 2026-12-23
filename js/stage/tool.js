// Стъклочистачка: гумено перо, златен държач и лакирана дръжка.
import * as THREE from '../../vendor/three/three.module.min.js';

export const BLADE = 0.33; // ширина на перото спрямо прозореца (≈ 1 единица)

export function createTool(mat) {
  const root = new THREE.Group();
  const head = new THREE.Group();
  root.add(head);

  const add = (geometry, material, parent, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  // перото опира стъклото на y = 0, дръжката е надолу и към зрителя
  add(new THREE.BoxGeometry(BLADE, 0.02, 0.012), mat.rubber, head, 0, 0.004, 0.012);
  const channel = add(new THREE.CapsuleGeometry(0.0135, BLADE - 0.012, 4, 12), mat.gold, head, 0, -0.012, 0.02);
  channel.rotation.z = Math.PI / 2;

  const handle = new THREE.Group();
  handle.position.set(0, -0.016, 0.024);
  handle.rotation.x = 0.62;
  head.add(handle);
  add(new THREE.CylinderGeometry(0.011, 0.034, 0.052, 16), mat.gold, handle, 0, -0.02);
  add(new THREE.CylinderGeometry(0.0115, 0.0115, 0.05, 14), mat.gold, handle, 0, -0.066);
  add(new THREE.CylinderGeometry(0.019, 0.0215, 0.23, 18), mat.lacquer, handle, 0, -0.2);
  add(new THREE.CylinderGeometry(0.0205, 0.0195, 0.012, 18), mat.gold, handle, 0, -0.088);
  add(new THREE.CylinderGeometry(0.0222, 0.0222, 0.012, 18), mat.gold, handle, 0, -0.305);
  const cap = add(new THREE.SphereGeometry(0.0215, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat.lacquer, handle, 0, -0.311);
  cap.rotation.x = Math.PI;

  root.visible = false;
  return { root, head };
}
