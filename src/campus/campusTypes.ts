/**
 * Exact accuracy & verification states for NIU walking navigation.
 */
export type VerificationStatus =
  | 'verified_geo'
  | 'verified_model'
  | 'approximate_model'
  | 'awaiting_official';

export type PathVerificationStatus =
  | 'verified_path'
  | 'verified_entrance'
  | 'verified_position'
  | 'virtual_building'
  | 'unverified_suggested'
  | 'missing_route';

export type WalkingPathType =
  | 'footpath'
  | 'service_road'
  | 'garden_path'
  | 'crossing'
  | 'ramp'
  | 'stair'
  | 'restricted';

export interface WalkingPathSegment {
  id: string;
  label: string;
  /** Ordered real-world WGS84 polyline vertices: [lat, lng][] */
  coords: [number, number][];
  pathType: WalkingPathType;
  accessible: boolean;
  verificationStatus: PathVerificationStatus;
  source: 'osm' | 'admin_trace' | 'gps_track' | 'geojson';
  lastUpdated: string;
  notes?: string;
}

export interface CampusRestrictedZone {
  id: string;
  label: string;
  polygon: [number, number][];
  reason: string;
  createdAt: number;
}

export interface GpsTrackPoint {
  lat: number;
  lng: number;
  accuracy: number;
  timestamp: number;
}

export interface GpsTrackSubmission {
  id: string;
  startLabel: string;
  destLabel: string;
  points: GpsTrackPoint[];
  distanceMeters: number;
  status: 'pending' | 'approved' | 'rejected';
  submittedBy: string;
  submittedAt: number;
  notes?: string;
}

export type LandscapeFeatureKind =
  | 'garden'
  | 'lawn'
  | 'green_space'
  | 'sports_area'
  | 'parking'
  | 'water'
  | 'courtyard'
  | 'open_ground'
  | 'tree_cluster'
  | 'tree'
  | 'facility';

export type TwinVerificationStatus =
  | 'verified_geo_feature'
  | 'verified_pathway'
  | 'verified_footprint'
  | 'verified_vegetation'
  | 'approximate_model'
  | 'estimated_vegetation'
  | 'missing_geo_info'
  | 'awaiting_verification';

export interface CampusLandscapeFeature {
  id: string;
  label: string;
  kind: LandscapeFeatureKind;
  /** WGS84 polygon ring for area features */
  polygon?: [number, number][];
  /** WGS84 center/point for point features (e.g. tree, facility) */
  point?: [number, number];
  areaM2?: number | null;
  source: 'osm' | 'admin_trace' | 'geojson' | 'estimated';
  verificationStatus: TwinVerificationStatus;
  lastUpdated: string;
  notes?: string;
}

export interface CampusLayerState {
  satellite: boolean;
  terrain3d: boolean;
  buildings: boolean;
  allRoutes: boolean;
  pedestrianRoutes: boolean;
  internalRoads: boolean;
  trees: boolean;
  gardens: boolean;
  greenSpaces: boolean;
  sportsAreas: boolean;
  parking: boolean;
  facilities: boolean;
  buildingLabels: boolean;
}

export const DEFAULT_CAMPUS_LAYERS: CampusLayerState = {
  satellite: false,
  terrain3d: true,
  buildings: true,
  allRoutes: true,
  pedestrianRoutes: true,
  internalRoads: true,
  trees: true,
  gardens: true,
  greenSpaces: true,
  sportsAreas: true,
  parking: true,
  facilities: true,
  buildingLabels: true,
};

export interface NetworkValidationReport {
  totalSegments: number;
  verifiedSegments: number;
  unverifiedSegments: number;
  totalNodes: number;
  junctionCount: number;
  connectedComponents: number;
  gatesTotal: number;
  gatesConnectedToMain: number;
  buildingsTotal: number;
  buildingsPlaced: number;
  buildingsWithEntrance: number;
  isolatedSegments: string[];
  warnings: string[];
  isValid: boolean;
}

export type CampusCategory =
  | 'academic'
  | 'departments'
  | 'classrooms'
  | 'laboratories'
  | 'library'
  | 'administration'
  | 'admissions'
  | 'hostels'
  | 'cafeteria'
  | 'medical'
  | 'sports'
  | 'parking'
  | 'assistance'
  | 'services';

export type CampusViewMode = '3d' | 'isometric' | 'aerial' | 'satellite' | '2d' | '3d-tiles';
export type CampusExperienceMode = 'explore' | 'preview' | 'live';
export type CampusExplorationMode =
  | 'free'
  | 'aerial'
  | 'isometric'
  | 'street'
  | 'building'
  | 'landscape'
  | 'flyover';
export type CampusMapMode = '3d-tiles' | 'satellite';
export type BaseMapMode = 'satellite' | 'osm' | 'obsidian';
export type LightingMode = 'day' | 'evening' | 'night' | 'obsidian';
export type GraphicsQuality = 'low' | 'medium' | 'high';
export type CameraPreset = 'overview' | 'isometric' | 'topdown' | 'entrance';
export type InteriorMode = 'orbit' | 'walk';
export type PreviewCameraHeight = 'street' | 'chase' | 'overview';

export interface PlaceVerificationMatch {
  placeId: string;
  displayName: string;
  lat: number;
  lng: number;
  formattedAddress?: string;
  googleMapsUri?: string;
  photoUrl?: string;
  photoAttribution?: string;
  insideCampus: boolean;
  distanceFromCenterMeters: number;
}

export type RoomKind =
  | 'entrance'
  | 'reception'
  | 'classroom'
  | 'computer_lab'
  | 'science_lab'
  | 'faculty_office'
  | 'meeting_room'
  | 'staircase'
  | 'lift'
  | 'washroom'
  | 'reading_area'
  | 'common_area'
  | 'auditorium'
  | 'dining'
  | 'clinic'
  | 'admin_office'
  | 'gym';

export interface CampusEntrance {
  id: string;
  label: string;
  lat: number;
  lon: number;
  accessible?: boolean;
  verified: boolean;
}

export interface CampusRoom {
  id: string;
  buildingId: string;
  floorId: string;
  name: string;
  code?: string;
  kind: RoomKind;
  categories: CampusCategory[];
  department?: string;
  localX: number;
  localZ: number;
  width: number;
  depth: number;
  doorSide: 'n' | 's' | 'e' | 'w';
  nodeId: string;
  description: string;
  verificationStatus: VerificationStatus;
  verifiedBy?: string;
}

export interface CampusFloor {
  id: string;
  buildingId: string;
  levelIndex: number;
  label: string;
  shortLabel: string;
  heightMeters: number;
  rooms: CampusRoom[];
  hasLift: boolean;
  hasStaircase: boolean;
  planImageDataUrl?: string;
  planVerified: boolean;
  verificationStatus: VerificationStatus;
  notes?: string;
}

export interface CampusBuilding {
  id: string;
  officialName: string;
  shortName: string;
  subtitle: string;
  categories: CampusCategory[];
  departments: string[];
  osmId?: number;
  /** Optional Google Places search phrase for live verification */
  placeQuery?: string;
  /** Duplicate / co-located building alias note */
  aliasNote?: string;
  possibleAliasOf?: string;
  /** Saved Google Place ID once verified */
  googlePlaceId?: string;
  sourceTier?: 'official' | 'student_reported' | 'verified_feature';
  /** True when rendered as a stylized virtual 3D representation */
  isVirtualModel?: boolean;
  /** Real WGS84 coordinates (null until verified) */
  latitude: number | null;
  longitude: number | null;
  isPlacedOnMap: boolean;
  x: number;
  z: number;
  width: number;
  depth: number;
  footprintPolygon?: [number, number][];
  footprintAreaM2?: number | null;
  verifiedFootprint: boolean;
  heightMeters: number | null;
  floorCount: number | null;
  architecturalReference?: string;
  isPitch?: boolean;
  facadeColor: string;
  accentColor: string;
  trimColor: string;
  floors: CampusFloor[];
  floorPlanAvailable: boolean;
  floorPlanVerified: boolean;
  entrances: CampusEntrance[];
  entranceNodeId: string;
  enterable: boolean;
  hasCustomGlb?: boolean;
  verificationStatus: VerificationStatus;
  sourceNote: string;
  description: string;
  openHours?: string;
  approximateSizeKb: number;
}

export interface CampusMapOverlayConfig {
  id: string;
  label: string;
  imageDataUrl: string;
  imageAspect: number;
  opacity: number;
  visible: boolean;
  anchor1: {u: number; v: number; lat: number; lon: number};
  anchor2: {u: number; v: number; lat: number; lon: number};
  uploadedBy: string;
  uploadedAt: number;
}

export interface CampusRoadVector {
  osmId: number;
  highway: string;
  name: string | null;
  access: string | null;
  insideCampus: boolean;
  coords: [number, number][];
}

export interface CampusGateNode {
  osmId: number;
  lat: number;
  lon: number;
  insideCampus: boolean;
  access: string | null;
  label?: string;
  isCustom?: boolean;
  verified?: boolean;
}

export type NavNodeKind =
  | 'outdoor_path'
  | 'gate'
  | 'junction'
  | 'entrance'
  | 'corridor'
  | 'stair'
  | 'lift'
  | 'room_door';

export interface CampusNavNode {
  id: string;
  label: string;
  x: number;
  z: number;
  y: number;
  lat?: number;
  lng?: number;
  kind: NavNodeKind;
  buildingId?: string;
  floorId?: string;
  floorIndex?: number;
  roomId?: string;
  accessible?: boolean;
  verified: boolean;
}

export interface CampusNavEdge {
  from: string;
  to: string;
  kind: 'walkway' | 'service_road' | 'garden_path' | 'crossing' | 'ramp' | 'corridor' | 'stair' | 'lift' | 'entrance';
  pathId?: string;
  accessible: boolean;
  verified: boolean;
  locked?: boolean;
}

export interface RouteStep {
  instruction: string;
  distanceMeters: number;
  turn?: 'start' | 'straight' | 'left' | 'slight_left' | 'right' | 'slight_right' | 'uturn' | 'arrive';
  lat?: number;
  lng?: number;
  buildingId?: string;
  floorIndex?: number;
  floorLabel?: string;
  kind: 'start' | 'walk' | 'enter' | 'exit' | 'stair' | 'lift' | 'arrive';
}

export interface CampusRoute {
  fromNodeId: string;
  toNodeId: string;
  fromLabel: string;
  toLabel: string;
  nodeIds: string[];
  points: {x: number; y: number; z: number; lat?: number; lng?: number; buildingId?: string; floorIndex?: number}[];
  /** Exact georeferenced WGS84 polyline vertices along real pathways */
  geoPath?: [number, number][];
  totalDistanceMeters: number;
  estimatedMinutes: number;
  steps: RouteStep[];
  usesLift: boolean;
  usesStairs: boolean;
  containsUnverifiedConnector: boolean;
  verificationStatus: PathVerificationStatus;
  verificationNote: string;
}

export interface RouteOption {
  id: string;
  label: string;
  kind: 'shortest' | 'alternative' | 'accessible';
  turnCount: number;
  routeTypeLabel: string;
  accessible: boolean;
  route: CampusRoute;
}

export interface RoutePreviewState {
  active: boolean;
  playing: boolean;
  progress: number;
  speed: number;
  cameraHeight: PreviewCameraHeight;
  stepIndex: number;
  distanceTraveledMeters: number;
}

export interface CampusQRMarker {
  id: string;
  code: string;
  label: string;
  buildingId: string;
  floorId: string;
  floorLabel: string;
  nodeId: string;
  localX: number;
  localZ: number;
  createdBy: string;
  verified: boolean;
  createdAt: number;
  verificationStatus: VerificationStatus;
}

export interface CampusSuggestion {
  id: string;
  authorId: string;
  authorName: string;
  buildingId?: string;
  title: string;
  details: string;
  category: 'building' | 'room' | 'floor' | 'path' | 'qr' | 'correction';
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
}

export interface CampusActionCommand {
  kind:
    | 'overview'
    | 'focus_building'
    | 'enter_building'
    | 'select_floor'
    | 'route_to'
    | 'show_qr_location'
    | 'category'
    | 'where_am_i'
    | 'show_roads'
    | 'show_all_routes'
    | 'hide_all_routes'
    | 'landscape_mode'
    | 'start_flyover'
    | 'building_mode'
    | 'nearest_entrance';
  buildingId?: string;
  roomId?: string;
  floorIndex?: number;
  category?: CampusCategory;
  spokenSummary?: string;
  autoStartNav?: boolean;
}

export interface OfflineBuildingRecord {
  buildingId: string;
  sizeBytes: number;
  downloadedAt: number;
  version: string;
}

export interface OfflineCampusManifest {
  version: string;
  lastUpdatedAt: number;
  coreDownloaded: boolean;
  coreSizeBytes: number;
  pathCount?: number;
  gateCount?: number;
  buildings: Record<string, OfflineBuildingRecord>;
}

export interface CustomCampusModelRecord {
  buildingId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  data: ArrayBuffer;
  uploadedBy: string;
  uploadedAt: number;
}

export interface CampusDirectorySearchResult {
  id: string;
  type: 'building' | 'room';
  title: string;
  subtitle: string;
  buildingId: string;
  floorId?: string;
  floorIndex?: number;
  roomId?: string;
  nodeId: string;
  isPlacedOnMap: boolean;
  hasVerifiedEntrance?: boolean;
  aliasNote?: string;
  categories: CampusCategory[];
  verificationStatus: VerificationStatus;
}

export const VERIFICATION_LABELS: Record<
  VerificationStatus,
  {label: string; short: string; colorClass: string; badgeBg: string}
> = {
  verified_geo: {
    label: 'Verified building position',
    short: 'Verified pos',
    colorClass: 'text-emerald-400',
    badgeBg: 'bg-emerald-500/15 border-emerald-400/35',
  },
  verified_model: {
    label: 'Verified architectural model',
    short: 'Verified model',
    colorClass: 'text-cyan-400',
    badgeBg: 'bg-cyan-500/15 border-cyan-400/35',
  },
  approximate_model: {
    label: 'Approximate virtual 3D building',
    short: 'Virtual 3D',
    colorClass: 'text-cyan-300',
    badgeBg: 'bg-cyan-500/15 border-cyan-400/30',
  },
  awaiting_official: {
    label: 'Missing route information',
    short: 'Awaiting pin',
    colorClass: 'text-amber-300',
    badgeBg: 'bg-amber-500/15 border-amber-400/30',
  },
};

export const PATH_VERIFICATION_LABELS: Record<
  PathVerificationStatus,
  {label: string; colorClass: string; strokeColor: string}
> = {
  verified_path: {
    label: 'Verified actual walking path',
    colorClass: 'text-emerald-400',
    strokeColor: '#32D9FF',
  },
  verified_entrance: {
    label: 'Verified building entrance',
    colorClass: 'text-cyan-300',
    strokeColor: '#32D9FF',
  },
  verified_position: {
    label: 'Verified building position',
    colorClass: 'text-emerald-300',
    strokeColor: '#10B981',
  },
  virtual_building: {
    label: 'Approximate virtual 3D building',
    colorClass: 'text-sky-300',
    strokeColor: '#38BDF8',
  },
  unverified_suggested: {
    label: 'Unverified suggested path',
    colorClass: 'text-amber-300',
    strokeColor: '#F59E0B',
  },
  missing_route: {
    label: 'Missing route information',
    colorClass: 'text-rose-300',
    strokeColor: '#FF174F',
  },
};

export const TWIN_VERIFICATION_LABELS: Record<
  TwinVerificationStatus,
  {label: string; colorClass: string}
> = {
  verified_geo_feature: {label: 'Verified geographical feature', colorClass: 'text-emerald-400'},
  verified_pathway: {label: 'Verified pathway', colorClass: 'text-cyan-300'},
  verified_footprint: {label: 'Verified building footprint', colorClass: 'text-emerald-300'},
  verified_vegetation: {label: 'Verified vegetation area', colorClass: 'text-lime-300'},
  approximate_model: {label: 'Approximate virtual 3D model', colorClass: 'text-sky-300'},
  estimated_vegetation: {label: 'Estimated vegetation placement', colorClass: 'text-amber-300'},
  missing_geo_info: {label: 'Missing geographical information', colorClass: 'text-rose-300'},
  awaiting_verification: {label: 'Awaiting verification', colorClass: 'text-amber-200'},
};
