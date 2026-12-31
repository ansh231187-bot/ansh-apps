import {CAMPUS_BOUNDS, CAMPUS_TARGET, haversineMeters, isLatLngInsideCampusBoundary} from './campusData';
import type {CampusBuilding, PlaceVerificationMatch} from './campusTypes';

const failedQueryKeys = new Set<string>();
const resolvedCache = new Map<string, PlaceVerificationMatch | null>();

function dispatchQuotaExceeded() {
  if (typeof window === 'undefined' || window.__gmpQuotaNotified) return;
  window.__gmpQuotaNotified = true;
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
}

export interface VerifyPlaceResult {
  match: PlaceVerificationMatch | null;
  error?: string;
}

/**
 * Verifies a NIU campus building using the modern Google Places API (New) JS SDK
 * (`Place.searchByText`), strictly constrained inside Noida International University bounds.
 *
 * - Never invents coordinates when no real place match exists inside campus.
 * - Never uses legacy `PlacesService` or raw browser `fetch()`.
 * - Halts and latches failed keys on 429 / 403 / 400 (no retry loops).
 */
export async function verifyCampusBuildingViaPlaces(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  placesLib: any,
  building: CampusBuilding,
): Promise<VerifyPlaceResult> {
  const queryText =
    building.placeQuery || `${building.officialName} Noida International University Greater Noida`;
  const key = `${building.id}:${queryText.toLowerCase()}`;

  if (resolvedCache.has(key)) {
    return {match: resolvedCache.get(key) ?? null};
  }
  if (failedQueryKeys.has(key)) {
    return {
      match: null,
      error: 'Previous lookup for this building failed. Check API quota or retry explicitly.',
    };
  }
  if (!placesLib?.Place?.searchByText) {
    return {
      match: null,
      error: 'Google Places library is still loading.',
    };
  }

  try {
    // Slightly padded rectangle around NIU so we never drift to neighboring universities
    const padLat = 0.0012;
    const padLng = 0.0012;
    const response = await placesLib.Place.searchByText({
      textQuery: queryText,
      fields: ['id', 'displayName', 'location', 'formattedAddress', 'googleMapsURI', 'photos'],
      locationRestriction: {
        south: CAMPUS_BOUNDS.minLat - padLat,
        west: CAMPUS_BOUNDS.minLon - padLng,
        north: CAMPUS_BOUNDS.maxLat + padLat,
        east: CAMPUS_BOUNDS.maxLon + padLng,
      },
      maxResultCount: 3,
      language: 'en',
      region: 'IN',
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const places: any[] = Array.isArray(response?.places) ? response.places : [];
    let best: PlaceVerificationMatch | null = null;

    for (const p of places) {
      const loc = p?.location;
      const lat = typeof loc?.lat === 'function' ? loc.lat() : Number(loc?.lat);
      const lng = typeof loc?.lng === 'function' ? loc.lng() : Number(loc?.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

      const inside = isLatLngInsideCampusBoundary(lat, lng, 50);
      if (!inside) continue;

      const dist = Math.round(haversineMeters(CAMPUS_TARGET.lat, CAMPUS_TARGET.lng, lat, lng));
      let photoUrl: string | undefined;
      let photoAttribution: string | undefined;
      if (Array.isArray(p.photos) && p.photos.length > 0 && typeof p.photos[0].getURI === 'function') {
        try {
          photoUrl = p.photos[0].getURI({maxWidth: 640, maxHeight: 360});
          const firstAuthor = p.photos[0].authorAttributions?.[0];
          if (firstAuthor?.displayName) {
            photoAttribution = `Photo © ${firstAuthor.displayName}`;
          }
        } catch {
          // photo URI optional
        }
      }

      const candidate: PlaceVerificationMatch = {
        placeId: String(p.id || ''),
        displayName: String(p.displayName || building.officialName),
        lat,
        lng,
        formattedAddress: p.formattedAddress ? String(p.formattedAddress) : undefined,
        googleMapsUri: p.googleMapsURI ? String(p.googleMapsURI) : undefined,
        photoUrl,
        photoAttribution,
        insideCampus: true,
        distanceFromCenterMeters: dist,
      };
      best = candidate;
      break;
    }

    resolvedCache.set(key, best);
    return {match: best};
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    failedQueryKeys.add(key);
    if (/429|RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|quota/i.test(msg)) {
      dispatchQuotaExceeded();
      return {
        match: null,
        error: 'Google Maps Places quota exceeded. Switch to your own API key to look up live locations.',
      };
    }
    return {
      match: null,
      error: 'Unable to verify this building via Google Places right now.',
    };
  }
}

export function clearFailedPlaceLookup(buildingId: string) {
  for (const key of Array.from(failedQueryKeys)) {
    if (key.startsWith(`${buildingId}:`)) failedQueryKeys.delete(key);
  }
}
