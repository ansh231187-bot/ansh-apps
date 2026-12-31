import type {
  CampusBuilding,
  CampusNavEdge,
  CampusNavNode,
  CampusRoute,
  RouteStep,
} from './campusTypes';

interface AdjEdge {
  to: string;
  weight: number;
  kind: CampusNavEdge['kind'];
  accessible: boolean;
  verified: boolean;
}

const WALK_SPEED_MPS = 1.35; // Typical campus walking pace (~4.9 km/h)

function nodeDistance(a: CampusNavNode, b: CampusNavNode, kind: CampusNavEdge['kind']): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  const dy = a.y - b.y;
  const dist3d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (kind === 'stair') return dist3d + 4;
  if (kind === 'lift') return dist3d + 6;
  return dist3d;
}

export function findCampusRoute(params: {
  fromNodeId: string;
  toNodeId: string;
  nodes: Record<string, CampusNavNode>;
  edges: CampusNavEdge[];
  buildings: CampusBuilding[];
  accessibleOnly?: boolean;
}): CampusRoute | null {
  const {fromNodeId, toNodeId, nodes, edges, buildings, accessibleOnly = false} = params;
  if (!fromNodeId || !toNodeId || !nodes[fromNodeId] || !nodes[toNodeId]) return null;

  if (fromNodeId === toNodeId) {
    const n = nodes[fromNodeId];
    return {
      fromNodeId,
      toNodeId,
      fromLabel: n.label,
      toLabel: n.label,
      nodeIds: [fromNodeId],
      points: [{x: n.x, y: n.y, z: n.z, buildingId: n.buildingId, floorIndex: n.floorIndex}],
      totalDistanceMeters: 0,
      estimatedMinutes: 0,
      steps: [
        {
          instruction: `You are already at ${n.label}.`,
          distanceMeters: 0,
          kind: 'arrive',
          buildingId: n.buildingId,
          floorIndex: n.floorIndex,
        },
      ],
      usesLift: false,
      usesStairs: false,
      containsUnverifiedConnector: !n.verified,
      verificationStatus: n.verified ? 'verified_path' : 'unverified_suggested',
      verificationNote: n.verified
        ? 'Verified position on OpenStreetMap / official campus graph.'
        : 'Selected entrance connector awaits official verification.',
    };
  }

  // Build adjacency list strictly from real OSM roads, paths, and verified indoor floors
  const adj: Record<string, AdjEdge[]> = {};
  for (const e of edges) {
    if (e.locked) continue;
    if (accessibleOnly && !e.accessible) continue;
    const a = nodes[e.from];
    const b = nodes[e.to];
    if (!a || !b) continue;
    const w = nodeDistance(a, b, e.kind);
    (adj[e.from] ||= []).push({
      to: e.to,
      weight: w,
      kind: e.kind,
      accessible: e.accessible,
      verified: e.verified,
    });
    (adj[e.to] ||= []).push({
      to: e.from,
      weight: w,
      kind: e.kind,
      accessible: e.accessible,
      verified: e.verified,
    });
  }

  // Dijkstra shortest-path solver
  const dist: Record<string, number> = {[fromNodeId]: 0};
  const prev: Record<string, {nodeId: string; kind: CampusNavEdge['kind']; verified: boolean} | null> = {
    [fromNodeId]: null,
  };
  const unvisited = new Set<string>(Object.keys(nodes));

  while (unvisited.size > 0) {
    let best: string | null = null;
    let bestD = Infinity;
    for (const id of unvisited) {
      const d = dist[id] ?? Infinity;
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    }
    if (!best || bestD === Infinity) break;
    if (best === toNodeId) break;
    unvisited.delete(best);

    const neighbors = adj[best] || [];
    for (const edge of neighbors) {
      if (!unvisited.has(edge.to)) continue;
      const alt = bestD + edge.weight;
      if (alt < (dist[edge.to] ?? Infinity)) {
        dist[edge.to] = alt;
        prev[edge.to] = {nodeId: best, kind: edge.kind, verified: edge.verified};
      }
    }
  }

  if (dist[toNodeId] === undefined) return null;

  // Reconstruct path
  const nodeIds: string[] = [];
  const edgeMeta: {kind: CampusNavEdge['kind']; verified: boolean}[] = [];
  let cursor: string | null = toNodeId;
  while (cursor) {
    nodeIds.push(cursor);
    const p: {nodeId: string; kind: CampusNavEdge['kind']; verified: boolean} | null =
      prev[cursor] ?? null;
    if (p) {
      edgeMeta.push({kind: p.kind, verified: p.verified});
      cursor = p.nodeId;
    } else {
      cursor = null;
    }
  }
  nodeIds.reverse();
  edgeMeta.reverse();

  const bMap = new Map(buildings.map((b) => [b.id, b]));
  const points = nodeIds.map((id) => {
    const n = nodes[id];
    return {x: n.x, y: n.y, z: n.z, buildingId: n.buildingId, floorIndex: n.floorIndex};
  });

  let totalMeters = 0;
  let usesLift = false;
  let usesStairs = false;
  let containsUnverifiedConnector = false;
  const steps: RouteStep[] = [
    {
      instruction: `Start at ${nodes[fromNodeId].label}.`,
      distanceMeters: 0,
      kind: 'start',
      buildingId: nodes[fromNodeId].buildingId,
      floorIndex: nodes[fromNodeId].floorIndex,
    },
  ];

  for (let i = 0; i < edgeMeta.length; i++) {
    const a = nodes[nodeIds[i]];
    const b = nodes[nodeIds[i + 1]];
    const {kind: eKind, verified} = edgeMeta[i];
    if (!verified) containsUnverifiedConnector = true;

    const segLen = Math.round(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
    totalMeters += segLen;

    const bObj = b.buildingId ? bMap.get(b.buildingId) : undefined;
    const floorObj = bObj && b.floorId ? bObj.floors.find((f) => f.id === b.floorId) : undefined;

    if (eKind === 'lift') {
      usesLift = true;
      steps.push({
        instruction: `Take the lift in ${bObj?.shortName || 'building'} to ${floorObj?.label || `Level ${b.floorIndex}`}.`,
        distanceMeters: segLen,
        kind: 'lift',
        buildingId: b.buildingId,
        floorIndex: b.floorIndex,
        floorLabel: floorObj?.label,
      });
    } else if (eKind === 'stair') {
      usesStairs = true;
      steps.push({
        instruction: `Use the staircase in ${bObj?.shortName || 'building'} to ${floorObj?.label || `Level ${b.floorIndex}`}.`,
        distanceMeters: segLen,
        kind: 'stair',
        buildingId: b.buildingId,
        floorIndex: b.floorIndex,
        floorLabel: floorObj?.label,
      });
    } else if (eKind === 'entrance' && a.kind !== 'corridor' && b.kind === 'corridor') {
      steps.push({
        instruction: `Enter ${bObj?.officialName || b.label} into ${floorObj?.label || 'Ground Floor'}.`,
        distanceMeters: segLen,
        kind: 'enter',
        buildingId: b.buildingId,
        floorIndex: b.floorIndex,
        floorLabel: floorObj?.label,
      });
    } else if (eKind === 'entrance' && a.kind === 'corridor' && b.kind !== 'corridor') {
      steps.push({
        instruction: `Exit toward ${b.label}.`,
        distanceMeters: segLen,
        kind: 'exit',
        buildingId: b.buildingId,
        floorIndex: b.floorIndex,
      });
    } else if (i === edgeMeta.length - 1) {
      // handled by final arrive step
    } else if (b.kind === 'outdoor_path' || b.kind === 'gate' || b.kind === 'entrance') {
      const lastStep = steps[steps.length - 1];
      if (lastStep.kind === 'walk') {
        lastStep.distanceMeters += segLen;
      } else {
        steps.push({
          instruction:
            eKind === 'service_road'
              ? 'Follow mapped campus service road (OSM).'
              : 'Follow mapped campus footpath (OSM).',
          distanceMeters: segLen,
          kind: 'walk',
          buildingId: b.buildingId,
          floorIndex: b.floorIndex,
        });
      }
    }
  }

  steps.push({
    instruction: `Arrive at ${nodes[toNodeId].label}.`,
    distanceMeters:
      edgeMeta.length > 0
        ? Math.round(
            nodeDistance(
              nodes[nodeIds[nodeIds.length - 2]],
              nodes[toNodeId],
              edgeMeta[edgeMeta.length - 1].kind,
            ),
          )
        : 0,
    kind: 'arrive',
    buildingId: nodes[toNodeId].buildingId,
    floorIndex: nodes[toNodeId].floorIndex,
  });

  const estimatedMinutes = Math.max(1, Math.round(totalMeters / WALK_SPEED_MPS / 60));

  return {
    fromNodeId,
    toNodeId,
    fromLabel: nodes[fromNodeId].label,
    toLabel: nodes[toNodeId].label,
    nodeIds,
    points,
    totalDistanceMeters: totalMeters,
    estimatedMinutes,
    steps,
    usesLift,
    usesStairs,
    containsUnverifiedConnector,
    verificationStatus: containsUnverifiedConnector ? 'unverified_suggested' : 'verified_path',
    verificationNote: containsUnverifiedConnector
      ? 'Follows real OpenStreetMap campus paths/roads. The final entrance connector snaps to the closest footprint edge because an official entrance coordinate has not yet been verified.'
      : 'Route follows verified OpenStreetMap campus paths/roads and verified entrance coordinates.',
  };
}
