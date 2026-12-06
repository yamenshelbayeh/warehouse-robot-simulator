import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Group, InstancedMesh, MathUtils, Matrix4, OrthographicCamera, Shape, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Position } from '../../api';
import { getRobotColor } from '../../palette';

export type WarehouseRobot3D = {
  id: string;
  position: Position;
  status?: string;
};

export type Warehouse3DProps = {
  rows: number;
  columns: number;
  robotPosition: Position;
  goal: Position;
  shelves: Position[];
  routePositions?: Position[];
  pickups?: Position[];
  dropoffs?: Position[];
  robots?: WarehouseRobot3D[];
  preview?: boolean;
  resetPose?: boolean;
};

type Point = [number, number, number];
type Box = { position: Point; size: Point };
const floorColor = '#e9e3da';
const emptyPositions: Position[] = [];
const rackHeight = 1.26;
const stationColors = { pickup: '#157462', dropoff: '#8b1538' };
const shell = new RoundedBoxGeometry(.76, .19, .67, 2, .065);
const bumper = new RoundedBoxGeometry(.78, .106, .70, 2, .041);
const deck = new RoundedBoxGeometry(.55, .022, .48, 2, .010);
const robotMoveDuration = 200;
const motionPreference = '(prefers-reduced-motion: reduce)';

function subscribeToMotionPreference(onChange: () => void) {
  const media = window.matchMedia(motionPreference);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

function prefersReducedMotion() {
  return window.matchMedia(motionPreference).matches;
}

function toWorld(position: Position, rows: number, columns: number): Point {
  return [position.column - (columns - 1) / 2, 0, position.row - (rows - 1) / 2];
}

function BoxBatch({ boxes, color, metalness = 0, shadow = true }: {
  boxes: Box[];
  color: string;
  metalness?: number;
  shadow?: boolean;
}) {
  const mesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const instances = mesh.current;
    if (!instances) return;
    const transform = new Matrix4();
    boxes.forEach(({ position, size }, index) => {
      transform.makeScale(...size).setPosition(...position);
      instances.setMatrixAt(index, transform);
    });
    instances.instanceMatrix.needsUpdate = true;
    instances.computeBoundingSphere();
  }, [boxes]);

  return boxes.length > 0 && (
    <instancedMesh ref={mesh} args={[undefined, undefined, boxes.length]} castShadow={shadow} receiveShadow>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color={color} metalness={metalness} roughness={.76} />
    </instancedMesh>
  );
}

function Racks({ positions }: { positions: Point[] }) {
  const pieces = useMemo(() => {
    const frames: Box[] = [];
    const levels: Box[] = [];
    const cartons: Box[] = [];
    const tape: Box[] = [];
    const edges: Box[] = [];
    positions.forEach(([x, , z], index) => {
      for (const dx of [-.395, .395]) {
        for (const dz of [-.335, .335]) {
          frames.push({ position: [x + dx, rackHeight / 2, z + dz], size: [.045, rackHeight, .045] });
        }
      }
      for (const height of [.21, .59, .97]) {
        levels.push({ position: [x, height, z], size: [.82, .045, .72] });
        edges.push({ position: [x, height - .004, z + .355], size: [.82, .025, .017] });
        for (const dx of [-.19, .18]) {
          const cartonHeight = dx < 0 && index % 3 === 0 ? .19 : .25;
          const base = height + .0225;
          cartons.push({ position: [x + dx, base + cartonHeight / 2, z], size: [.316, cartonHeight, .46] });
          tape.push({ position: [x + dx, base + cartonHeight + .0015, z], size: [.044, .003, .46] });
        }
      }
    });
    return { frames, levels, cartons, tape, edges };
  }, [positions]);

  return <>
    <BoxBatch boxes={pieces.frames} color="#41434a" metalness={.23} />
    <BoxBatch boxes={pieces.levels} color="#6e6968" metalness={.18} />
    <BoxBatch boxes={pieces.cartons} color="#bc9368" />
    <BoxBatch boxes={pieces.tape} color="#e2c6a1" shadow={false} />
    <BoxBatch boxes={pieces.edges} color="#9d5064" shadow={false} />
  </>;
}

function Floor({ rows, columns, route }: { rows: number; columns: number; route: Position[] }) {
  const grid = useMemo(() => {
    const lines: number[] = [];
    for (let column = 0; column <= columns; column++) {
      const x = column - columns / 2;
      lines.push(x, .006, -rows / 2, x, .006, rows / 2);
    }
    for (let row = 0; row <= rows; row++) {
      const z = row - rows / 2;
      lines.push(-columns / 2, .006, z, columns / 2, .006, z);
    }
    return Float32Array.from(lines);
  }, [rows, columns]);

  return <>
    <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -.205, 0]}>
      <planeGeometry args={[200, 200]} />
      <meshStandardMaterial color="#eee8df" roughness={1} />
    </mesh>
    <mesh position={[0, -.10, 0]} castShadow receiveShadow>
      <boxGeometry args={[columns + .45, .2, rows + .45]} />
      <meshStandardMaterial color={floorColor} roughness={.92} />
    </mesh>
    <lineSegments>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[grid, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color="#a8a095" transparent opacity={.5} />
    </lineSegments>
    {route.map(position => {
      const [x, , z] = toWorld(position, rows, columns);
      return <mesh key={`${position.row},${position.column}`} position={[x, .003, z]}
        rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[.9, .9]} />
        <meshStandardMaterial color="#dcbcca" roughness={.9} />
      </mesh>;
    })}
  </>;
}

const stationArrow = new Shape()
  .moveTo(-.06, -.19).lineTo(.06, -.19).lineTo(.06, .04)
  .lineTo(.15, .04).lineTo(0, .20).lineTo(-.15, .04).lineTo(-.06, .04).closePath();

function Station({ position, type }: { position: Point; type: keyof typeof stationColors }) {
  const pickup = type === 'pickup';
  const color = stationColors[type];
  return <group position={position}>
    <mesh rotation={[-Math.PI / 2, 0, pickup ? 0 : Math.PI / 4]} position={[0, .009, 0]} receiveShadow>
      <planeGeometry args={pickup ? [.77, .77] : [.59, .59]} />
      <meshStandardMaterial color={color} roughness={.92} />
    </mesh>
    <mesh rotation={[-Math.PI / 2, 0, pickup ? 0 : Math.PI]} position={[0, .012, 0]}>
      <shapeGeometry args={[stationArrow]} />
      <meshBasicMaterial color="#fef8f0" />
    </mesh>
  </group>;
}

type RobotMotion = { startedAt: number; x: number; z: number; heading: number; turn: number };

function MovingRobot({ target: [x, , z], robot, groups, reduceMotion, resetPose }: {
  target: Point;
  robot: WarehouseRobot3D;
  groups: Map<string, Group>;
  reduceMotion: boolean;
  resetPose: boolean;
}) {
  const ref = useRef<Group>(null);
  const initial = useRef<Point>([x, 0, z]);
  const destination = useRef({ x, z, heading: 0 });
  const motion = useRef<RobotMotion | null>(null);
  const { id } = robot;
  const invalidate = useThree(state => state.invalidate);
  const register = useCallback((group: Group | null) => {
    ref.current = group;
    if (group) groups.set(id, group);
    else groups.delete(id);
  }, [groups, id]);

  useLayoutEffect(() => {
    const body = ref.current;
    if (!body) return;
    const previous = destination.current;
    const dx = x - previous.x;
    const dz = z - previous.z;
    let heading = previous.heading;
    if (resetPose) heading = 0;
    else if (dx || dz) heading = Math.atan2(dx, dz);
    destination.current = { x, z, heading };

    // Reset and discontinuous snapshots should not sweep through intervening cells.
    if (resetPose || reduceMotion || Math.abs(dx) + Math.abs(dz) > 1) {
      motion.current = null;
      body.position.set(x, 0, z);
      body.rotation.y = heading;
      invalidate();
      return;
    }
    if (!dx && !dz) return;

    const angle = heading - body.rotation.y;
    motion.current = {
      startedAt: performance.now(), x: body.position.x, z: body.position.z, heading: body.rotation.y,
      turn: Math.atan2(Math.sin(angle), Math.cos(angle)),
    };
    invalidate();
  }, [x, z, invalidate, reduceMotion, resetPose]);

  useFrame(() => {
    const body = ref.current;
    const start = motion.current;
    if (!body || !start) return;
    const target = destination.current;
    // Use elapsed time so a delayed frame still reaches the authoritative cell.
    const elapsed = performance.now() - start.startedAt;
    if (elapsed >= robotMoveDuration) {
      body.position.set(target.x, 0, target.z);
      body.rotation.y = target.heading;
      motion.current = null;
      return;
    }

    const progress = MathUtils.smoothstep(elapsed, 0, robotMoveDuration);
    body.position.x = MathUtils.lerp(start.x, target.x, progress);
    body.position.z = MathUtils.lerp(start.z, target.z, progress);
    body.rotation.y = start.heading + start.turn * progress;
    invalidate();
  }, -1);

  const active = /Moving|Picking|Dropping|ToPickup|ToDropoff/.test(robot.status ?? '');
  return <group position={initial.current} ref={register}>
    <RobotBody id={id} active={active} />
  </group>;
}

const RobotBody = memo(function RobotBody({ id, active }: { id: string; active: boolean }) {
  const color = getRobotColor(id);
  const led = active ? '#7ae0c8' : '#b4cde1';
  return <>
    {[-.32, .32].flatMap(x => [-.19, .19].map(z => (
      <mesh key={`${x}/${z}`} position={[x, .11, z]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[.109, .109, .095, 14]} />
        <meshStandardMaterial color="#232329" roughness={.93} />
      </mesh>
    )))}
    <mesh geometry={bumper} position={[0, .152, 0]} castShadow dispose={null}>
      <meshStandardMaterial color="#2a2930" roughness={.71} />
    </mesh>
    <mesh geometry={shell} position={[0, .238, 0]} castShadow dispose={null}>
      <meshStandardMaterial color="#d6d3cf" metalness={.56} roughness={.36} />
    </mesh>
    <mesh geometry={deck} position={[0, .337, -.015]} dispose={null}>
      <meshStandardMaterial color={color} metalness={.21} roughness={.52} />
    </mesh>
    <mesh position={[0, .21, .338]} castShadow>
      <boxGeometry args={[.38, .062, .021]} />
      <meshStandardMaterial color="#25252b" metalness={.28} roughness={.42} />
    </mesh>
    <mesh position={[0, .221, .35]}>
      <boxGeometry args={[.27, .017, .006]} />
      <meshStandardMaterial color="#4d6370" metalness={.46} roughness={.28} />
    </mesh>
    <mesh position={[0, .284, .323]}>
      <boxGeometry args={[.23, .017, .018]} />
      <meshStandardMaterial color={led} emissive={led} emissiveIntensity={.42} />
    </mesh>
  </>;
});

type Label = { chip: HTMLSpanElement; leader: HTMLSpanElement };
type Rect = { x: number; y: number; width: number; height: number };
const intersects = (first: Rect, second: Rect) => first.x < second.x + second.width &&
  first.x + first.width > second.x && first.y < second.y + second.height && first.y + first.height > second.y;

function LabelProjection({ groups, labels, racks }: {
  groups: Map<string, Group>;
  labels: Map<string, Label>;
  racks: Point[];
}) {
  const point = useMemo(() => new Vector3(), []);
  const obstacles = useRef<Rect[]>([]);
  const lastView = useMemo(() => new Matrix4(), []);
  const view = useMemo(() => new Matrix4(), []);
  const canvas = useThree(state => state.size);
  useLayoutEffect(() => {
    lastView.elements.fill(Number.NaN);
  }, [racks, canvas.width, canvas.height, lastView]);

  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld();
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const toX = (value: number) => (value + 1) * size.width / 2;
    const toY = (value: number) => (1 - value) * size.height / 2;
    if (!view.equals(lastView)) {
      lastView.copy(view);
      // The label candidates first try clear space outside the projected rack bounds.
      obstacles.current = racks.map(([x, , z]) => {
        let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
        for (const dx of [-.42, .42]) for (const dz of [-.37, .37]) for (const dy of [0, rackHeight]) {
          point.set(x + dx, dy, z + dz).applyMatrix4(view);
          const sx = toX(point.x), sy = toY(point.y);
          left = Math.min(left, sx); right = Math.max(right, sx);
          top = Math.min(top, sy); bottom = Math.max(bottom, sy);
        }
        return { x: left, y: top, width: right - left, height: bottom - top };
      });
    }

    const placed: Rect[] = [];
    for (const [id, label] of labels) {
      const robot = groups.get(id);
      if (!robot) continue;
      point.set(robot.position.x, .34, robot.position.z).applyMatrix4(view);
      const x = toX(point.x), y = toY(point.y);
      const visible = point.z >= -1 && point.z <= 1 && x >= 0 && y >= 0 && x <= size.width && y <= size.height;
      let chosen: Rect | undefined;
      if (visible) {
        const width = Math.max(32, id.length * 6 + 12), height = 20;
        let fallback: Rect | undefined;
        for (const dy of [-34, -56, -78, 20, -100, 42]) {
          for (const dx of [0, -41, 41, -80, 80]) {
            const box = {
              x: MathUtils.clamp(x + dx - width / 2, 4, size.width - width - 4),
              y: MathUtils.clamp(y + dy, 4, size.height - height - 4),
              width, height,
            };
            if (placed.some(other => intersects(box, other))) continue;
            fallback ??= box;
            if (!obstacles.current.some(rack => intersects(box, rack))) { chosen = box; break; }
          }
          if (chosen) break;
        }
        chosen ??= fallback;
      }
      label.chip.hidden = label.leader.hidden = !chosen;
      if (!chosen) continue;
      placed.push(chosen);
      const endX = MathUtils.clamp(x, chosen.x + 3, chosen.x + chosen.width - 3);
      const endY = MathUtils.clamp(y, chosen.y + 2, chosen.y + chosen.height - 2);
      label.chip.style.transform = `translate(${chosen.x}px,${chosen.y}px)`;
      label.leader.style.width = `${Math.hypot(endX - x, endY - y)}px`;
      label.leader.style.transform = `translate(${x}px,${y}px) rotate(${Math.atan2(endY - y, endX - x)}rad)`;
    }
  });
  return null;
}

function WarehouseScene({ rows, columns, shelves, route, robots, pickups, dropoffs, groups, labels, reduceMotion, resetPose }: {
  rows: number; columns: number; shelves: Position[]; route: Position[];
  robots: WarehouseRobot3D[]; pickups: Position[]; dropoffs: Position[];
  groups: Map<string, Group>; labels: Map<string, Label>;
  reduceMotion: boolean; resetPose: boolean;
}) {
  const rackPositions = useMemo(() => shelves.map(position => toWorld(position, rows, columns)), [shelves, rows, columns]);
  const size = useThree(state => state.size);
  const camera = useThree(state => state.camera) as OrthographicCamera;
  const extent = Math.max(rows, columns, 4);
  const previousFit = useRef<number | undefined>(undefined);
  const zoom = Math.min(size.width / (columns * .83 + rows * .56 + 1.6),
    size.height / (columns * .36 + rows * .53 + 2.4)) * .9;
  const zoomLimitBase = zoom > 0 ? zoom : previousFit.current ?? 1;

  useLayoutEffect(() => {
    if (zoom <= 0 || zoom === previousFit.current) return;
    camera.zoom = previousFit.current ? camera.zoom * zoom / previousFit.current : zoom;
    previousFit.current = zoom;
    camera.updateProjectionMatrix();
  }, [camera, zoom]);

  return <>
    <color attach="background" args={['#eee8df']} />
    <hemisphereLight args={['#fffbf2', '#a5979e', 2]} />
    <directionalLight position={[extent * .45, extent * .95, extent * .42]} intensity={2.2}
      castShadow shadow-mapSize={[1024, 1024]}
      shadow-camera-left={-extent} shadow-camera-right={extent}
      shadow-camera-top={extent} shadow-camera-bottom={-extent}
      shadow-camera-far={extent * 4} shadow-normalBias={.027} />
    <Floor rows={rows} columns={columns} route={route} />
    <Racks positions={rackPositions} />
    {pickups.map(p => <Station key={`p/${p.row}/${p.column}`} position={toWorld(p, rows, columns)} type="pickup" />)}
    {dropoffs.map(p => <Station key={`d/${p.row}/${p.column}`} position={toWorld(p, rows, columns)} type="dropoff" />)}
    {robots.map(robot => <MovingRobot key={robot.id} robot={robot} target={toWorld(robot.position, rows, columns)}
      groups={groups} reduceMotion={reduceMotion} resetPose={resetPose} />)}
    {/* A demand-rendered scene can go idle with damping left over and resume it on the next tab visit. */}
    <OrbitControls makeDefault enableDamping={false} screenSpacePanning
      target={[0, .18, 0]} minZoom={zoomLimitBase * .5} maxZoom={zoomLimitBase * 4}
      minPolarAngle={.14} maxPolarAngle={1.42} />
    <LabelProjection key={`${rows}/${columns}`} groups={groups} labels={labels} racks={rackPositions} />
  </>;
}

export default function Warehouse3D(props: Warehouse3DProps) {
  const [cameraVersion, setCameraVersion] = useState(0);
  const reduceMotion = useSyncExternalStore(subscribeToMotionPreference, prefersReducedMotion);
  const groups = useMemo(() => new Map<string, Group>(), []);
  const labels = useMemo(() => new Map<string, Label>(), []);
  const extent = Math.max(props.rows, props.columns, 4);
  const robots = props.robots ?? [{ id: 'R1', position: props.robotPosition }];
  const pickups = props.pickups ?? emptyPositions;
  const dropoffs = (props.dropoffs?.length ? props.dropoffs : [props.goal]).filter(position =>
    position.row >= 0 && position.row < props.rows && position.column >= 0 && position.column < props.columns);

  return (
    <div className="warehouse-3d-wrapper">
      <div className="warehouse-3d-toolbar">
        <span className="warehouse-3d-status"><span className="warehouse-3d-dot" />
          {props.preview ? 'Fleet model' : 'Interactive 3D'}
        </span>
        <button type="button" className="warehouse-camera-reset" onClick={() => setCameraVersion(v => v + 1)}>
          Reset camera
        </button>
      </div>
      <div className="warehouse-3d-canvas" role="group" aria-label="Interactive warehouse model">
        <Canvas key={cameraVersion} orthographic frameloop="demand" shadows dpr={[1, 1.5]}
          camera={{ position: [extent * .74, extent * 1.06, extent * 1.08], near: .1, far: extent * 8 }}
          fallback={<div className="scene-fallback">3D rendering is unavailable. Use 2D View to inspect the warehouse.</div>}>
          <WarehouseScene rows={props.rows} columns={props.columns} shelves={props.shelves}
            route={props.routePositions ?? emptyPositions} pickups={pickups} dropoffs={dropoffs}
            robots={robots} groups={groups} labels={labels}
            reduceMotion={reduceMotion} resetPose={props.resetPose ?? false} />
        </Canvas>
        <div className="robot-label-layer">
          {robots.map(robot => (
            <span key={robot.id} style={{ '--robot-color': getRobotColor(robot.id) } as CSSProperties}
              ref={element => {
                if (!element) { labels.delete(robot.id); return; }
                labels.set(robot.id, {
                  chip: element.querySelector('.robot-label-chip')!,
                  leader: element.querySelector('.robot-label-leader')!,
                });
              }}>
              <span className="robot-label-leader" aria-hidden="true" hidden />
              <span className="robot-label-chip" data-robot-label={robot.id} hidden>{robot.id}</span>
            </span>
          ))}
        </div>
      </div>
      <div className="warehouse-3d-help">
        <div className="scene-legend">
          {pickups.length > 0 && <span><i className="scene-pickup" />Pickup</span>}
          {dropoffs.length > 0 && <span><i className="scene-dropoff" />Dropoff</span>}
        </div>
        <span>Drag to rotate · Right drag to pan · Scroll to zoom</span>
      </div>
    </div>
  );
}
