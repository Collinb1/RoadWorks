import { useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import MapComponent from "@/components/MapComponent";
import { useMemo } from "react";
export default function PublicNotification() {
  const { id } = useParams();

  const { data: notification, isLoading, error } = useQuery({
    queryKey: [`/api/public/notifications/${id}`],
    queryFn: async () => {
      const response = await fetch(`/api/public/notifications/${id}`);
      if (!response.ok) {
        throw new Error('Melding niet gevonden');
      }
      return response.json();
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    refetchOnWindowFocus: false,
  });

  const { data: documents } = useQuery({
    queryKey: [`/api/public/notifications/${id}/documents`],
    queryFn: async () => {
      const response = await fetch(`/api/public/notifications/${id}/documents`);
      if (!response.ok) return [];
      return response.json();
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  // Memoize notification array with proper coordinates for MapComponent
  const notificationArray = useMemo(() => {
    if (!notification) return [];
    
    // Ensure the notification has the required coordinates for MapComponent
    const notificationWithCoords = {
      ...notification,
      latitude: notification.latitude || '0',
      longitude: notification.longitude || '0',
      // Ensure all required fields are present
      id: notification.id,
      title: notification.title || 'Melding',
      location: notification.location || 'Onbekend',
      status: notification.status || 'active'
    };
    
    return [notificationWithCoords];
  }, [notification]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Melding laden...</p>
        </div>
      </div>
    );
  }

  if (error || !notification) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="text-6xl mb-4">🚧</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Melding niet gevonden</h1>
          <p className="text-gray-600">De opgevraagde melding bestaat niet of is niet meer beschikbaar.</p>
          {error && (
            <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-md">
              <p className="text-sm text-red-600">Debug info: {error.message}</p>
            </div>
          )}
        </div>
      </div>
    );
  }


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

  const isPdf = (filename: string) => {
    return filename.toLowerCase().endsWith('.pdf');
  };

  return (
    <div className="min-h-screen bg-white">
      <div className="bg-white border-b-2 border-blue-600 py-6">
        <div className="container mx-auto px-4">
          <div className="flex items-center justify-center">
            <div className="flex items-center space-x-6">
              <img 
                src="/assets/IMG_0009_1756028454690.png" 
                alt="RAV FL&GV Logo" 
                className="h-16 w-auto"
              />
              <div className="text-center">
                <h1 className="text-3xl font-bold text-gray-900">Bereikbaarheid</h1>
                <p className="text-xl text-gray-700">Gooi en Vechtstreek</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8 bg-white">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Main Content */}
          <div className="space-y-6">
            {/* Notification Details */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-xl">{notification.title}</CardTitle>
                  <Badge className={`${getStatusColor(notification.status)} text-white`}>
                    {getStatusText(notification.status)}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <h4 className="font-medium text-gray-700 mb-1">Locatie</h4>
                    <p className="text-gray-900">{notification.location}</p>
                  </div>
                  <div>
                    <h4 className="font-medium text-gray-700 mb-1">Type werkzaamheden</h4>
                    <p className="text-gray-900">{notification.workType}</p>
                  </div>
                  <div>
                    <h4 className="font-medium text-gray-700 mb-1">Startdatum</h4>
                    <p className="text-gray-900">
                      {new Date(notification.startDate).toLocaleDateString('nl-NL', {
                        weekday: 'long',
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                      })}
                    </p>
                  </div>
                  <div>
                    <h4 className="font-medium text-gray-700 mb-1">Einddatum</h4>
                    <p className="text-gray-900">
                      {new Date(notification.endDate).toLocaleDateString('nl-NL', {
                        weekday: 'long',
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                      })}
                    </p>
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

                {notification.specialNotes && (
                  <div>
                    <h4 className="font-medium text-gray-700 mb-2">Bijzonderheden</h4>
                    <p className="text-gray-900 bg-yellow-50 p-3 rounded-md border-l-4 border-yellow-400">
                      {notification.specialNotes}
                    </p>
                  </div>
                )}

                {notification.emergencyServicesAccess && (
                  <div>
                    <h4 className="font-medium text-gray-700 mb-2">Hulpdiensten</h4>
                    <p className="text-gray-900 bg-green-50 p-3 rounded-md border-l-4 border-green-400">
                      {notification.emergencyServicesAccess}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Documents */}
            {documents && documents.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <i className="fas fa-folder-open text-blue-600"></i>
                    <span>Documenten ({documents.length})</span>
                  </CardTitle>
                  <p className="text-sm text-gray-600">
                    Klik op de documenten hieronder om ze te bekijken of te downloaden
                  </p>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {documents.map((doc: any) => (
                      <div key={doc.id} className="flex items-center justify-between p-4 border rounded-lg hover:bg-gray-50 transition-colors">
                        <div className="flex items-center space-x-4">
                          <div className={`p-3 rounded-lg ${
                            isPdf(doc.originalName || doc.name) ? 'bg-red-100 text-red-600' :
                            (doc.originalName?.toLowerCase().endsWith('.jpg') || 
                             doc.originalName?.toLowerCase().endsWith('.jpeg') || 
                             doc.originalName?.toLowerCase().endsWith('.png') || 
                             doc.originalName?.toLowerCase().endsWith('.gif') || 
                             doc.originalName?.toLowerCase().endsWith('.webp')) ? 'bg-green-100 text-green-600' :
                            'bg-purple-100 text-purple-600'
                          }`}>
                            <i className={`fas ${
                              isPdf(doc.originalName || doc.name) ? 'fa-file-pdf' :
                              (doc.originalName?.toLowerCase().endsWith('.jpg') || 
                               doc.originalName?.toLowerCase().endsWith('.jpeg') || 
                               doc.originalName?.toLowerCase().endsWith('.png') || 
                               doc.originalName?.toLowerCase().endsWith('.gif') || 
                               doc.originalName?.toLowerCase().endsWith('.webp')) ? 'fa-image' :
                              doc.originalName?.toLowerCase().endsWith('.doc') || doc.originalName?.toLowerCase().endsWith('.docx') ? 'fa-file-word' :
                              doc.originalName?.toLowerCase().endsWith('.xls') || doc.originalName?.toLowerCase().endsWith('.xlsx') ? 'fa-file-excel' :
                              doc.originalName?.toLowerCase().endsWith('.ppt') || doc.originalName?.toLowerCase().endsWith('.pptx') ? 'fa-file-powerpoint' :
                              'fa-file-alt'
                            } text-xl`}></i>
                          </div>
                          <div>
                            <h4 className="font-semibold text-gray-900">{doc.originalName || doc.name}</h4>
                            <p className="text-sm text-gray-500">
                              {doc.originalName && doc.originalName !== doc.name && (
                                <span>Bestand: {doc.name} • </span>
                              )}
                              {isPdf(doc.originalName || doc.name) ? 'PDF Document' :
                               (doc.originalName?.toLowerCase().endsWith('.jpg') || 
                                doc.originalName?.toLowerCase().endsWith('.jpeg') || 
                                doc.originalName?.toLowerCase().endsWith('.png') || 
                                doc.originalName?.toLowerCase().endsWith('.gif') || 
                                doc.originalName?.toLowerCase().endsWith('.webp')) ? 'Afbeelding' :
                               doc.originalName?.split('.').pop()?.toUpperCase() + ' Document' || 'Document'}
                              {doc.size && ` • ${Math.round(parseInt(doc.size) / 1024)} KB`}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          {(isPdf(doc.originalName || doc.name) || 
                            doc.originalName?.toLowerCase().endsWith('.jpg') || 
                            doc.originalName?.toLowerCase().endsWith('.jpeg') || 
                            doc.originalName?.toLowerCase().endsWith('.png') || 
                            doc.originalName?.toLowerCase().endsWith('.gif') || 
                            doc.originalName?.toLowerCase().endsWith('.webp')) && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => window.open(`/d/${doc.id}`, '_blank')}
                              className="flex items-center space-x-2"
                            >
                              <i className="fas fa-expand-arrows-alt"></i>
                              <span>Beeldvullend</span>
                            </Button>
                          )}
                          <Button
                            variant="default"
                            size="sm"
                            onClick={() => {
                              if (isPdf(doc.originalName || doc.name) || 
                                  doc.originalName?.toLowerCase().endsWith('.jpg') || 
                                  doc.originalName?.toLowerCase().endsWith('.jpeg') || 
                                  doc.originalName?.toLowerCase().endsWith('.png') || 
                                  doc.originalName?.toLowerCase().endsWith('.gif') || 
                                  doc.originalName?.toLowerCase().endsWith('.webp')) {
                                window.open(`/d/${doc.id}`, '_blank');
                              } else {
                                const link = document.createElement('a');
                                link.href = `/d/${doc.id}`;
                                link.download = doc.originalName || doc.name;
                                link.click();
                              }
                            }}
                            className="flex items-center space-x-2 bg-blue-600 hover:bg-blue-700"
                          >
                            <i className={`fas ${
                              isPdf(doc.originalName || doc.name) || 
                              doc.originalName?.toLowerCase().endsWith('.jpg') || 
                              doc.originalName?.toLowerCase().endsWith('.jpeg') || 
                              doc.originalName?.toLowerCase().endsWith('.png') || 
                              doc.originalName?.toLowerCase().endsWith('.gif') || 
                              doc.originalName?.toLowerCase().endsWith('.webp') ? 'fa-eye' : 'fa-download'
                            }`}></i>
                            <span>{
                              isPdf(doc.originalName || doc.name) || 
                              doc.originalName?.toLowerCase().endsWith('.jpg') || 
                              doc.originalName?.toLowerCase().endsWith('.jpeg') || 
                              doc.originalName?.toLowerCase().endsWith('.png') || 
                              doc.originalName?.toLowerCase().endsWith('.gif') || 
                              doc.originalName?.toLowerCase().endsWith('.webp') ? 'Bekijken' : 'Download'
                            }</span>
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Sidebar with Larger Map */}
          <div>
            <Card className="sticky top-6">
              <CardHeader>
                <CardTitle>Locatie op kaart</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-96 rounded-md overflow-hidden">
                  <MapComponent 
                    notifications={notificationArray}
                    selectedCoordinates={notification?.latitude && notification?.longitude && 
                      !isNaN(parseFloat(notification.latitude)) && 
                      !isNaN(parseFloat(notification.longitude)) ? {
                      lat: parseFloat(notification.latitude),
                      lng: parseFloat(notification.longitude)
                    } : null}
                    className="w-full h-full"
                    enableLineDrawing={false}
                    enableManualMarkers={false}
                    enableFullInteractivity={false}
                  />
                </div>
                {notification.latitude && notification.longitude && (
                  <div className="mt-3 text-sm text-gray-600">
                    <p>Coördinaten:</p>
                    <p className="font-mono">
                      {parseFloat(notification.latitude).toFixed(6)}, {parseFloat(notification.longitude).toFixed(6)}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card></div>

            {/* WhatsApp Share */}
            <Card className="mt-6">
              <CardHeader>
                <CardTitle className="text-sm flex items-center text-green-600">
                  <i className="fab fa-whatsapp mr-2"></i>
                  WhatsApp Delen
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Button 
                  className="w-full bg-green-600 hover:bg-green-700 text-white"
                  onClick={() => {
                    const whatsappUrl = `${window.location.protocol}//${window.location.host}/public/whatsapp/${notification.id}`;
                    window.open(whatsappUrl, '_blank');
                  }}
                >
                  <i className="fab fa-whatsapp mr-2"></i>
                  WhatsApp Bericht Bekijken
                </Button>
                <p className="text-xs text-gray-500 mt-2 text-center">
                  Bekijk het kant-en-klare WhatsApp bericht
                </p>
              </CardContent>
            </Card>

            {/* Quick Info */}
            <Card className="mt-6">
              <CardHeader>
                <CardTitle className="text-sm">Melding informatie</CardTitle>
              </CardHeader>
              <CardContent className="text-sm space-y-2">
                <div className="flex justify-between">
                  <span className="text-gray-600">Bron:</span>
                  <span className="font-medium">
                    {notification.source === 'manual' ? 'Handmatig' : 
                     notification.source === 'ai' ? 'AI Verwerkt' : 
                     notification.source === 'email' ? 'Email' : notification.source}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Aangemaakt:</span>
                  <span className="font-medium">
                    {new Date(notification.createdAt).toLocaleDateString('nl-NL')}
                  </span>
                </div>
                {notification.updatedAt !== notification.createdAt && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Bijgewerkt:</span>
                    <span className="font-medium">
                      {new Date(notification.updatedAt).toLocaleDateString('nl-NL')}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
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