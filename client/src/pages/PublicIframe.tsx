
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { useMemo, useEffect, useState } from "react";

export default function PublicIframe() {
  const [currentTime, setCurrentTime] = useState(new Date());

  // Track page view
  useEffect(() => {
    fetch('/api/analytics/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        page: 'public-iframe',
        path: window.location.pathname
      })
    }).catch(() => {}); // Ignore errors to not break user experience
  }, []);

  // Update time every minute
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000); // Update every minute

    return () => clearInterval(interval);
  }, []);

  const { data: notifications = [], isLoading, error } = useQuery({
    queryKey: ['/api/public/notifications/narrowcasting'],
    queryFn: async () => {
      const response = await fetch('/api/public/notifications/narrowcasting');
      if (!response.ok) {
        throw new Error('Kon meldingen niet ophalen');
      }
      return response.json();
    },
    staleTime: 2 * 60 * 1000, // 2 minutes
    refetchInterval: 5 * 60 * 1000, // Refresh every 5 minutes
    refetchOnWindowFocus: false,
  });

  // Auto-refresh the page every 30 minutes
  useEffect(() => {
    const interval = setInterval(() => {
      window.location.reload();
    }, 30 * 60 * 1000); // 30 minutes

    return () => clearInterval(interval);
  }, []);

  // Sort notifications: active first, then planned, by start date
  const sortedNotifications = useMemo(() => {
    return [...notifications].sort((a, b) => {
      // Status priority: active first, then planned
      if (a.status !== b.status) {
        if (a.status === 'active') return -1;
        if (b.status === 'active') return 1;
      }
      
      // Then sort by start date (earliest first)
      const dateA = new Date(a.startDate).getTime();
      const dateB = new Date(b.startDate).getTime();
      return dateA - dateB;
    });
  }, [notifications]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-red-500 text-white';
      case 'planned': return 'bg-blue-500 text-white';
      default: return 'bg-gray-400 text-white';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'active': return 'ACTIEF';
      case 'planned': return 'GEPLAND';
      default: return status?.toUpperCase();
    }
  };

  const formatDateRange = (startDate: string, endDate: string) => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const currentYear = new Date().getFullYear();

    const startStr = start.toLocaleDateString('nl-NL', { 
      day: 'numeric', 
      month: 'short',
      year: start.getFullYear() !== currentYear ? 'numeric' : undefined
    });

    const endStr = end.toLocaleDateString('nl-NL', { 
      day: 'numeric', 
      month: 'short',
      year: end.getFullYear() !== currentYear ? 'numeric' : undefined
    });

    return `${startStr} - ${endStr}`;
  };

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="text-center bg-white rounded-lg shadow-sm border p-6 max-w-md">
          <div className="w-12 h-12 bg-orange-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-exclamation-triangle text-xl text-orange-500"></i>
          </div>
          <h1 className="text-lg font-medium mb-2 text-gray-800">Verbindingsfout</h1>
          <p className="text-sm text-gray-600 mb-3">Kan wegwerkzaamheden niet laden</p>
          <p className="text-xs text-gray-500">Automatisch herlaad over enkele minuten</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50" style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
      {/* Compact Header */}
      <div className="bg-white shadow-sm border-b border-gray-200">
        <div className="px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <img 
                src="/IMG_0009_1756028454690.png" 
                alt="RAV FL&GV Logo" 
                className="h-8 w-auto"
              />
              <div>
                <h1 className="text-lg font-semibold text-gray-900">Wegwerkzaamheden</h1>
                <p className="text-sm text-gray-600">Gooi en Vechtstreek</p>
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-gray-500">
                {currentTime.toLocaleDateString('nl-NL', { 
                  weekday: 'short', 
                  day: 'numeric', 
                  month: 'short'
                })}
              </div>
              <div className="text-sm font-medium text-gray-700">
                {currentTime.toLocaleTimeString('nl-NL', { 
                  hour: '2-digit', 
                  minute: '2-digit' 
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <div className="text-center">
              <div className="rounded-full h-8 w-8 border-2 border-blue-300 border-t-blue-600 mx-auto mb-3 animate-spin"></div>
              <p className="text-sm text-gray-600">Wegwerkzaamheden laden...</p>
            </div>
          </div>
        ) : sortedNotifications.length > 0 ? (
          <div className="space-y-3">
            {sortedNotifications.map((notification: any, index: number) => (
              <div 
                key={notification.id} 
                className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden hover:shadow-md transition-shadow cursor-pointer"
                onClick={() => window.open(`/notification/${notification.id}`, '_blank')}
              >
                <div className="p-4">
                  <div className="flex items-start justify-between mb-3">
                    <h3 className="font-medium text-gray-900 text-sm leading-tight pr-3 hover:text-blue-600 transition-colors">
                      {notification.title}
                    </h3>
                    <div className="flex items-center space-x-2">
                      <Badge className={`${getStatusColor(notification.status)} text-xs px-2 py-1 flex-shrink-0`}>
                        {getStatusText(notification.status)}
                      </Badge>
                      <i className="fas fa-external-link-alt text-xs text-gray-400"></i>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs text-gray-600">
                    <div className="flex items-center">
                      <i className="fas fa-map-marker-alt w-3 mr-2 text-gray-400 flex-shrink-0"></i>
                      <span className="truncate">{notification.location}</span>
                    </div>

                    <div className="flex items-center">
                      <i className="fas fa-calendar w-3 mr-2 text-gray-400 flex-shrink-0"></i>
                      <span>{formatDateRange(notification.startDate, notification.endDate)}</span>
                    </div>

                    <div className="flex items-center">
                      <i className="fas fa-tools w-3 mr-2 text-gray-400 flex-shrink-0"></i>
                      <span className="capitalize">{notification.workType}</span>
                    </div>

                    {notification.alternativeRoute && (
                      <div className="mt-3 p-2 rounded bg-green-50 border border-green-100">
                        <div className="flex items-start">
                          <i className="fas fa-route text-green-600 w-3 mr-2 mt-0.5 flex-shrink-0"></i>
                          <div>
                            <div className="font-medium text-xs text-green-700 mb-1">Alternatieve route:</div>
                            <div className="text-xs text-green-600 leading-tight">{notification.alternativeRoute}</div>
                          </div>
                        </div>
                      </div>
                    )}

                    {notification.description && notification.status === 'planned' && (
                      <div className="mt-3 p-2 rounded bg-blue-50 border border-blue-100">
                        <div className="flex items-start">
                          <i className="fas fa-info-circle text-blue-600 w-3 mr-2 mt-0.5 flex-shrink-0"></i>
                          <div className="text-xs text-blue-700 leading-tight">{notification.description}</div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-8">
            <div className="bg-white rounded-lg shadow-sm border p-6 max-w-sm mx-auto">
              <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <i className="fas fa-check text-green-600"></i>
              </div>
              <h3 className="font-medium mb-1 text-gray-900">Geen werkzaamheden</h3>
              <p className="text-sm text-gray-600">Alle wegen zijn vrij berijdbaar</p>
            </div>
          </div>
        )}
      </div>

      {/* Compact Footer */}
      <div className="border-t bg-white mt-6">
        <div className="px-4 py-3">
          <div className="flex justify-between items-center text-xs text-gray-500">
            <div className="flex items-center space-x-3">
              <span>RAV FL&GV - Bereikbaarheid</span>
              <span className="text-blue-600">
                <i className="fas fa-mouse-pointer mr-1"></i>
                Klik op melding voor details + kaart
              </span>
            </div>
            <span>
              Update: {currentTime.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })} | 
              Ververst elke 5 min
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
