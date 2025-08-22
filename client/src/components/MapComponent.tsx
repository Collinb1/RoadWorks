import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MapContainer, TileLayer, Marker, Popup, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix for default markers
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjQiIGhlaWdodD0iMjQiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTEyIDJDOC4xMyAwIDUgNS4xMyA1IDlDNSAxNC4yNSAxMiAyMiAxMiAyMkMxMiAyMiAxOSAxNC4yNSAxOSA5QzE5IDUuMTMgMTUuODcgMiAxMiAyWk0xMiAxMS41QzEwLjYyIDExLjUgOS41IDEwLjM4IDkuNSA5QzkuNSA3LjYyIDEwLjYyIDYuNSAxMiA2LjVDMTMuMzggNi41IDE0LjUgNy42MiAxNC41IDlDMTQuNSAxMC4zOCAxMy4zOCAxMS41IDEyIDExLjVaIiBmaWxsPSIjRUY0NDQ0Ii8+Cjwvc3ZnPgo=',
  iconUrl: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjQiIGhlaWdodD0iMjQiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTEyIDJDOC4xMyAwIDUgNS4xMyA1IDlDNSAxNC4yNSAxMiAyMiAxMiAyMkMxMiAyMiAxOSAxNC4yNSAxOSA5QzE5IDUuMTMgMTUuODcgMiAxMiAyWk0xMiAxMS41QzEwLjYyIDExLjUgOS41IDEwLjM4IDkuNSA5QzkuNSA3LjYyIDEwLjYyIDYuNSAxMiA2LjVDMTMuMzggNi41IDE0LjUgNy42MiAxNC41IDlDMTQuNSAxMC4zOCAxMy4zOCAxMS41IDEyIDExLjVaIiBmaWxsPSIjMzMzIi8+Cjwvc3ZnPgo=',
  shadowUrl: '',
});

// Custom markers voor verschillende statussen
const createCustomIcon = (status: string) => {
  const colors = {
    'active': '#ef4444',
    'planned': '#3b82f6',
    'review': '#f59e0b',
    'default': '#6b7280'
  };

  const color = colors[status as keyof typeof colors] || colors.default;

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

interface MapComponentProps {
  onMapClick?: (coordinates: { lat: number; lng: number }) => void;
  selectedCoordinates?: { lat: number; lng: number } | null;
  notifications?: any[];
  className?: string;
}

// Component voor map clicks
function MapClickHandler({ onMapClick }: { onMapClick?: (coords: { lat: number; lng: number }) => void }) {
  useMapEvents({
    click(e: any) {
      if (onMapClick) {
        onMapClick({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    },
  });
  return null;
}

export default function MapComponent({ 
  onMapClick, 
  selectedCoordinates, 
  notifications,
  className = "w-full h-full"
}: MapComponentProps) {
  const mapRef = useRef<L.Map | null>(null);
  const [mapCenter] = useState<[number, number]>([52.3676, 4.9041]); // Amsterdam center

  // Fetch notifications for map markers if not provided
  const { data: mapNotifications } = useQuery({
    queryKey: ["/api/notifications"],
    enabled: !notifications,
  });

  const displayNotifications = notifications || mapNotifications || [];

  const handleExportMap = async () => {
    if (!mapRef.current) return;

    try {
      // Use html2canvas for map export
      const { default: html2canvas } = await import('html2canvas');
      const mapElement = mapRef.current.getContainer();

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
          zoom={11}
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
          <MapClickHandler onMapClick={onMapClick} />

          {/* Notification markers */}
          {displayNotifications && displayNotifications.map((notification: any, index: number) => {
            if (!notification.latitude || !notification.longitude) return null;

            const lat = parseFloat(notification.latitude);
            const lng = parseFloat(notification.longitude);

            if (isNaN(lat) || isNaN(lng)) return null;

            return (
              <Marker
                key={notification.id || index}
                position={[lat, lng]}
                icon={createCustomIcon(notification.status)}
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
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {/* Selected coordinates marker */}
          {selectedCoordinates && (
            <Marker
              position={[selectedCoordinates.lat, selectedCoordinates.lng]}
              icon={L.divIcon({
                html: `<div style="
                  width: 16px; 
                  height: 16px; 
                  background-color: #10b981; 
                  border: 2px solid white; 
                  border-radius: 50%; 
                  box-shadow: 0 2px 4px rgba(0,0,0,0.3);
                  animation: pulse 2s infinite;
                "></div>`,
                className: 'selected-marker',
                iconSize: [16, 16],
                iconAnchor: [8, 8]
              })}
              data-testid="selected-location-marker"
            >
              <Popup>
                <div className="p-2">
                  <h3 className="font-semibold text-sm">Geselecteerde locatie</h3>
                  <p className="text-xs text-gray-600">
                    {selectedCoordinates.lat.toFixed(6)}, {selectedCoordinates.lng.toFixed(6)}
                  </p>
                </div>
              </Popup>
            </Marker>
          )}
        </MapContainer>

        {/* Map controls */}
        <div className="absolute top-4 right-4 bg-white rounded-lg shadow-lg z-[1000]">
          <div className="flex flex-col">
            <button 
              className="p-2 hover:bg-gray-100"
              onClick={handleExportMap}
              title="Kaart exporteren"
              data-testid="button-export-map"
            >
              <i className="fas fa-download text-gray-600"></i>
            </button>
          </div>
        </div>

        {/* Click instruction for interactive mode */}
        {onMapClick && (
          <div className="absolute bottom-2 left-2 text-xs text-gray-600 bg-white/90 px-3 py-2 rounded-lg shadow z-[1000]">
            <i className="fas fa-mouse-pointer mr-1"></i>
            Klik om locatie te selecteren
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