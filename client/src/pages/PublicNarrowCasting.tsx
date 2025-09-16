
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
      <div className="min-h-screen bg-gray-100 text-gray-800 flex items-center justify-center p-8">
        <div className="text-center bg-white p-12 rounded-lg border border-gray-200 shadow-sm max-w-md">
          <div className="w-16 h-16 bg-orange-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <div className="text-2xl">⚠️</div>
          </div>
          <h1 className="text-2xl font-medium text-gray-700 mb-2">Verbindingsfout</h1>
          <p className="text-gray-600 mb-4">Kan wegwerkzaamheden niet laden</p>
          <p className="text-sm text-gray-500">Automatisch herlaad over enkele minuten</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 text-gray-800 overflow-hidden">
      {/* Header */}
      <div className="bg-blue-50 py-8 px-8 border-b border-blue-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-8">
            <img 
              src="/IMG_0009_1756028454690.png" 
              alt="RAV FL&GV Logo" 
              className="h-16 w-auto"
            />
            <div>
              <h1 className="text-3xl font-medium text-blue-800">Wegwerkzaamheden</h1>
              <p className="text-lg text-blue-600 mt-1">Gooi en Vechtstreek</p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-base text-blue-700">
              {new Date().toLocaleDateString('nl-NL', { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              })}
            </div>
            <div className="text-xl font-medium text-blue-800 mt-1">
              {new Date().toLocaleTimeString('nl-NL', { 
                hour: '2-digit', 
                minute: '2-digit' 
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-12 max-h-[calc(100vh-140px)] overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <div className="rounded-full h-12 w-12 border-2 border-blue-300 border-t-blue-500 mx-auto mb-6" style={{
                animation: 'spin 2s linear infinite'
              }}></div>
              <p className="text-lg text-gray-600">Wegwerkzaamheden laden...</p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 h-full">
            {/* Active Works */}
            <div className="space-y-8">
              <div className="flex items-center space-x-4 mb-8">
                <div className="w-3 h-3 bg-red-400 rounded-full"></div>
                <h2 className="text-xl font-medium text-gray-700">Actieve Werkzaamheden</h2>
                <Badge className="bg-red-100 text-red-700 text-sm px-3 py-1 border border-red-200">
                  {activeNotifications.length}
                </Badge>
              </div>
              
              <div className="space-y-6 max-h-[calc(100vh-280px)] overflow-y-auto pr-4">
                {activeNotifications.length > 0 ? (
                  activeNotifications.map((notification: any) => (
                    <Card key={notification.id} className="bg-white border border-red-100 border-l-4 border-l-red-300 shadow-sm">
                      <CardContent className="p-8">
                        <div className="flex justify-between items-start mb-6">
                          <h3 className="text-lg font-medium text-gray-800 pr-4">
                            {notification.title}
                          </h3>
                          <Badge className="bg-red-50 text-red-700 border border-red-200 whitespace-nowrap">
                            {getStatusText(notification.status)}
                          </Badge>
                        </div>
                        
                        <div className="space-y-4 text-gray-600">
                          <div className="flex items-center">
                            <div className="w-4 h-4 bg-red-300 rounded-full mr-4 flex-shrink-0"></div>
                            <span className="font-medium">{notification.location}</span>
                          </div>
                          
                          <div className="flex items-center">
                            <div className="w-4 h-4 bg-blue-300 rounded-full mr-4 flex-shrink-0"></div>
                            <span>{formatDateRange(notification.startDate, notification.endDate)}</span>
                          </div>
                          
                          <div className="flex items-center">
                            <div className="w-4 h-4 bg-orange-300 rounded-full mr-4 flex-shrink-0"></div>
                            <span>{notification.workType}</span>
                          </div>

                          {notification.alternativeRoute && (
                            <div className="flex items-start mt-6 p-4 bg-green-50 rounded-lg border border-green-100">
                              <div className="w-4 h-4 bg-green-300 rounded-full mr-4 flex-shrink-0 mt-0.5"></div>
                              <div>
                                <div className="font-medium text-green-700 mb-1">Alternatieve route:</div>
                                <div className="text-sm text-green-600">{notification.alternativeRoute}</div>
                              </div>
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))
                ) : (
                  <Card className="bg-white border border-green-100 shadow-sm">
                    <CardContent className="py-16 text-center">
                      <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
                        <div className="w-8 h-8 bg-green-400 rounded-full"></div>
                      </div>
                      <h3 className="text-xl font-medium text-gray-700 mb-2">Geen actieve werkzaamheden</h3>
                      <p className="text-gray-500">Alle wegen zijn vrij berijdbaar</p>
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>

            {/* Planned Works */}
            <div className="space-y-8">
              <div className="flex items-center space-x-4 mb-8">
                <div className="w-3 h-3 bg-blue-400 rounded-full"></div>
                <h2 className="text-xl font-medium text-gray-700">Geplande Werkzaamheden</h2>
                <Badge className="bg-blue-100 text-blue-700 text-sm px-3 py-1 border border-blue-200">
                  {plannedNotifications.length}
                </Badge>
              </div>
              
              <div className="space-y-6 max-h-[calc(100vh-280px)] overflow-y-auto pr-4">
                {plannedNotifications.length > 0 ? (
                  plannedNotifications.map((notification: any) => (
                    <Card key={notification.id} className="bg-white border border-blue-100 border-l-4 border-l-blue-300 shadow-sm">
                      <CardContent className="p-8">
                        <div className="flex justify-between items-start mb-6">
                          <h3 className="text-lg font-medium text-gray-800 pr-4">
                            {notification.title}
                          </h3>
                          <Badge className="bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
                            {getStatusText(notification.status)}
                          </Badge>
                        </div>
                        
                        <div className="space-y-4 text-gray-600">
                          <div className="flex items-center">
                            <div className="w-4 h-4 bg-red-300 rounded-full mr-4 flex-shrink-0"></div>
                            <span className="font-medium">{notification.location}</span>
                          </div>
                          
                          <div className="flex items-center">
                            <div className="w-4 h-4 bg-blue-300 rounded-full mr-4 flex-shrink-0"></div>
                            <span>{formatDateRange(notification.startDate, notification.endDate)}</span>
                          </div>
                          
                          <div className="flex items-center">
                            <div className="w-4 h-4 bg-orange-300 rounded-full mr-4 flex-shrink-0"></div>
                            <span>{notification.workType}</span>
                          </div>

                          {notification.description && (
                            <div className="flex items-start mt-6 p-4 bg-blue-50 rounded-lg border border-blue-100">
                              <div className="w-4 h-4 bg-blue-300 rounded-full mr-4 flex-shrink-0 mt-0.5"></div>
                              <div>
                                <div className="text-sm text-blue-600 line-clamp-3">{notification.description}</div>
                              </div>
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))
                ) : (
                  <Card className="bg-white border border-blue-100 shadow-sm">
                    <CardContent className="py-16 text-center">
                      <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-6">
                        <div className="w-8 h-8 bg-blue-400 rounded-full"></div>
                      </div>
                      <h3 className="text-xl font-medium text-gray-700 mb-2">Geen geplande werkzaamheden</h3>
                      <p className="text-gray-500">Geen werkzaamheden gepland voor de komende periode</p>
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="fixed bottom-0 left-0 right-0 bg-white py-3 px-8 text-center border-t border-gray-200">
        <div className="flex justify-between items-center text-xs text-gray-500">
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
