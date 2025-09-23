
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import MapComponent from "@/components/MapComponent";
import { useEffect } from "react";

export default function PublicOverview() {
  // Track page view
  useEffect(() => {
    fetch('/api/analytics/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        page: 'public-overview',
        path: window.location.pathname
      })
    }).catch(() => {}); // Ignore errors to not break user experience
  }, []);

  const { data: notifications = [], isLoading, error } = useQuery({
    queryKey: ['/api/public/notifications/active'],
    queryFn: async () => {
      const response = await fetch('/api/public/notifications/active');
      if (!response.ok) {
        throw new Error('Kon actieve meldingen niet ophalen');
      }
      return response.json();
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    refetchOnWindowFocus: false,
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-red-500';
      case 'planned': return 'bg-blue-500';
      case 'completed': return 'bg-green-500';
      case 'cancelled': return 'bg-gray-500';
      case 'reviewing': return 'bg-yellow-500';
      default: return 'bg-gray-400';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'active': return 'Actief';
      case 'planned': return 'Gepland';
      case 'completed': return 'Afgerond';
      case 'cancelled': return 'Geannuleerd';
      case 'reviewing': return 'Beoordelen';
      default: return status;
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Actieve meldingen laden...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="text-6xl mb-4">⚠️</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Fout bij laden</h1>
          <p className="text-gray-600">Er is een fout opgetreden bij het laden van de actieve meldingen.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">
      {/* Header */}
      <div className="bg-white border-b-2 border-blue-600 py-6">
        <div className="container mx-auto px-4">
          <div className="flex items-center">
            <div className="flex items-center space-x-6">
              <img 
                src="/IMG_0009_1756028454690.png" 
                alt="RAV FL&GV Logo" 
                className="h-16 w-auto"
              />
              <div>
                <h1 className="text-3xl font-bold text-gray-900">Bereikbaarheid</h1>
                <p className="text-xl text-gray-700">Gooi en Vechtstreek</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8 bg-white">
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">Actieve Wegwerkzaamheden</h1>
          <p className="text-xl text-gray-600">
            Overzicht van alle lopende wegwerkzaamheden in de regio ({notifications.length} actieve melding{notifications.length !== 1 ? 'en' : ''})
          </p>
        </div>

        {/* Map Overview */}
        {notifications.length > 0 && (
          <Card className="mb-8">
            <CardHeader>
              <CardTitle className="flex items-center">
                <i className="fas fa-map-marked-alt mr-2 text-blue-600"></i>
                Kaart overzicht
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-96 rounded-md overflow-hidden">
                <MapComponent 
                  notifications={notifications}
                  className="w-full h-full"
                  enableLineDrawing={false}
                  enableManualMarkers={false}
                  enableFullInteractivity={true}
                />
              </div>
              <div className="mt-4 text-sm text-gray-600">
                <p>🚧 = Actieve wegwerkzaamheden | Klik op een marker voor meer informatie</p>
              </div>
            </CardContent>
          </Card>
        )}

        {notifications.length > 0 ? (
          <div className="grid gap-6">
            {notifications.map((notification: any) => (
              <Card key={notification.id} className="hover:shadow-lg transition-shadow">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-xl">{notification.title}</CardTitle>
                    <Badge className={`${getStatusColor(notification.status)} text-white`}>
                      {getStatusText(notification.status)}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                    <div className="flex items-center">
                      <i className="fas fa-map-marker-alt mr-2 text-red-500"></i>
                      <span className="font-medium text-gray-700">Locatie:</span>
                      <span className="ml-2 text-gray-900">{notification.location}</span>
                    </div>
                    <div className="flex items-center">
                      <i className="fas fa-calendar mr-2 text-blue-500"></i>
                      <span className="font-medium text-gray-700">Periode:</span>
                      <span className="ml-2 text-gray-900">
                        {new Date(notification.startDate).toLocaleDateString('nl-NL')} - {new Date(notification.endDate).toLocaleDateString('nl-NL')}
                      </span>
                    </div>
                    <div className="flex items-center">
                      <i className="fas fa-tools mr-2 text-orange-500"></i>
                      <span className="font-medium text-gray-700">Type:</span>
                      <span className="ml-2 text-gray-900">{notification.workType}</span>
                    </div>
                  </div>

                  {notification.description && (
                    <div>
                      <h4 className="font-medium text-gray-700 mb-2">Beschrijving</h4>
                      <p className="text-gray-900 bg-gray-50 p-3 rounded-md">
                        {notification.description}
                      </p>
                    </div>
                  )}

                  {notification.alternativeRoute && (
                    <div>
                      <h4 className="font-medium text-gray-700 mb-2">Alternatieve route</h4>
                      <p className="text-gray-900 bg-blue-50 p-3 rounded-md border-l-4 border-blue-400">
                        {notification.alternativeRoute}
                      </p>
                    </div>
                  )}

                  <div className="flex justify-end pt-4">
                    <Button
                      onClick={() => window.open(`/public/notification/${notification.id}`, '_blank')}
                      className="bg-blue-600 hover:bg-blue-700"
                    >
                      <i className="fas fa-eye mr-2"></i>
                      Bekijk details
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="py-12 text-center">
              <i className="fas fa-check-circle text-6xl text-green-500 mb-4"></i>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">Geen actieve wegwerkzaamheden</h2>
              <p className="text-gray-600">
                Er zijn momenteel geen actieve wegwerkzaamheden in de regio.
              </p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Footer */}
      <footer className="bg-white text-gray-800 py-8 mt-12 border-t">
        <div className="container mx-auto px-4 text-center">
          <p className="text-gray-700">
            RAV Flevoland & Gooi en Vechtstreek - Bereikbaarheid
          </p>
          <p className="text-gray-500 text-sm mt-2">
            Voor actuele informatie over wegwerkzaamheden in de regio
          </p>
        </div>
      </footer>
    </div>
  );
}
