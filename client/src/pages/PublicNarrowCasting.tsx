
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
      case 'active': return 'bg-red-500';
      case 'planned': return 'bg-blue-500';
      default: return 'bg-gray-400';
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
      <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center p-8">
        <div className="text-center">
          <div className="text-6xl mb-4">⚠️</div>
          <h1 className="text-3xl font-bold mb-2">Verbindingsfout</h1>
          <p className="text-xl">Kan wegwerkzaamheden niet laden</p>
          <p className="text-sm text-gray-400 mt-4">Automatisch herlaad over enkele minuten</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-800 to-blue-600 py-6 px-8 shadow-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-6">
            <img 
              src="/IMG_0009_1756028454690.png" 
              alt="RAV FL&GV Logo" 
              className="h-16 w-auto"
            />
            <div>
              <h1 className="text-4xl font-bold">Wegwerkzaamheden</h1>
              <p className="text-xl opacity-90">Gooi en Vechtstreek</p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-lg opacity-90">
              {new Date().toLocaleDateString('nl-NL', { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              })}
            </div>
            <div className="text-2xl font-bold">
              {new Date().toLocaleTimeString('nl-NL', { 
                hour: '2-digit', 
                minute: '2-digit' 
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-8 max-h-[calc(100vh-120px)] overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-500 mx-auto mb-4"></div>
              <p className="text-xl">Wegwerkzaamheden laden...</p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 h-full">
            {/* Active Works */}
            <div className="space-y-6">
              <div className="flex items-center space-x-3 mb-6">
                <div className="w-4 h-4 bg-red-500 rounded-full"></div>
                <h2 className="text-2xl font-bold">ACTIEVE WERKZAAMHEDEN</h2>
                <Badge className="bg-red-500 text-white text-lg px-3 py-1">
                  {activeNotifications.length}
                </Badge>
              </div>
              
              <div className="space-y-4 max-h-[calc(100vh-250px)] overflow-y-auto pr-4">
                {activeNotifications.length > 0 ? (
                  activeNotifications.map((notification: any) => (
                    <Card key={notification.id} className="bg-gray-800 border-red-500 border-l-4">
                      <CardContent className="p-6">
                        <div className="flex justify-between items-start mb-4">
                          <h3 className="text-xl font-bold text-white pr-4">
                            {notification.title}
                          </h3>
                          <Badge className={`${getStatusColor(notification.status)} text-white whitespace-nowrap`}>
                            {getStatusText(notification.status)}
                          </Badge>
                        </div>
                        
                        <div className="space-y-3 text-gray-300">
                          <div className="flex items-center text-lg">
                            <i className="fas fa-map-marker-alt mr-3 text-red-400 w-5"></i>
                            <span className="font-medium">{notification.location}</span>
                          </div>
                          
                          <div className="flex items-center">
                            <i className="fas fa-calendar mr-3 text-blue-400 w-5"></i>
                            <span>{formatDateRange(notification.startDate, notification.endDate)}</span>
                          </div>
                          
                          <div className="flex items-center">
                            <i className="fas fa-tools mr-3 text-orange-400 w-5"></i>
                            <span>{notification.workType}</span>
                          </div>

                          {notification.alternativeRoute && (
                            <div className="flex items-start mt-4 p-3 bg-gray-700 rounded">
                              <i className="fas fa-route mr-3 text-green-400 w-5 mt-0.5"></i>
                              <div>
                                <div className="font-medium text-green-400 mb-1">Alternatieve route:</div>
                                <div className="text-sm">{notification.alternativeRoute}</div>
                              </div>
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))
                ) : (
                  <Card className="bg-gray-800">
                    <CardContent className="py-12 text-center">
                      <i className="fas fa-check-circle text-6xl text-green-500 mb-4"></i>
                      <h3 className="text-2xl font-bold text-white mb-2">Geen actieve werkzaamheden</h3>
                      <p className="text-gray-400">Alle wegen zijn vrij berijdbaar</p>
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>

            {/* Planned Works */}
            <div className="space-y-6">
              <div className="flex items-center space-x-3 mb-6">
                <div className="w-4 h-4 bg-blue-500 rounded-full"></div>
                <h2 className="text-2xl font-bold">GEPLANDE WERKZAAMHEDEN</h2>
                <Badge className="bg-blue-500 text-white text-lg px-3 py-1">
                  {plannedNotifications.length}
                </Badge>
              </div>
              
              <div className="space-y-4 max-h-[calc(100vh-250px)] overflow-y-auto pr-4">
                {plannedNotifications.length > 0 ? (
                  plannedNotifications.map((notification: any) => (
                    <Card key={notification.id} className="bg-gray-800 border-blue-500 border-l-4">
                      <CardContent className="p-6">
                        <div className="flex justify-between items-start mb-4">
                          <h3 className="text-xl font-bold text-white pr-4">
                            {notification.title}
                          </h3>
                          <Badge className={`${getStatusColor(notification.status)} text-white whitespace-nowrap`}>
                            {getStatusText(notification.status)}
                          </Badge>
                        </div>
                        
                        <div className="space-y-3 text-gray-300">
                          <div className="flex items-center text-lg">
                            <i className="fas fa-map-marker-alt mr-3 text-red-400 w-5"></i>
                            <span className="font-medium">{notification.location}</span>
                          </div>
                          
                          <div className="flex items-center">
                            <i className="fas fa-calendar mr-3 text-blue-400 w-5"></i>
                            <span>{formatDateRange(notification.startDate, notification.endDate)}</span>
                          </div>
                          
                          <div className="flex items-center">
                            <i className="fas fa-tools mr-3 text-orange-400 w-5"></i>
                            <span>{notification.workType}</span>
                          </div>

                          {notification.description && (
                            <div className="flex items-start mt-4 p-3 bg-gray-700 rounded">
                              <i className="fas fa-info-circle mr-3 text-blue-400 w-5 mt-0.5"></i>
                              <div>
                                <div className="text-sm line-clamp-3">{notification.description}</div>
                              </div>
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))
                ) : (
                  <Card className="bg-gray-800">
                    <CardContent className="py-12 text-center">
                      <i className="fas fa-calendar-check text-6xl text-blue-500 mb-4"></i>
                      <h3 className="text-2xl font-bold text-white mb-2">Geen geplande werkzaamheden</h3>
                      <p className="text-gray-400">Geen werkzaamheden gepland voor de komende periode</p>
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="fixed bottom-0 left-0 right-0 bg-gray-800 py-2 px-8 text-center border-t border-gray-700">
        <div className="flex justify-between items-center text-sm text-gray-400">
          <span>RAV Flevoland & Gooi en Vechtstreek - Bereikbaarheid</span>
          <span>
            Laatste update: {new Date().toLocaleTimeString('nl-NL')} | 
            Automatische verversing elke 5 minuten
          </span>
        </div>
      </div>
    </div>
  );
}
