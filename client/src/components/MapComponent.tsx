import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Notification } from "@shared/schema";

// Fix for default markers
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjQiIGhlaWdodD0iMjQiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTEyIDJDOC4xMyAwIDUgNS4xMyA1IDlDNSAxNC4yNSAxMiAyMiAxMiAyMkMxMiAyMiAxOSAxNC4yNSAxOSA5QzE5IDUuMTMgMTUuODcgMiAxMiAyWk0xMiAxMS41QzEwLjYyIDExLjUgOS41IDEwLjM4IDkuNSA5QzkuNSA3LjYyIDEwLjYyIDYuNSAxMiA2LjVDMTMuMzggNi41IDE0LjUgNy42MiAxNC41IDlDMTQuNSAxMC4zOCAxMy4zOCAxMS41IDEyIDExLjVaIiBmaWxsPSIjRUY0NDQ0Ii8+Cjwvc3ZnPgo=',
  iconUrl: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjQiIGhlaWdodD0iMjQiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTEyIDJDOC4xMyAwIDUgNS4xMyA1IDlDNSAxNC4yNSAxMiAyMiAxMiAyMkMxMiAyMiAxOSAxNC4yNSAxOSA5QzE5IDUuMTMgMTUuODcgMiAxMiAyWk0xMiAxMS41QzEwLjYyIDExLjUgOS41IDEwLjM4IDkuNSA5QzkuNSA3LjYyIDEwLjYyIDYuNSAxMiA2LjVDMTMuMzggNi41IDE0LjUgNy42MiAxNC41IDlDMTQuNSAxMC4zOCAxMy4zOCAxMS41IDEyIDExLjVaIiBmaWxsPSIjMzMzIi8+Cjwvc3ZnPgo=',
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
const createCustomIcon = (status: string, isConstructionSite: boolean = false) => {
  const colors = {
    'active': '#ef4444',
    'planned': '#3b82f6',
    'review': '#f59e0b',
    'default': '#6b7280'
  };

  const color = colors[status as keyof typeof colors] || colors.default;

  // Wegwerk hekje icoon voor werkzaamheden
  if (isConstructionSite) {
    return L.divIcon({
      html: `<div style="
        width: 28px; 
        height: 28px; 
        background-color: ${color}; 
        border: 2px solid white; 
        border-radius: 6px; 
        box-shadow: 0 2px 6px rgba(0,0,0,0.4);
        display: flex;
        align-items: center;
        justify-content: center;
        color: white;
        font-size: 14px;
        font-weight: bold;
        cursor: move;
        ${status === 'active' ? 'animation: pulse 2s infinite;' : ''}
      ">🚧</div>`,
      className: 'construction-marker',
      iconSize: [28, 28],
      iconAnchor: [14, 14]
    });
  }

  return L.divIcon({
    html: `<div style="
      width: 20px; 
      height: 20px; 
      background-color: ${color}; 
      border: 2px solid white; 
      border-radius: 50%; 
      box-shadow: 0 2px 4px rgba(0,0,0,0.3);
      ${status === 'active' ? 'animation: pulse 2s infinite;' : ''}
    "></div>`,
    className: 'custom-marker',
    iconSize: [20, 20],
    iconAnchor: [10, 10]
  });
};

// Create manual marker icon
const createManualMarkerIcon = (type: string) => {
  const markerType = MARKER_TYPES[type as keyof typeof MARKER_TYPES] || MARKER_TYPES.info;
  
  return L.divIcon({
    html: `<div style="
      width: 32px; 
      height: 32px; 
      background-color: ${markerType.color}; 
      border: 2px solid white; 
      border-radius: 6px; 
      box-shadow: 0 2px 6px rgba(0,0,0,0.4);
      display: flex;
      align-items: center;
      justify-content: center;
      color: white;
      font-size: 16px;
      font-weight: bold;
      cursor: pointer;
    ">${markerType.icon}</div>`,
    className: 'manual-marker',
    iconSize: [32, 32],
    iconAnchor: [16, 16]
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
}

// Component voor map clicks
function MapClickHandler({ 
  onMapClick, 
  isPlacingMarker, 
  selectedMarkerType, 
  onMarkerAdd 
}: { 
  onMapClick?: (coords: { lat: number; lng: number }) => void;
  isPlacingMarker?: boolean;
  selectedMarkerType?: string;
  onMarkerAdd?: (marker: { coordinates: [number, number]; type: string; description?: string }) => void;
}) {
  useMapEvents({
    click(e: any) {
      if (isPlacingMarker && onMarkerAdd && selectedMarkerType) {
        onMarkerAdd({
          coordinates: [e.latlng.lat, e.latlng.lng],
          type: selectedMarkerType,
          description: MARKER_TYPES[selectedMarkerType as keyof typeof MARKER_TYPES]?.name || 'Marker'
        });
      } else if (onMapClick && !isPlacingMarker) {
        onMapClick({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    },
  });
  return null;
}

// Component voor lijn tekenen
function LineDrawer({ 
  isDrawing, 
  onLineComplete 
}: { 
  isDrawing: boolean; 
  onLineComplete?: (coordinates: [number, number][]) => void;
}) {
  const [currentLine, setCurrentLine] = useState<[number, number][]>([]);
  const map = useMap();

  useMapEvents({
    click(e: any) {
      if (isDrawing) {
        const newPoint: [number, number] = [e.latlng.lat, e.latlng.lng];
        setCurrentLine(prev => [...prev, newPoint]);
      }
    },
    dblclick(e: any) {
      if (isDrawing && currentLine.length > 1) {
        onLineComplete?.(currentLine);
        setCurrentLine([]);
      }
    }
  });

  return currentLine.length > 0 ? (
    <Polyline 
      positions={currentLine} 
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
  onMarkerRemove
}: MapComponentProps) {
  const mapRef = useRef<any>(null);
  const [isDrawingLine, setIsDrawingLine] = useState(false);
  const [isPlacingMarker, setIsPlacingMarker] = useState(false);
  const [selectedMarkerType, setSelectedMarkerType] = useState<string>('prohibition_start');

  // Fetch notifications for map markers if not provided
  const { data: mapNotifications } = useQuery<Notification[]>({
    queryKey: ["/api/notifications"],
    enabled: !notifications,
  });

  const displayNotifications = notifications || mapNotifications || [];
  
  console.log(`MapComponent: Total notifications: ${displayNotifications.length}`);
  console.log('MapComponent: Notifications data:', displayNotifications);
  
  // Filter notifications with valid coordinates
  const validNotifications = displayNotifications.filter(n => 
    n.latitude && n.longitude && 
    !isNaN(parseFloat(n.latitude)) && 
    !isNaN(parseFloat(n.longitude))
  );
  
  console.log(`MapComponent: Valid notifications with coordinates: ${validNotifications.length}`);
  
  // Calculate map center based on available data
  const calculateMapCenter = (): [number, number] => {
    // If there are selected coordinates, use those
    if (selectedCoordinates) {
      return [selectedCoordinates.lat, selectedCoordinates.lng];
    }
    
    // Always default to Gooi en Vecht region center (Hilversum area)
    return [52.2213, 5.1756];
  };

  const mapCenter = calculateMapCenter();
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
          zoom={selectedCoordinates ? 15 : 11}
          scrollWheelZoom={true}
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
            onMapClick={isDrawingLine || isPlacingMarker ? undefined : onMapClick}
            isPlacingMarker={isPlacingMarker}
            selectedMarkerType={selectedMarkerType}
            onMarkerAdd={onMarkerAdd}
          />
          
          {/* Line drawer */}
          {enableLineDrawing && (
            <LineDrawer 
              isDrawing={isDrawingLine} 
              onLineComplete={(coords) => {
                setIsDrawingLine(false);
                onLineComplete?.(coords);
              }} 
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
          {allNotifications && allNotifications.map((notification: any, index: number) => {
            console.log(`Processing notification ${index}:`, {
              id: notification.id,
              title: notification.title,
              latitude: notification.latitude,
              longitude: notification.longitude,
              latType: typeof notification.latitude,
              lngType: typeof notification.longitude
            });

            if (!notification.latitude || !notification.longitude) {
              console.warn(`Missing coordinates for notification ${notification.id}:`, { 
                title: notification.title,
                lat: notification.latitude, 
                lng: notification.longitude 
              });
              return null;
            }

            const lat = typeof notification.latitude === 'string' ? parseFloat(notification.latitude) : notification.latitude;
            const lng = typeof notification.longitude === 'string' ? parseFloat(notification.longitude) : notification.longitude;

            if (isNaN(lat) || isNaN(lng) || lat === 0 || lng === 0) {
              console.warn(`Invalid coordinates for notification ${notification.id}:`, { 
                originalLat: notification.latitude, 
                originalLng: notification.longitude,
                parsedLat: lat,
                parsedLng: lng
              });
              return null;
            }

            console.log(`Creating marker for notification ${notification.id} at [${lat}, ${lng}]`);

            return (
              <Marker
                key={notification.id || index}
                position={[lat, lng]}
                icon={createCustomIcon(notification.status || 'active', true)}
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
              icon={createManualMarkerIcon(marker.icon || 'info')}
              draggable={true}
              eventHandlers={{
                dragend: (e: any) => {
                  const position = e.target.getLatLng();
                  // Update marker position if callback provided
                  console.log(`Manual marker ${marker.id} moved to:`, [position.lat, position.lng]);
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
                    Type: {MARKER_TYPES[marker.icon as keyof typeof MARKER_TYPES]?.name || marker.icon}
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
              icon={L.divIcon({
                html: `<div style="
                  width: 32px; 
                  height: 32px; 
                  background-color: #10b981; 
                  border: 3px solid white; 
                  border-radius: 8px; 
                  box-shadow: 0 3px 8px rgba(0,0,0,0.4);
                  display: flex;
                  align-items: center;
                  justify-content: center;
                  color: white;
                  font-size: 16px;
                  font-weight: bold;
                  animation: pulse 2s infinite;
                  cursor: move;
                ">🚧</div>`,
                className: 'selected-construction-marker',
                iconSize: [32, 32],
                iconAnchor: [16, 16]
              })}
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
              <button 
                className={`p-2 hover:bg-gray-100 border-b ${isDrawingLine ? 'bg-blue-100 text-blue-600' : ''}`}
                onClick={() => setIsDrawingLine(!isDrawingLine)}
                title={isDrawingLine ? "Stop met tekenen" : "Lijn tekenen"}
                data-testid="button-draw-line"
              >
                <i className={`fas ${isDrawingLine ? 'fa-stop' : 'fa-pencil-alt'} text-gray-600`}></i>
              </button>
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
            <button 
              className="p-2 hover:bg-gray-100"
              onClick={async () => {
                try {
                  const response = await fetch('/api/feed/map');
                  const mapData = await response.json();
                  
                  // Create downloadable JSON file
                  const dataStr = JSON.stringify(mapData, null, 2);
                  const dataBlob = new Blob([dataStr], { type: 'application/json' });
                  const url = URL.createObjectURL(dataBlob);
                  
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `wegbeheer-kaart-data-${new Date().toISOString().split('T')[0]}.json`;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  URL.revokeObjectURL(url);
                } catch (error) {
                  console.error('JSON export failed:', error);
                }
              }}
              title="Kaartgegevens exporteren als JSON"
              data-testid="button-export-json"
            >
              <i className="fas fa-code text-gray-600"></i>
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
            <i className="fas fa-pencil-alt mr-1 text-blue-600"></i>
            Klik om punten toe te voegen, dubbelklik om te voltooien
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