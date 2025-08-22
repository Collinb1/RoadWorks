import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";

// Simple map interface for location selection and display
// In a real implementation, you would use react-leaflet or similar
interface MapComponentProps {
  onMapClick?: (coordinates: { lat: number; lng: number }) => void;
  selectedCoordinates?: { lat: number; lng: number } | null;
  notifications?: any[];
  className?: string;
}

export default function MapComponent({ 
  onMapClick, 
  selectedCoordinates, 
  notifications,
  className = "w-full h-full"
}: MapComponentProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const [mapCenter] = useState({ lat: 52.3676, lng: 4.9041 }); // Amsterdam center
  const [isMapLoaded, setIsMapLoaded] = useState(false);

  // Fetch notifications for map markers if not provided
  const { data: mapNotifications } = useQuery({
    queryKey: ["/api/notifications"],
    enabled: !notifications,
  });

  const displayNotifications = notifications || mapNotifications || [];

  useEffect(() => {
    // Simulate map loading
    const timer = setTimeout(() => {
      setIsMapLoaded(true);
    }, 500);

    return () => clearTimeout(timer);
  }, []);

  const handleMapClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!onMapClick) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    
    // Convert pixel coordinates to approximate lat/lng (simplified)
    // In a real implementation, this would use proper map projection
    const lat = mapCenter.lat + (0.5 - y / rect.height) * 0.1;
    const lng = mapCenter.lng + (x / rect.width - 0.5) * 0.1;
    
    onMapClick({ lat, lng });
  };

  const getMarkerPosition = (notification: any) => {
    if (notification.latitude && notification.longitude) {
      const lat = parseFloat(notification.latitude);
      const lng = parseFloat(notification.longitude);
      
      if (!mapRef.current) return null;
      
      // Convert lat/lng to pixel position (simplified)
      const rect = mapRef.current.getBoundingClientRect();
      if (!rect) return null;
      
      const x = ((lng - mapCenter.lng) / 0.1 + 0.5) * rect.width;
      const y = (0.5 - (lat - mapCenter.lat) / 0.1) * rect.height;
      
      // Ensure coordinates are within bounds
      if (x >= 0 && x <= rect.width && y >= 0 && y <= rect.height) {
        return { x, y };
      }
    }
    return null;
  };

  const getMarkerColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-red-500';
      case 'planned': return 'bg-blue-500';
      case 'review': return 'bg-orange-500';
      default: return 'bg-gray-500';
    }
  };

  const handleExportMap = () => {
    if (!mapRef.current) return;
    
    // Create a canvas to capture the map
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = mapRef.current.getBoundingClientRect();
    canvas.width = Math.max(800, rect.width);
    canvas.height = Math.max(600, rect.height);

    // Draw map background with gradient
    const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, '#dbeafe');
    gradient.addColorStop(1, '#dcfce7');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw grid pattern
    ctx.strokeStyle = 'rgba(0,0,0,0.1)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= canvas.width; x += 20) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y <= canvas.height; y += 20) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Add title
    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 24px Arial';
    ctx.fillText('Wegwerkzaamheden Kaart', 30, 40);

    // Add current date
    ctx.font = '14px Arial';
    ctx.fillStyle = '#6b7280';
    ctx.fillText(`Gegenereerd: ${new Date().toLocaleDateString('nl-NL')}`, 30, 70);

    // Add legend
    ctx.font = '12px Arial';
    ctx.fillStyle = '#374151';
    ctx.fillText('Legenda:', canvas.width - 200, 40);
    
    // Active marker
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(canvas.width - 180, 60, 6, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#374151';
    ctx.fillText('Actief', canvas.width - 160, 65);
    
    // Planned marker
    ctx.fillStyle = '#3b82f6';
    ctx.beginPath();
    ctx.arc(canvas.width - 180, 80, 6, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#374151';
    ctx.fillText('Gepland', canvas.width - 160, 85);

    // Draw notification markers
    displayNotifications.forEach((notification: any, index: number) => {
      const position = getMarkerPosition(notification);
      if (position && position.x >= 0 && position.y >= 0) {
        // Scale position to canvas size
        const scaledX = (position.x / rect.width) * canvas.width;
        const scaledY = (position.y / rect.height) * canvas.height;
        
        ctx.fillStyle = notification.status === 'active' ? '#ef4444' : '#3b82f6';
        ctx.beginPath();
        ctx.arc(scaledX, scaledY, 8, 0, 2 * Math.PI);
        ctx.fill();
        
        // Add white border
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        // Add number label
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px Arial';
        ctx.textAlign = 'center';
        ctx.fillText((index + 1).toString(), scaledX, scaledY + 3);
        ctx.textAlign = 'left';
      }
    });

    // Add Amsterdam center reference
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2, 4, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#374151';
    ctx.font = '10px Arial';
    ctx.fillText('Amsterdam', canvas.width / 2 + 10, canvas.height / 2 + 3);

    // Export as image
    canvas.toBlob((blob) => {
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
  };

  return (
    <div className={className}>
      <div 
        ref={mapRef}
        className="relative w-full h-full bg-gray-200 rounded-lg overflow-hidden cursor-pointer"
        onClick={handleMapClick}
        data-testid="map-container"
      >
        {/* Map background - using a subtle pattern to simulate map tiles */}
        <div className="absolute inset-0">
          <div className="w-full h-full bg-gradient-to-br from-blue-100 to-green-100 opacity-30"></div>
          {/* Grid pattern to simulate map */}
          <div 
            className="absolute inset-0 opacity-10"
            style={{
              backgroundImage: `
                linear-gradient(rgba(0,0,0,0.1) 1px, transparent 1px),
                linear-gradient(90deg, rgba(0,0,0,0.1) 1px, transparent 1px)
              `,
              backgroundSize: '20px 20px'
            }}
          ></div>
        </div>

        {/* Loading overlay */}
        {!isMapLoaded && (
          <div className="absolute inset-0 bg-white/90 flex items-center justify-center backdrop-blur-sm">
            <div className="text-center bg-white p-6 rounded-lg shadow-lg">
              <i className="fas fa-map text-3xl text-primary mb-3"></i>
              <div className="text-lg font-medium text-gray-900 mb-2">Kaart laden...</div>
              <div className="text-sm text-gray-600">Een moment geduld</div>
              <div className="mt-3">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary mx-auto"></div>
              </div>
            </div>
          </div>
        )}

        {/* Map overlay with blue tint */}
        <div className="absolute inset-0 bg-primary/20"></div>

        {/* Notification markers */}
        {isMapLoaded && displayNotifications.map((notification: any, index: number) => {
          const position = getMarkerPosition(notification);
          if (!position) return null;

          return (
            <div
              key={notification.id || index}
              className={`absolute w-3 h-3 rounded-full border-2 border-white shadow-lg transform -translate-x-1/2 -translate-y-1/2 ${getMarkerColor(notification.status)} ${
                notification.status === 'active' ? 'animate-pulse' : ''
              }`}
              style={{
                left: `${Math.max(0, Math.min(100, (position.x / (mapRef.current?.clientWidth || 1)) * 100))}%`,
                top: `${Math.max(0, Math.min(100, (position.y / (mapRef.current?.clientHeight || 1)) * 100))}%`
              }}
              title={`${notification.title} - ${notification.location}`}
              data-testid={`map-marker-${notification.id}`}
            ></div>
          );
        })}

        {/* Selected coordinates marker */}
        {isMapLoaded && selectedCoordinates && (
          <div
            className="absolute w-4 h-4 bg-green-500 border-2 border-white rounded-full shadow-lg transform -translate-x-1/2 -translate-y-1/2 animate-pulse"
            style={{
              left: `${((selectedCoordinates.lng - mapCenter.lng) / 0.1 + 0.5) * 100}%`,
              top: `${(0.5 - (selectedCoordinates.lat - mapCenter.lat) / 0.1) * 100}%`
            }}
            data-testid="selected-location-marker"
          ></div>
        )}

        {/* Map controls */}
        <div className="absolute top-4 right-4 bg-white rounded-lg shadow-lg">
          <div className="flex flex-col">
            <button 
              className="p-2 hover:bg-gray-100 border-b"
              data-testid="button-zoom-in"
            >
              <i className="fas fa-plus text-gray-600"></i>
            </button>
            <button 
              className="p-2 hover:bg-gray-100 border-b"
              data-testid="button-zoom-out"
            >
              <i className="fas fa-minus text-gray-600"></i>
            </button>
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

        {/* Map attribution */}
        <div className="absolute bottom-2 right-2 text-xs text-gray-500 bg-white/80 px-2 py-1 rounded">
          Interactieve kaart
        </div>

        {/* Click instruction for interactive mode */}
        {onMapClick && (
          <div className="absolute bottom-2 left-2 text-xs text-gray-600 bg-white/90 px-3 py-2 rounded-lg shadow">
            <i className="fas fa-mouse-pointer mr-1"></i>
            Klik om locatie te selecteren
          </div>
        )}
      </div>
    </div>
  );
}
