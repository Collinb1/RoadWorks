import React, { useEffect, useRef, useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Notification } from "@shared/schema";

// Fix for default markers
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjQiHEhlaWdodD0iMjQiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTEyIDJDOC4xMyAwIDUgNS4xMyA1IDlDNSAxNC4yNSAxMiAyMiAxMiAyMkMxMiAyMiAxOSAxNC4yNSAxOSA5QzE5IDUuMTMgMTUuODcgMiAxMiAyWk0xMiAxMS41QzEwLjYyIDExLjUgOS41IDEwLjM4IDkuNSA5QzkuNSA3LjYyIDEwLjYyIDYuNSAxMiA2LjVDMTMuMzggNi41IDE0LjUgNy42MiAxNC41IDlDMTQuNSAxMC4zOCAxMy4zOCAxMS41IDEyIDExLjVaIiBmaWxsPSIjRUY0NDQ0Ii8+Cjwvc3ZnPgo=',
  iconUrl: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjQiHEhlaWdodD0iMjQiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTEyIDJDOC4xMyAwIDUgNS4xMyA1IDlDNSAxNC4yNSAxMiAyMiAxMiAyMkMxMiAyMiAxOSAxNC4yNSAxOSA5QzE5IDUuMTMgMTUuODcgMiAxMiAyWk0xMiAxMS41QzEwLjYyIDExLjUgOS41IDEwLjM4IDkuNSA5QzkuNSA3LjYyIDEwLjYyIDYuNSAxMiA2LjVDMTMuMzggNi41IDE0LjUgNy42MiAxNC41IDlDMTQuNSAxMC4zOCAxMy4zOCAxMS41IDEyIDExLjVaIiBmaWxsPSIjMzMzIi8+Cjwvc3ZnPgo=',
  shadowUrl: '',
});

// Marker types for manual placement
const MARKER_TYPES = {
  construction: { icon: '🚧', name: 'Werkzaamheden', color: '#ef4444' },
  prohibition_start: { icon: '🚫', name: 'Verbodsbord Begin', color: '#dc2626' },
  prohibition_end: { icon: '✅', name: 'Verbodsbord Einde', color: '#16a34a' },
  detour: { icon: '↗️', name: 'Omleiding', color: '#2563eb' },
  warning: { icon: '⚠️', name: 'Waarschuwing', color: '#f59e0b' },
  traffic_light: { icon: '🚦', name: 'Verkeerslicht', color: '#8b5cf6' },
  roadblock: { icon: '🛑', name: 'Wegversperring', color: '#991b1b' },
  info: { icon: 'ℹ️', name: 'Informatie', color: '#06b6d4' }
};

// Custom markers voor verschillende statussen
const createCustomIcon = (status: string, isConstructionSite: boolean = false, zoomLevel: number = 13) => {
  const colors = {
    'active': '#ef4444',
    'planned': '#3b82f6',
    'review': '#f59e0b',
    'default': '#6b7280'
  };

  const color = colors[status as keyof typeof colors] || colors.default;

  // Scale icons based on zoom level (zoom 8-18 typical range)
  const baseSize = isConstructionSite ? 28 : 20;
  const minSize = isConstructionSite ? 16 : 12;
  const maxSize = isConstructionSite ? 40 : 32;

  // Calculate size based on zoom (scale between 0.3 and 0.9, smaller when zoomed out) - 30% smaller
  const scaleFactor = Math.max(0.3, Math.min(0.9, (zoomLevel - 6) / 12 + 0.3));
  const scaledSize = Math.max(minSize, Math.min(maxSize, Math.round(baseSize * scaleFactor)));
  const fontSize = Math.max(6, Math.min(14, Math.round((isConstructionSite ? 12 : 8) * scaleFactor)));

  // Wegwerk hekje icoon voor werkzaamheden
  if (isConstructionSite) {
    return L.divIcon({
      html: `<div style="
        width: ${scaledSize}px; 
        height: ${scaledSize}px; 
        background-color: ${color}; 
        border: 2px solid white; 
        border-radius: 6px; 
        box-shadow: 0 2px 6px rgba(0,0,0,0.4);
        display: flex;
        align-items: center;
        justify-content: center;
        color: white;
        font-size: ${fontSize}px;
        font-weight: bold;
        cursor: move;
        transition: all 0.2s ease;
        ${status === 'active' ? 'animation: pulse 2s infinite;' : ''}
      ">🚧</div>`,
      className: 'construction-marker',
      iconSize: [scaledSize, scaledSize],
      iconAnchor: [scaledSize/2, scaledSize/2]
    });
  }

  return L.divIcon({
    html: `<div style="
      width: ${scaledSize}px; 
      height: ${scaledSize}px; 
      background-color: ${color}; 
      border: 2px solid white; 
      border-radius: 50%; 
      box-shadow: 0 2px 4px rgba(0,0,0,0.3);
      transition: all 0.2s ease;
      ${status === 'active' ? 'animation: pulse 2s infinite;' : ''}
    "></div>`,
    className: 'custom-marker',
    iconSize: [scaledSize, scaledSize],
    iconAnchor: [scaledSize/2, scaledSize/2]
  });
};

// Create manual marker icon
const createManualMarkerIcon = (type: string, zoomLevel: number = 13) => {
  const markerType = MARKER_TYPES[type as keyof typeof MARKER_TYPES] || MARKER_TYPES.info;

  // Scale manual markers based on zoom level
  const baseSize = 32;
  const minSize = 20;
  const maxSize = 48;

  const scaleFactor = Math.max(0.3, Math.min(0.9, (zoomLevel - 6) / 12 + 0.3));
  const scaledSize = Math.max(minSize, Math.min(maxSize, Math.round(baseSize * scaleFactor)));
  const fontSize = Math.max(8, Math.min(16, Math.round(12 * scaleFactor)));

  return L.divIcon({
    html: `<div style="
      width: ${scaledSize}px; 
      height: ${scaledSize}px; 
      background-color: ${markerType.color}; 
      border: 2px solid white; 
      border-radius: 6px; 
      box-shadow: 0 2px 6px rgba(0,0,0,0.4);
      display: flex;
      align-items: center;
      justify-content: center;
      color: white;
      font-size: ${fontSize}px;
      font-weight: bold;
      cursor: pointer;
      transition: all 0.2s ease;
    ">${markerType.icon}</div>`,
    className: 'manual-marker',
    iconSize: [scaledSize, scaledSize],
    iconAnchor: [scaledSize/2, scaledSize/2]
  });
};

interface MapComponentProps {
  onMapClick?: (coordinates: { lat: number; lng: number }) => void;
  selectedCoordinates?: { lat: number; lng: number } | null;
  notifications?: any[];
  className?: string;
  enableLineDrawing?: boolean;
  roadLines?: Array<{ id: string; coordinates: [number, number][]; color?: string; description?: string }>;
  onLineComplete?: (coordinates: [number, number][]) => void;
  enableManualMarkers?: boolean;
  manualMarkers?: Array<{ id: string; coordinates: [number, number]; description: string; icon?: string }>;
  onMarkerAdd?: (marker: { coordinates: [number, number]; type: string; description?: string }) => void;
  onMarkerRemove?: (markerId: string) => void;
  enableJsonExport?: boolean;
  enableFullInteractivity?: boolean;
}

// Component voor map clicks
function MapClickHandler({ 
  onMapClick, 
  isPlacingMarker, 
  selectedMarkerType, 
  onMarkerAdd,
  onZoomChange
}: { 
  onMapClick?: (coords: { lat: number; lng: number }) => void;
  isPlacingMarker?: boolean;
  selectedMarkerType?: string;
  onMarkerAdd?: (marker: { coordinates: [number, number]; type: string; description?: string }) => void;
  onZoomChange?: (zoom: number) => void;
}) {
  const map = useMap();

  useMapEvents({
    click(e: any) {
      // Prevent event bubbling
      e.originalEvent?.preventDefault();
      e.originalEvent?.stopPropagation();
      
      if (isPlacingMarker && onMarkerAdd && selectedMarkerType) {
        console.log('Placing marker at:', e.latlng.lat, e.latlng.lng, 'type:', selectedMarkerType);
        onMarkerAdd({
          coordinates: [e.latlng.lat, e.latlng.lng],
          type: selectedMarkerType,
          description: MARKER_TYPES[selectedMarkerType as keyof typeof MARKER_TYPES]?.name || 'Marker'
        });
      } else if (onMapClick && !isPlacingMarker) {
        onMapClick({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    },
    zoomend() {
      const zoom = map.getZoom();
      if (onZoomChange) {
        onZoomChange(zoom);
      }
    }
  });

  return null;
}

// Component voor lijn tekenen
function LineDrawer({ 
  isDrawing, 
  onLineComplete,
  onUndoLastPoint,
  currentLinePoints,
  setCurrentLinePoints
}: { 
  isDrawing: boolean; 
  onLineComplete?: (coordinates: [number, number][]) => void;
  onUndoLastPoint?: () => void;
  currentLinePoints: [number, number][];
  setCurrentLinePoints: React.Dispatch<React.SetStateAction<[number, number][]>>;
}) {
  const map = useMap();

  useMapEvents({
    click(e: any) {
      if (isDrawing) {
        const newPoint: [number, number] = [e.latlng.lat, e.latlng.lng];
        setCurrentLinePoints(prev => [...prev, newPoint]);
      }
    },
    dblclick(e: any) {
      if (isDrawing && currentLinePoints.length > 1) {
        onLineComplete?.(currentLinePoints);
        setCurrentLinePoints([]);
      }
    },
    keydown(e: any) {
      // Undo laatste punt met Ctrl+Z of Backspace
      if (isDrawing && (e.originalEvent.key === 'Backspace' || (e.originalEvent.ctrlKey && e.originalEvent.key === 'z'))) {
        if (currentLinePoints.length > 0) {
          setCurrentLinePoints(prev => prev.slice(0, -1));
        }
      }
    }
  });

  // Handle undo from parent
  const handleUndo = () => {
    if (currentLinePoints.length > 0) {
      setCurrentLinePoints(prev => prev.slice(0, -1));
    }
  };

  // Expose undo function to parent
  React.useEffect(() => {
    (window as any).lineDrawerUndo = handleUndo;
  }, [currentLinePoints]);

  return currentLinePoints.length > 0 ? (
    <Polyline 
      positions={currentLinePoints} 
      color="#ef4444" 
      weight={4}
      opacity={0.7}
      dashArray="10, 10"
    />
  ) : null;
}

export default function MapComponent({ 
  onMapClick, 
  selectedCoordinates, 
  notifications,
  className = "w-full h-full",
  enableLineDrawing = false,
  roadLines = [],
  onLineComplete,
  enableManualMarkers = false,
  manualMarkers = [],
  onMarkerAdd,
  onMarkerRemove,
  enableJsonExport = false,
  enableFullInteractivity = false
}: MapComponentProps) {
  const mapRef = useRef<any>(null);
  const [isDrawingLine, setIsDrawingLine] = useState(false);
  const [isPlacingMarker, setIsPlacingMarker] = useState(false);
  const [selectedMarkerType, setSelectedMarkerType] = useState<string>('prohibition_start');
  const [currentZoom, setCurrentZoom] = useState(13);
  const [currentLinePoints, setCurrentLinePoints] = useState<[number, number][]>([]);

  // Fetch notifications for map markers if not provided
  const { data: mapNotifications } = useQuery<Notification[]>({
    queryKey: ["/api/notifications"],
    enabled: !notifications,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  // Memoize calculations to prevent unnecessary re-renders
  const displayNotifications = useMemo(() => {
    return notifications || mapNotifications || [];
  }, [notifications, mapNotifications]);

  // Filter notifications with valid coordinates
  const validNotifications = useMemo(() => {
    const filtered = displayNotifications.filter(n => {
      if (!n) return false;

      const lat = typeof n.latitude === 'string' ? parseFloat(n.latitude) : n.latitude;
      const lng = typeof n.longitude === 'string' ? parseFloat(n.longitude) : n.longitude;

      const hasValidCoords = lat && lng && 
        !isNaN(lat) && !isNaN(lng) && 
        lat !== 0 && lng !== 0;

      return hasValidCoords;
    });

    return filtered;
  }, [displayNotifications]);

  // Calculate map center based on available data
  const mapCenter = useMemo((): [number, number] => {
    // If there are selected coordinates, use those
    if (selectedCoordinates) {
      return [selectedCoordinates.lat, selectedCoordinates.lng];
    }

    // If there are valid notifications with coordinates, center on the first one
    if (validNotifications.length > 0) {
      const firstNotification = validNotifications[0];
      const lat = typeof firstNotification.latitude === 'string' ? 
        parseFloat(firstNotification.latitude) : firstNotification.latitude;
      const lng = typeof firstNotification.longitude === 'string' ? 
        parseFloat(firstNotification.longitude) : firstNotification.longitude;

      if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) {
        return [lat, lng];
      }
    }

    // Always default to Gooi en Vecht region center (Hilversum area)
    return [52.2213, 5.1756];
  }, [selectedCoordinates, validNotifications]);

  const allNotifications = validNotifications;

  const handleExportMap = async () => {
    try {
      // Use html2canvas for map export
      const { default: html2canvas } = await import('html2canvas');
      const mapElement = document.querySelector('.leaflet-container') as HTMLElement;

      if (!mapElement) return;

      const canvas = await html2canvas(mapElement, {
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#f8f9fa'
      });

      // Add title and legend to exported image
      const finalCanvas = document.createElement('canvas');
      const ctx = finalCanvas.getContext('2d');
      if (!ctx) return;

      finalCanvas.width = canvas.width;
      finalCanvas.height = canvas.height + 100; // Extra space for title

      // White background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);

      // Draw map
      ctx.drawImage(canvas, 0, 80);

      // Add title
      ctx.fillStyle = '#1f2937';
      ctx.font = 'bold 24px Arial';
      ctx.fillText('Wegwerkzaamheden Kaart', 20, 40);

      // Add date
      ctx.font = '14px Arial';
      ctx.fillStyle = '#6b7280';
      ctx.fillText(`Gegenereerd: ${new Date().toLocaleDateString('nl-NL')}`, 20, 65);

      // Export
      finalCanvas.toBlob((blob) => {
        if (blob) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `wegwerkzaamheden-kaart-${new Date().toISOString().split('T')[0]}.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }
      });
    } catch (error) {
      console.error('Export failed:', error);
    }
  };

  return (
    <div className={className}>
      <div className="relative w-full h-full rounded-lg overflow-hidden">
        <MapContainer
          center={mapCenter}
          zoom={selectedCoordinates ? 16 : validNotifications.length > 0 ? 15 : 11}
          scrollWheelZoom={enableFullInteractivity}
          doubleClickZoom={enableFullInteractivity}
          touchZoom={enableFullInteractivity}
          dragging={enableFullInteractivity}
          zoomControl={enableFullInteractivity}
          className="w-full h-full z-0"
          ref={mapRef}
          data-testid="map-container"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {/* Map click handler */}
          <MapClickHandler 
            onMapClick={onMapClick}
            isPlacingMarker={isPlacingMarker}
            selectedMarkerType={selectedMarkerType}
            onMarkerAdd={(marker) => {
              console.log('MapClickHandler calling onMarkerAdd with:', marker);
              if (onMarkerAdd) {
                onMarkerAdd(marker);
                // Auto-disable placement mode after adding a marker
                setIsPlacingMarker(false);
              }
            }}
            onZoomChange={setCurrentZoom}
          />

          {/* Line drawer */}
          {enableLineDrawing && (
            <LineDrawer 
              isDrawing={isDrawingLine} 
              onLineComplete={(coords) => {
                setIsDrawingLine(false);
                setCurrentLinePoints([]);
                onLineComplete?.(coords);
              }}
              onUndoLastPoint={() => {
                setCurrentLinePoints(prev => prev.slice(0, -1));
              }}
              currentLinePoints={currentLinePoints}
              setCurrentLinePoints={setCurrentLinePoints}
            />
          )}

          {/* Existing road lines */}
          {roadLines.map((line, index) => (
            <Polyline
              key={line.id || index}
              positions={line.coordinates}
              color={line.color || '#2563eb'}
              weight={4}
              opacity={0.8}
            >
              {line.description && (
                <Popup>
                  <div className="p-2">
                    <h3 className="font-semibold text-sm">Wegwerkzaamheden Route</h3>
                    <p className="text-xs text-gray-600 mt-1">{line.description}</p>
                  </div>
                </Popup>
              )}
            </Polyline>
          ))}

          {/* Notification markers */}
          {allNotifications.map((notification: any, index: number) => {
            if (!notification.latitude || !notification.longitude) {
              return null;
            }

            const lat = typeof notification.latitude === 'string' ? parseFloat(notification.latitude) : notification.latitude;
            const lng = typeof notification.longitude === 'string' ? parseFloat(notification.longitude) : notification.longitude;

            if (isNaN(lat) || isNaN(lng) || lat === 0 || lng === 0) {
              return null;
            }

            return (
              <Marker
                key={notification.id || index}
                position={[lat, lng]}
                icon={createCustomIcon(notification.status || 'active', true, currentZoom)}
                draggable={!!onMapClick}
                eventHandlers={onMapClick ? {
                  dragend: (e: any) => {
                    const marker = e.target;
                    const position = marker.getLatLng();
                    onMapClick({ lat: position.lat, lng: position.lng });
                  }
                } : {}}
                data-testid={`map-marker-${notification.id}`}
              >
                <Popup>
                  <div className="p-2">
                    <h3 className="font-semibold text-sm">{notification.title}</h3>
                    <p className="text-xs text-gray-600 mt-1">{notification.location}</p>
                    <p className="text-xs text-gray-500 mt-1">Status: {notification.status}</p>
                    {notification.startDate && (
                      <p className="text-xs text-gray-500">
                        Start: {new Date(notification.startDate).toLocaleDateString('nl-NL')}
                      </p>
                    )}
                    <p className="text-xs text-gray-400">
                      Coördinaten: {lat.toFixed(6)}, {lng.toFixed(6)}
                    </p>
                    {onMapClick && (
                      <p className="text-xs text-green-600 mt-1">
                        <i className="fas fa-arrows-alt mr-1"></i>
                        Sleep om te verplaatsen
                      </p>
                    )}
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {/* Manual markers */}
          {manualMarkers.map((marker) => (
            <Marker
              key={marker.id}
              position={marker.coordinates}
              icon={createManualMarkerIcon(marker.type || marker.icon || 'info', currentZoom)}
              draggable={true}
              eventHandlers={{
                dragend: (e: any) => {
                  const position = e.target.getLatLng();
                  // Update marker position if callback provided
                  // Manual marker moved to new position
                },
                contextmenu: () => {
                  // Right-click to remove marker
                  if (onMarkerRemove) {
                    onMarkerRemove(marker.id);
                  }
                }
              }}
            >
              <Popup>
                <div className="p-2">
                  <h3 className="font-semibold text-sm">{marker.description}</h3>
                  <p className="text-xs text-gray-600 mt-1">
                    Type: {MARKER_TYPES[(marker.type || marker.icon) as keyof typeof MARKER_TYPES]?.name || (marker.type || marker.icon)}
                  </p>
                  <p className="text-xs text-gray-400">
                    Coördinaten: {marker.coordinates[0].toFixed(6)}, {marker.coordinates[1].toFixed(6)}
                  </p>
                  <div className="mt-2 text-xs">
                    <p className="text-green-600">
                      <i className="fas fa-arrows-alt mr-1"></i>
                      Sleep om te verplaatsen
                    </p>
                    <p className="text-red-600">
                      <i className="fas fa-trash mr-1"></i>
                      Rechter klik om te verwijderen
                    </p>
                  </div>
                </div>
              </Popup>
            </Marker>
          ))}

          {/* Selected coordinates marker */}
          {selectedCoordinates && (
            <Marker
              position={[selectedCoordinates.lat, selectedCoordinates.lng]}
              icon={(() => {
                const baseSize = 32;
                const minSize = 20;
                const maxSize = 48;
                const scaleFactor = Math.max(0.3, Math.min(0.9, (currentZoom - 6) / 12 + 0.3));
                const scaledSize = Math.max(minSize, Math.min(maxSize, Math.round(baseSize * scaleFactor)));
                const fontSize = Math.max(8, Math.min(16, Math.round(12 * scaleFactor)));

                return L.divIcon({
                  html: `<div style="
                    width: ${scaledSize}px; 
                    height: ${scaledSize}px; 
                    background-color: #10b981; 
                    border: 3px solid white; 
                    border-radius: 8px; 
                    box-shadow: 0 3px 8px rgba(0,0,0,0.4);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: white;
                    font-size: ${fontSize}px;
                    font-weight: bold;
                    animation: pulse 2s infinite;
                    cursor: move;
                    transition: all 0.2s ease;
                  ">🚧</div>`,
                  className: 'selected-construction-marker',
                  iconSize: [scaledSize, scaledSize],
                  iconAnchor: [scaledSize/2, scaledSize/2]
                });
              })()}
              draggable={true}
              eventHandlers={{
                dragend: (e: any) => {
                  const marker = e.target;
                  const position = marker.getLatLng();
                  if (onMapClick) {
                    onMapClick({ lat: position.lat, lng: position.lng });
                  }
                }
              }}
              data-testid="selected-location-marker"
            >
              <Popup>
                <div className="p-2">
                  <h3 className="font-semibold text-sm">Geselecteerde locatie</h3>
                  <p className="text-xs text-gray-600">
                    {selectedCoordinates.lat.toFixed(6)}, {selectedCoordinates.lng.toFixed(6)}
                  </p>
                  <p className="text-xs text-green-600 mt-1">
                    <i className="fas fa-arrows-alt mr-1"></i>
                    Sleep om te verplaatsen
                  </p>
                </div>
              </Popup>
            </Marker>
          )}
        </MapContainer>

        {/* Map controls */}
        <div className="absolute top-4 right-4 bg-white rounded-lg shadow-lg z-[1000]">
          <div className="flex flex-col">
            {enableLineDrawing && (
              <>
                <button 
                  className={`p-2 hover:bg-gray-100 border-b ${isDrawingLine ? 'bg-blue-100 text-blue-600' : ''}`}
                  onClick={() => {
                    setIsDrawingLine(!isDrawingLine);
                    if (!isDrawingLine) {
                      setCurrentLinePoints([]);
                    }
                  }}
                  title={isDrawingLine ? "Stop met tekenen" : "Lijn tekenen"}
                  data-testid="button-draw-line"
                >
                  <i className={`fas ${isDrawingLine ? 'fa-stop' : 'fa-pencil-alt'} text-gray-600`}></i>
                </button>
                {isDrawingLine && (
                  <button 
                    className={`p-2 hover:bg-gray-100 border-b ${currentLinePoints.length === 0 ? 'opacity-50 cursor-not-allowed' : 'bg-orange-50 text-orange-600'}`}
                    onClick={() => {
                      if (currentLinePoints.length > 0 && (window as any).lineDrawerUndo) {
                        (window as any).lineDrawerUndo();
                      }
                    }}
                    title={`Laatste punt ongedaan maken (${currentLinePoints.length} punten)`}
                    data-testid="button-undo-point"
                    disabled={currentLinePoints.length === 0}
                  >
                    <i className={`fas fa-undo ${currentLinePoints.length === 0 ? 'text-gray-400' : 'text-orange-600'}`}></i>
                  </button>
                )}
              </>
            )}
            {enableManualMarkers && (
              <>
                <button 
                  className={`p-2 hover:bg-gray-100 border-b ${isPlacingMarker ? 'bg-green-100 text-green-600' : ''}`}
                  onClick={() => setIsPlacingMarker(!isPlacingMarker)}
                  title={isPlacingMarker ? "Stop met plaatsen" : "Marker plaatsen"}
                  data-testid="button-place-marker"
                >
                  <i className={`fas ${isPlacingMarker ? 'fa-stop' : 'fa-map-marker-alt'} text-gray-600`}></i>
                </button>
                {isPlacingMarker && (
                  <div className="p-2 border-b bg-gray-50">
                    <select 
                      value={selectedMarkerType}
                      onChange={(e) => setSelectedMarkerType(e.target.value)}
                      className="text-xs w-24 p-1 border rounded"
                      title="Marker type"
                    >
                      {Object.entries(MARKER_TYPES).map(([key, type]) => (
                        <option key={key} value={key}>
                          {type.icon} {type.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </>
            )}
            <button 
              className="p-2 hover:bg-gray-100 border-b"
              onClick={handleExportMap}
              title="Kaart exporteren als PNG"
              data-testid="button-export-map"
            >
              <i className="fas fa-download text-gray-600"></i>
            </button>

          </div>
        </div>

        {/* Click instruction for interactive mode */}
        {onMapClick && !isDrawingLine && !isPlacingMarker && (
          <div className="absolute bottom-2 left-2 text-xs text-gray-600 bg-white/90 px-3 py-2 rounded-lg shadow z-[1000]">
            <i className="fas fa-mouse-pointer mr-1"></i>
            Klik om werklocatie aan te passen of sleep het 🚧 icoon
          </div>
        )}

        {/* Manual marker placing instructions */}
        {isPlacingMarker && (
          <div className="absolute bottom-2 left-2 text-xs text-gray-600 bg-green-50 px-3 py-2 rounded-lg shadow z-[1000] border border-green-200">
            <i className="fas fa-map-marker-alt mr-1 text-green-600"></i>
            Klik om {MARKER_TYPES[selectedMarkerType as keyof typeof MARKER_TYPES]?.name || 'marker'} te plaatsen
          </div>
        )}

        {/* Line drawing instructions */}
        {isDrawingLine && (
          <div className="absolute bottom-2 left-2 text-xs text-gray-600 bg-blue-50 px-3 py-2 rounded-lg shadow z-[1000] border border-blue-200">
            <div className="flex flex-col space-y-1">
              <div>
                <i className="fas fa-pencil-alt mr-1 text-blue-600"></i>
                Klik om punten toe te voegen, dubbelklik om te voltooien
              </div>
              <div>
                <i className="fas fa-undo mr-1 text-orange-600"></i>
                Ctrl+Z of Backspace om laatste punt ongedaan te maken
              </div>
              {currentLinePoints.length > 0 && (
                <div className="text-blue-700 font-medium">
                  <i className="fas fa-map-marker-alt mr-1"></i>
                  {currentLinePoints.length} punten geplaatst
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Pulse animation styles */}
      <style dangerouslySetInnerHTML={{
        __html: `
          @keyframes pulse {
            0%, 100% { opacity: 1; transform: scale(1); }
            50% { opacity: 0.5; transform: scale(1.1); }
          }
        `
      }} />
    </div>
  );
}