import React, {useEffect, useRef} from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import {CAMPUS_BOUNDARY_RING, CAMPUS_TARGET} from '../../campus/campusData';
import type {CampusBuilding} from '../../campus/campusTypes';

export interface SatelliteCameraCommand {
  id: number;
  kind: 'overview' | 'topdown' | 'focus' | 'rotate_left' | 'rotate_right' | 'zoom_in' | 'zoom_out';
  lat?: number;
  lng?: number;
}

interface GoogleSatelliteFallbackProps {
  buildings: CampusBuilding[];
  selectedBuildingId: string | null;
  cameraCommand: SatelliteCameraCommand | null;
  onSelectBuilding: (buildingId: string) => void;
}

const BoundaryAndCameraController: React.FC<{
  cameraCommand: SatelliteCameraCommand | null;
}> = ({cameraCommand}) => {
  const map = useMap();
  const polygonRef = useRef<{setMap: (m: unknown) => void} | null>(null);
  const lastCmdIdRef = useRef<number>(0);

  // Render real NIU campus perimeter polygon once using useRef (never useState)
  useEffect(() => {
    if (!map) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const gMaps = (window as unknown as {google?: {maps?: {Polygon?: new (opts: Record<string, unknown>) => {setMap: (m: unknown) => void}}}}).google?.maps;
    if (!gMaps?.Polygon) return;
    if (!polygonRef.current) {
      const path = CAMPUS_BOUNDARY_RING.map(([lat, lng]) => ({lat, lng}));
      polygonRef.current = new gMaps.Polygon({
        paths: path,
        strokeColor: '#32D9FF',
        strokeOpacity: 0.9,
        strokeWeight: 2,
        fillColor: '#32D9FF',
        fillOpacity: 0.06,
        clickable: false,
      });
      polygonRef.current.setMap(map);
    }
    return () => {
      if (polygonRef.current) {
        polygonRef.current.setMap(null);
        polygonRef.current = null;
      }
    };
  }, [map]);

  // Apply explicit camera actions
  useEffect(() => {
    if (!map || !cameraCommand || cameraCommand.id === lastCmdIdRef.current) return;
    lastCmdIdRef.current = cameraCommand.id;

    if (cameraCommand.kind === 'overview') {
      map.panTo({lat: CAMPUS_TARGET.lat, lng: CAMPUS_TARGET.lng});
      map.setZoom(16);
      map.setTilt(45);
      map.setHeading(0);
    } else if (cameraCommand.kind === 'topdown') {
      map.panTo({lat: CAMPUS_TARGET.lat, lng: CAMPUS_TARGET.lng});
      map.setZoom(16);
      map.setTilt(0);
      map.setHeading(0);
    } else if (
      cameraCommand.kind === 'focus' &&
      typeof cameraCommand.lat === 'number' &&
      typeof cameraCommand.lng === 'number'
    ) {
      map.panTo({lat: cameraCommand.lat, lng: cameraCommand.lng});
      map.setZoom(18);
      map.setTilt(45);
    } else if (cameraCommand.kind === 'rotate_left') {
      map.setHeading(((map.getHeading() || 0) - 35 + 360) % 360);
    } else if (cameraCommand.kind === 'rotate_right') {
      map.setHeading(((map.getHeading() || 0) + 35) % 360);
    } else if (cameraCommand.kind === 'zoom_in') {
      map.setZoom(Math.min(21, (map.getZoom() || 16) + 1));
    } else if (cameraCommand.kind === 'zoom_out') {
      map.setZoom(Math.max(14, (map.getZoom() || 16) - 1));
    }
  }, [map, cameraCommand]);

  return null;
};

export const GoogleSatelliteFallback: React.FC<GoogleSatelliteFallbackProps> = ({
  buildings,
  selectedBuildingId,
  cameraCommand,
  onSelectBuilding,
}) => {
  const verifiedPins = buildings.filter(
    (b) => b.isPlacedOnMap && b.latitude !== null && b.longitude !== null,
  );

  return (
    <div className="h-full w-full relative">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        mapTypeId="satellite"
        defaultCenter={{lat: CAMPUS_TARGET.lat, lng: CAMPUS_TARGET.lng}}
        defaultZoom={16}
        defaultTilt={45}
        gestureHandling="greedy"
        disableDefaultUI={true}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{width: '100%', height: '100%'}}
      >
        <BoundaryAndCameraController cameraCommand={cameraCommand} />
        {verifiedPins.map((b) => {
          const isSelected = b.id === selectedBuildingId;
          return (
            <AdvancedMarker
              key={b.id}
              position={{lat: b.latitude as number, lng: b.longitude as number}}
              title={b.officialName}
              onClick={() => onSelectBuilding(b.id)}
              zIndex={isSelected ? 20 : 10}
            >
              <Pin
                background={isSelected ? '#FF174F' : '#32D9FF'}
                borderColor="#FFFFFF"
                glyphColor="#050609"
                scale={isSelected ? 1.25 : 0.95}
              />
            </AdvancedMarker>
          );
        })}
      </GoogleMap>
    </div>
  );
};
