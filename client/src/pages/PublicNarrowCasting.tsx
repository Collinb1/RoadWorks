
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useMemo, useEffect } from "react";

export default function PublicNarrowCasting() {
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

  const { activeNotifications, plannedNotifications } = useMemo(() => {
    const active = notifications.filter((n: any) => n.status === 'active');
    const planned = notifications.filter((n: any) => n.status === 'planned');
    return { activeNotifications: active, plannedNotifications: planned };
  }, [notifications]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-red-100 text-red-800 border-red-200';
      case 'planned': return 'bg-blue-100 text-blue-800 border-blue-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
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
    
    const startStr = start.toLocaleDateString('nl-NL', { 
      day: 'numeric', 
      month: 'short',
      year: start.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined
    });
    
    const endStr = end.toLocaleDateString('nl-NL', { 
      day: 'numeric', 
      month: 'short',
      year: end.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined
    });
    
    return `${startStr} - ${endStr}`;
  };

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-8">
        <Card className="max-w-md">
          <CardContent className="py-12 text-center">
            <div className="w-16 h-16 bg-orange-100 rounded-full flex items-center justify-center mx-auto mb-6">
              <i className="fas fa-exclamation-triangle text-2xl text-orange-500"></i>
            </div>
            <h1 className="text-xl font-medium text-gray-700 mb-2">Verbindingsfout</h1>
            <p className="text-gray-600 mb-4">Kan wegwerkzaamheden niet laden</p>
            <p className="text-sm text-gray-500">Automatisch herlaad over enkele minuten</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-6 py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-6">
              <img 
                src="/IMG_0009_1756028454690.png" 
                alt="RAV FL&GV Logo" 
                className="h-12 w-auto"
              />
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Wegwerkzaamheden</h1>
                <p className="text-gray-600 mt-1">Gooi en Vechtstreek</p>
              </div>
            </div>
            <div className="text-right">
              <div className="text-sm text-gray-600">
                {new Date().toLocaleDateString('nl-NL', { 
                  weekday: 'long', 
                  year: 'numeric', 
                  month: 'long', 
                  day: 'numeric' 
                })}
              </div>
              <div className="text-lg font-semibold text-gray-900 mt-1">
                {new Date().toLocaleTimeString('nl-NL', { 
                  hour: '2-digit', 
                  minute: '2-digit' 
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <div className="text-center">
              <div className="rounded-full h-12 w-12 border-2 border-blue-300 border-t-blue-600 mx-auto mb-4 animate-spin"></div>
              <p className="text-gray-600">Wegwerkzaamheden laden...</p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Active Works */}
            <div>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-semibold text-gray-900 flex items-center">
                  <div className="w-3 h-3 bg-red-500 rounded-full mr-3"></div>
                  Actieve Werkzaamheden
                </h2>
                <Badge variant="secondary" className="bg-red-100 text-red-700 border-red-200">
                  {activeNotifications.length}
                </Badge>
              </div>
              
              <div className="space-y-0 bg-white rounded-lg shadow-sm border overflow-hidden">
                {activeNotifications.length > 0 ? (
                  activeNotifications.map((notification: any, index: number) => (
                    <div key={notification.id} className={`p-6 ${index !== activeNotifications.length - 1 ? 'border-b border-gray-100' : ''}`}>
                      <div className="flex justify-between items-start mb-4">
                        <h3 className="font-medium text-gray-900 pr-4">
                          {notification.title}
                        </h3>
                        <Badge className={getStatusColor(notification.status)}>
                          {getStatusText(notification.status)}
                        </Badge>
                      </div>
                      
                      <div className="space-y-2 text-sm text-gray-600">
                        <div className="flex items-center">
                          <i className="fas fa-map-marker-alt w-4 text-gray-400 mr-3"></i>
                          <span>{notification.location}</span>
                        </div>
                        
                        <div className="flex items-center">
                          <i className="fas fa-calendar w-4 text-gray-400 mr-3"></i>
                          <span>{formatDateRange(notification.startDate, notification.endDate)}</span>
                        </div>
                        
                        <div className="flex items-center">
                          <i className="fas fa-tools w-4 text-gray-400 mr-3"></i>
                          <span>{notification.workType}</span>
                        </div>

                        {notification.alternativeRoute && (
                          <div className="mt-4 p-3 bg-green-50 rounded-md border border-green-100">
                            <div className="flex items-start">
                              <i className="fas fa-route text-green-600 w-4 mr-3 mt-0.5"></i>
                              <div>
                                <div className="font-medium text-green-700 mb-1">Alternatieve route:</div>
                                <div className="text-sm text-green-600">{notification.alternativeRoute}</div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-12 text-center">
                    <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                      <i className="fas fa-check text-green-600"></i>
                    </div>
                    <h3 className="font-medium text-gray-900 mb-1">Geen actieve werkzaamheden</h3>
                    <p className="text-gray-500 text-sm">Alle wegen zijn vrij berijdbaar</p>
                  </div>
                )}
              </div>
            </div>

            {/* Planned Works */}
            <div>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-semibold text-gray-900 flex items-center">
                  <div className="w-3 h-3 bg-blue-500 rounded-full mr-3"></div>
                  Geplande Werkzaamheden
                </h2>
                <Badge variant="secondary" className="bg-blue-100 text-blue-700 border-blue-200">
                  {plannedNotifications.length}
                </Badge>
              </div>
              
              <div className="space-y-0 bg-white rounded-lg shadow-sm border overflow-hidden">
                {plannedNotifications.length > 0 ? (
                  plannedNotifications.map((notification: any, index: number) => (
                    <div key={notification.id} className={`p-6 ${index !== plannedNotifications.length - 1 ? 'border-b border-gray-100' : ''}`}>
                      <div className="flex justify-between items-start mb-4">
                        <h3 className="font-medium text-gray-900 pr-4">
                          {notification.title}
                        </h3>
                        <Badge className={getStatusColor(notification.status)}>
                          {getStatusText(notification.status)}
                        </Badge>
                      </div>
                      
                      <div className="space-y-2 text-sm text-gray-600">
                        <div className="flex items-center">
                          <i className="fas fa-map-marker-alt w-4 text-gray-400 mr-3"></i>
                          <span>{notification.location}</span>
                        </div>
                        
                        <div className="flex items-center">
                          <i className="fas fa-calendar w-4 text-gray-400 mr-3"></i>
                          <span>{formatDateRange(notification.startDate, notification.endDate)}</span>
                        </div>
                        
                        <div className="flex items-center">
                          <i className="fas fa-tools w-4 text-gray-400 mr-3"></i>
                          <span>{notification.workType}</span>
                        </div>

                        {notification.description && (
                          <div className="mt-4 p-3 bg-blue-50 rounded-md border border-blue-100">
                            <div className="flex items-start">
                              <i className="fas fa-info-circle text-blue-600 w-4 mr-3 mt-0.5"></i>
                              <div className="text-sm text-blue-700 leading-relaxed">{notification.description}</div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-12 text-center">
                    <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                      <i className="fas fa-calendar text-blue-600"></i>
                    </div>
                    <h3 className="font-medium text-gray-900 mb-1">Geen geplande werkzaamheden</h3>
                    <p className="text-gray-500 text-sm">Geen werkzaamheden gepland voor de komende periode</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="bg-white border-t mt-12">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex justify-between items-center text-sm text-gray-500">
            <span>RAV Flevoland & Gooi en Vechtstreek - Bereikbaarheid</span>
            <span>
              Laatste update: {new Date().toLocaleTimeString('nl-NL')} | 
              Automatische verversing elke 5 minuten
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
