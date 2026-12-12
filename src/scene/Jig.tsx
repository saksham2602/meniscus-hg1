import { RoundedBox } from '@react-three/drei';
import { forwardRef, useMemo } from 'react';
import * as THREE from 'three';

/** Station 04's fixture: a machined plate with a dark recess, four bolts, brass clamps and a row of pogo pins. */
export const Jig = forwardRef<THREE.Group>(function Jig(_, ref) {
  const mats = useMemo(
    () => ({
      plate: new THREE.MeshPhysicalMaterial({ color: '#8d949a', metalness: 0.95, roughness: 0.34, clearcoat: 0.3 }),
      recess: new THREE.MeshStandardMaterial({ color: '#0e1113', metalness: 0.2, roughness: 0.8 }),
      bolt: new THREE.MeshStandardMaterial({ color: '#d8dde0', metalness: 1, roughness: 0.22 }),
      clamp: new THREE.MeshPhysicalMaterial({ color: '#d9ba7c', metalness: 1, roughness: 0.28, clearcoat: 0.4 }),
      pin: new THREE.MeshStandardMaterial({ color: '#e1b65a', metalness: 1, roughness: 0.25 }),
    }),
    [],
  );
  const W = 7.0;
  const H = 4.9;
  return (
    <group ref={ref} position={[0, -0.05, -1.25]}>
      <RoundedBox args={[W, H, 0.34]} radius={0.16} smoothness={4} material={mats.plate} receiveShadow />
      <RoundedBox args={[W - 0.55, H - 0.55, 0.06]} radius={0.12} smoothness={4} material={mats.recess} position={[0, 0, 0.17]} receiveShadow />
      {[
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([sx, sy]) => (
        <group key={`${sx}${sy}`} position={[sx * (W / 2 - 0.24), sy * (H / 2 - 0.24), 0.19]}>
          <mesh material={mats.bolt} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.13, 0.13, 0.06, 32]} />
          </mesh>
          <mesh material={mats.recess} position={[0, 0, 0.035]} rotation={[0, 0, sx * sy * 0.6]}>
            <boxGeometry args={[0.16, 0.035, 0.01]} />
          </mesh>
        </group>
      ))}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 2.98, -0.25, 0.55]}>
          <RoundedBox args={[0.5, 0.95, 0.5]} radius={0.08} smoothness={3} material={mats.clamp} castShadow />
          <mesh material={mats.bolt} position={[0, 0.3, 0.26]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.08, 0.08, 0.04, 24]} />
          </mesh>
        </group>
      ))}
      {[-0.5, -0.3, -0.1, 0.1, 0.3, 0.5].map((x) => (
        <mesh key={x} material={mats.pin} position={[x, 2.0, 0.65]}>
          <cylinderGeometry args={[0.035, 0.045, 0.32, 16]} />
        </mesh>
      ))}
    </group>
  );
});
