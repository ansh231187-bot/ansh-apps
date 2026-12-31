export interface OfficialNiuReference {
  id: string;
  title: string;
  category: 'official_site' | 'aerial_photo' | 'virtual_tour' | 'prospectus' | 'video_tour';
  url: string;
  summary: string;
  note: string;
}

export const OFFICIAL_NIU_REFERENCES: OfficialNiuReference[] = [
  {
    id: 'ref-niu-home',
    title: 'Noida International University — Official Portal',
    category: 'official_site',
    url: 'https://niu.edu.in/',
    summary: 'Primary official portal for the 75-acre Sector 17-A, Yamuna Expressway campus.',
    note: 'Confirms campus address, 14 academic schools, and facility listings.',
  },
  {
    id: 'ref-niu-about',
    title: 'About Noida International University',
    category: 'official_site',
    url: 'https://niu.edu.in/about-noida-international-university/',
    summary: 'Official university overview, infrastructure standards, and academic blocks.',
    note: 'Architectural and campus program reference.',
  },
  {
    id: 'ref-niu-aerial',
    title: 'Official NIU Campus Aerial Photograph',
    category: 'aerial_photo',
    url: 'https://niu.edu.in/wp-content/uploads/2024/12/aerial-view-1024x392.webp',
    summary: 'Official wide aerial photograph published by Noida International University.',
    note: 'Visual reference only — NOT treated as a georeferenced coordinate map.',
  },
  {
    id: 'ref-niu-virtual-tour',
    title: 'Official NIU Interactive Virtual Tour',
    category: 'virtual_tour',
    url: 'https://niu.edu.in/files/virtualtour/',
    summary: 'University-hosted 360° panoramic virtual tour of real campus exteriors and interiors.',
    note: 'Cross-check entrances and facade finishes against this official tour.',
  },
  {
    id: 'ref-niu-agri',
    title: 'NIU Campus & Academic Information (2026)',
    category: 'official_site',
    url: 'https://niu.edu.in/bscagri2026/',
    summary: 'Official NIU campus information page with current academic facility highlights.',
    note: 'Used to verify official university terminology and facilities.',
  },
  {
    id: 'ref-niims-prospectus',
    title: 'NIIMS Official Prospectus 2026 (PDF)',
    category: 'prospectus',
    url: 'https://niims.edu.in/wp-content/uploads/2026/03/NIIMS-PROSPECTUS-2026.pdf',
    summary: 'Official Noida International Institute of Medical Sciences prospectus detailing hospital & academic wings.',
    note: 'Reference for NIIMS Academic Block, NIIMS Hospital, lecture halls, and clinical labs.',
  },
  {
    id: 'ref-niu-video',
    title: 'NIU Campus Tour Video Walkthrough',
    category: 'video_tour',
    url: 'https://www.youtube.com/watch?v=58BO1PpG9E0',
    summary: 'Video walkthrough showing campus roads, greenery, entrances, and major blocks.',
    note: 'Use alongside Satellite view when pinning entrances in the Admin Editor.',
  },
];

export type BuildingArchetype =
  | 'administration'
  | 'newton'
  | 'niims_academic'
  | 'niims_hospital'
  | 'library'
  | 'sohs'
  | 'academic'
  | 'admission_cell';

export interface BuildingArchitecturalProfile {
  buildingId: string;
  archetype: BuildingArchetype;
  displayName: string;
  tagline: string;
  verifiedFacts: string[];
  architecturalCues: string[];
  approximateProportions: string;
  wingRelationshipNote: string;
  referenceIds: string[];
}

export const BUILDING_ARCHITECTURAL_PROFILES: Record<string, BuildingArchitecturalProfile> = {
  'landmark-admin-block': {
    buildingId: 'landmark-admin-block',
    archetype: 'administration',
    displayName: 'Administration Block',
    tagline: 'Executive governance, registrar & administrative coordination hub',
    verifiedFacts: [
      'Central hub for university executive governance and administrative offices.',
      'Coordinates student administration and admissions management.',
    ],
    architecturalCues: [
      'Symmetrical stone-clad facade with grand raised entrance portico.',
      'Pillared entry arcade and elevated parapet roofline.',
    ],
    approximateProportions: 'Conceptual 3–4 story civic elevation (exact height awaiting survey)',
    wingRelationshipNote: 'Central executive and administrative hub — verify exact footprint on satellite before pinning.',
    referenceIds: ['ref-niu-home', 'ref-niu-about', 'ref-niu-virtual-tour'],
  },
  'landmark-newton-block': {
    buildingId: 'landmark-newton-block',
    archetype: 'newton',
    displayName: 'Newton Block',
    tagline: 'Multi-story academic & engineering/computing lecture block',
    verifiedFacts: [
      'Major multi-story academic building housing classrooms and computing/technical infrastructure.',
      'Widely utilized for engineering, lectures, and cross-disciplinary programs.',
    ],
    architecturalCues: [
      'Twin-wing modern academic block joined by a glazed central atrium core.',
      'Horizontal architectural sun-louvers and cantilevered entrance canopy.',
    ],
    approximateProportions: 'Conceptual multi-story academic twin-wing (exact footprint awaiting pin)',
    wingRelationshipNote: 'Check whether student references to "Academic Block" refer to Newton Block or a separate wing.',
    referenceIds: ['ref-niu-home', 'ref-niu-aerial', 'ref-niu-virtual-tour'],
  },
  'landmark-niims-academic': {
    buildingId: 'landmark-niims-academic',
    archetype: 'niims_academic',
    displayName: 'NIIMS Academic Block',
    tagline: 'Medical college academic wing, dissection halls & smart lecture theaters',
    verifiedFacts: [
      'Dedicated medical college wing compliant with National Medical Commission (NMC) standards.',
      'Contains dissection halls, digitally enabled lecture halls, and clinical laboratories.',
    ],
    architecturalCues: [
      'Wide U-shaped academic layout forming a quiet shaded forecourt.',
      'Clean sandstone/silver curtain bays with colonnaded covered entrance.',
    ],
    approximateProportions: 'Conceptual U-wing medical college massing (exact footprint awaiting pin)',
    wingRelationshipNote: 'Shares the NIIMS medical campus zone alongside NIIMS Hospital.',
    referenceIds: ['ref-niims-prospectus', 'ref-niu-video', 'ref-niu-about'],
  },
  'landmark-niims-hospital': {
    buildingId: 'landmark-niims-hospital',
    archetype: 'niims_hospital',
    displayName: 'NIIMS Hospital',
    tagline: 'Multi-specialty teaching hospital with dedicated clinical & emergency zone',
    verifiedFacts: [
      'Attached multi-specialty teaching hospital supporting medical education and public care.',
      'Described in official materials as a 450 to 900+ bed hospital infrastructure with dedicated access gate.',
    ],
    architecturalCues: [
      'Broad clinical main block with flanking inpatient wings and bright silver-white facade.',
      'Covered emergency/OPD drop-off canopy, subtle crimson medical cross, and rooftop service deck.',
    ],
    approximateProportions: 'Conceptual large multi-wing hospital complex (exact footprint awaiting pin)',
    wingRelationshipNote: 'Dedicated hospital gate traffic is separated from general academic access.',
    referenceIds: ['ref-niims-prospectus', 'ref-niu-home', 'ref-niu-video'],
  },
  'landmark-charles-darwin-library': {
    buildingId: 'landmark-charles-darwin-library',
    archetype: 'library',
    displayName: 'Charles Darwin Central Library',
    tagline: 'Two-story ~1,300 m² central knowledge & research resource center',
    verifiedFacts: [
      'Established January 2010 as NIU’s primary learning and knowledge resource center.',
      'Purpose-built two-story facility covering approximately 1,300 square meters.',
      'Houses reading rooms, digital resource hubs, and a dedicated research floor.',
    ],
    architecturalCues: [
      'Wide low-rise two-story pavilion proportioned around ~1,300 m² footprint.',
      'Panoramic glazed reading gallery topped by a daylight clerestory skylight dome.',
    ],
    approximateProportions: 'Two-story ~1,300 m² conceptual model (official NIU figure)',
    wingRelationshipNote: 'Centrally located resource building — pin verified entrance in Admin Editor.',
    referenceIds: ['ref-niu-home', 'ref-niu-about', 'ref-niu-virtual-tour'],
  },
  'landmark-sohs-block': {
    buildingId: 'landmark-sohs-block',
    archetype: 'sohs',
    displayName: 'SOAHS (School of Allied Health Sciences)',
    tagline: 'School of Allied Health Sciences labs, seminar rooms & training spaces',
    verifiedFacts: [
      'Supports allied health sciences programs with practical laboratories and seminar halls.',
      'Official NIU school serving healthcare and applied sciences.',
    ],
    architecturalCues: [
      'Clean contemporary lab pavilion with recessed shaded vertical fins.',
      'Double-height glazed lobby and sheltered courtyard plaza.',
    ],
    approximateProportions: 'Conceptual health-sciences pavilion (exact footprint awaiting pin)',
    wingRelationshipNote: 'Verify exact satellite footprint before assigning coordinates on the map.',
    referenceIds: ['ref-niu-home', 'ref-niu-about', 'ref-niu-video'],
  },
};

export function getBuildingArchitecturalProfile(
  buildingId: string,
): BuildingArchitecturalProfile {
  return (
    BUILDING_ARCHITECTURAL_PROFILES[buildingId] || {
      buildingId,
      archetype: 'academic',
      displayName: 'NIU Campus Building',
      tagline: 'Conceptual architectural preview awaiting official survey data',
      verifiedFacts: [
        'Official coordinates and architectural drawings have not yet been verified.',
      ],
      architecturalCues: ['Simplified neutral architectural massing placeholder.'],
      approximateProportions: 'Awaiting verified dimensions',
      wingRelationshipNote: 'Pin this building on Satellite imagery in the Admin Editor.',
      referenceIds: ['ref-niu-home'],
    }
  );
}
