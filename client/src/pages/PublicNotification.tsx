
import { useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import MapComponent from "@/components/MapComponent";
import { useMemo } from "react";
const ravLogo = "/rav-logo-new.png";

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

  // Memoize notification array to prevent MapComponent re-renders
  const notificationArray = useMemo(() => {
    return notification ? [notification] : [];
  }, [notification]);

  if (isLoading) {
    console.log("PublicNotification: Loading...");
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
    console.error("PublicNotification: Error or no notification found", { error, notification, id });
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

  console.log("PublicNotification: Rendering notification", notification.id);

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
          <div className="flex items-center justify-start">
            <div className="text-left">
              <h1 className="text-2xl font-bold text-gray-900">Bereikbaarheid</h1>
              <p className="text-lg text-gray-700">Gooi en Vechtstreek</p>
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
                  <div className="space-y-4">
                    {documents.map((doc: any) => (
                      <div key={doc.id}>
                        {isPdf(doc.originalName || doc.name) ? (
                          // Enhanced PDF viewer with error handling
                          <div className="border rounded-lg overflow-hidden bg-white shadow-lg">
                            <div className="bg-gradient-to-r from-blue-50 to-blue-100 p-4 border-b flex items-center justify-between">
                              <div className="flex items-center space-x-3">
                                <div className="bg-red-500 text-white p-2 rounded-lg">
                                  <i className="fas fa-file-pdf text-lg"></i>
                                </div>
                                <div>
                                  <p className="font-semibold text-gray-900">{doc.originalName || doc.name}</p>
                                  {doc.size && (
                                    <p className="text-sm text-gray-600">
                                      PDF Document • {Math.round(parseInt(doc.size) / 1024)} KB
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="flex space-x-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => window.open(`/d/${doc.id}`, '_blank')}
                                >
                                  <i className="fas fa-expand-arrows-alt mr-2"></i>
                                  Volledig scherm
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    const link = document.createElement('a');
                                    link.href = `/d/${doc.id}`;
                                    link.download = doc.originalName || doc.name;
                                    link.click();
                                  }}
                                >
                                  <i className="fas fa-download mr-2"></i>
                                  Download
                                </Button>
                              </div>
                            </div>
                            <div className="relative bg-gray-50">
                              <iframe
                                src={`/d/${doc.id}#view=FitH&toolbar=1&navpanes=1&scrollbar=1&page=1&zoom=page-width`}
                                className="w-full h-[800px] border-0"
                                title={doc.originalName || doc.name}
                                style={{ minHeight: '800px' }}
                                loading="lazy"
                                onError={(e) => {
                                  console.error('PDF load error:', e);
                                  const target = e.target as HTMLIFrameElement;
                                  target.style.display = 'none';
                                  const fallback = target.parentElement?.querySelector('.pdf-fallback');
                                  if (fallback) fallback.classList.remove('hidden');
                                }}
                              />
                              <div className="hidden pdf-fallback p-8 text-center bg-gray-100">
                                <i className="fas fa-exclamation-triangle text-4xl text-yellow-500 mb-4"></i>
                                <p className="text-gray-700 mb-4">PDF kan niet worden weergegeven in deze browser.</p>
                                <Button
                                  onClick={() => window.open(`/d/${doc.id}`, '_blank')}
                                  className="bg-blue-600 hover:bg-blue-700"
                                >
                                  <i className="fas fa-external-link-alt mr-2"></i>
                                  Open in nieuwe tab
                                </Button>
                              </div>
                              <div className="absolute bottom-4 right-4 bg-black bg-opacity-50 text-white px-3 py-1 rounded-lg text-sm">
                                <i className="fas fa-file-pdf mr-1"></i>
                                PDF Viewer
                              </div>
                            </div>
                          </div>
                        ) : doc.originalName?.toLowerCase().endsWith('.jpg') || 
                              doc.originalName?.toLowerCase().endsWith('.jpeg') || 
                              doc.originalName?.toLowerCase().endsWith('.png') || 
                              doc.originalName?.toLowerCase().endsWith('.gif') || 
                              doc.originalName?.toLowerCase().endsWith('.webp') ? (
                          // Enhanced image viewer with error handling
                          <div className="border rounded-lg overflow-hidden bg-white shadow-lg">
                            <div className="bg-gradient-to-r from-green-50 to-green-100 p-4 border-b flex items-center justify-between">
                              <div className="flex items-center space-x-3">
                                <div className="bg-green-500 text-white p-2 rounded-lg">
                                  <i className="fas fa-image text-lg"></i>
                                </div>
                                <div>
                                  <p className="font-semibold text-gray-900">{doc.originalName || doc.name}</p>
                                  {doc.size && (
                                    <p className="text-sm text-gray-600">
                                      Afbeelding • {Math.round(parseInt(doc.size) / 1024)} KB
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="flex space-x-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => window.open(`/d/${doc.id}`, '_blank')}
                                >
                                  <i className="fas fa-external-link-alt mr-2"></i>
                                  Openen
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    const link = document.createElement('a');
                                    link.href = `/d/${doc.id}`;
                                    link.download = doc.originalName || doc.name;
                                    link.click();
                                  }}
                                >
                                  <i className="fas fa-download mr-2"></i>
                                  Download
                                </Button>
                              </div>
                            </div>
                            <div className="p-6 bg-gray-50">
                              <div className="relative max-w-4xl mx-auto">
                                <img
                                  src={`/d/${doc.id}`}
                                  alt={doc.originalName || doc.name}
                                  className="w-full h-auto max-h-[600px] object-contain rounded-lg shadow-lg border-2 border-white"
                                  loading="lazy"
                                  onClick={() => window.open(`/d/${doc.id}`, '_blank')}
                                  style={{ cursor: 'zoom-in' }}
                                  onError={(e) => {
                                    console.error('Image load error:', e);
                                    const target = e.target as HTMLImageElement;
                                    target.style.display = 'none';
                                    const fallback = target.parentElement?.querySelector('.image-fallback');
                                    if (fallback) fallback.classList.remove('hidden');
                                  }}
                                />
                                <div className="hidden image-fallback text-center p-8 bg-gray-100 rounded-lg">
                                  <i className="fas fa-image text-4xl text-gray-400 mb-4"></i>
                                  <p className="text-gray-700 mb-4">Afbeelding kan niet worden weergegeven.</p>
                                  <Button
                                    onClick={() => window.open(`/d/${doc.id}`, '_blank')}
                                    className="bg-green-600 hover:bg-green-700"
                                  >
                                    <i className="fas fa-download mr-2"></i>
                                    Download bestand
                                  </Button>
                                </div>
                                <div className="absolute bottom-4 right-4 bg-black bg-opacity-50 text-white px-3 py-1 rounded-lg text-sm">
                                  <i className="fas fa-search-plus mr-1"></i>
                                  Klik om te vergroten
                                </div>
                              </div>
                            </div>
                          </div>
                        ) : (
                          // Enhanced display for other file types
                          <div className="border rounded-lg overflow-hidden bg-white shadow-lg">
                            <div className="bg-gradient-to-r from-purple-50 to-purple-100 p-4 border-b flex items-center justify-between">
                              <div className="flex items-center space-x-3">
                                <div className="bg-purple-500 text-white p-2 rounded-lg">
                                  <i className={`fas ${
                                    doc.originalName?.toLowerCase().endsWith('.doc') || doc.originalName?.toLowerCase().endsWith('.docx') ? 'fa-file-word' :
                                    doc.originalName?.toLowerCase().endsWith('.xls') || doc.originalName?.toLowerCase().endsWith('.xlsx') ? 'fa-file-excel' :
                                    doc.originalName?.toLowerCase().endsWith('.ppt') || doc.originalName?.toLowerCase().endsWith('.pptx') ? 'fa-file-powerpoint' :
                                    doc.originalName?.toLowerCase().endsWith('.zip') || doc.originalName?.toLowerCase().endsWith('.rar') ? 'fa-file-archive' :
                                    'fa-file-alt'
                                  } text-lg`}></i>
                                </div>
                                <div>
                                  <p className="font-semibold text-gray-900">{doc.originalName || doc.name}</p>
                                  {doc.size && (
                                    <p className="text-sm text-gray-600">
                                      {doc.originalName?.split('.').pop()?.toUpperCase()} Document • {Math.round(parseInt(doc.size) / 1024)} KB
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="flex space-x-2">
                                <Button
                                  variant="default"
                                  size="sm"
                                  onClick={() => window.open(`/d/${doc.id}`, '_blank')}
                                  className="bg-purple-600 hover:bg-purple-700"
                                >
                                  <i className="fas fa-download mr-2"></i>
                                  Download
                                </Button>
                              </div>
                            </div>
                            <div className="p-4 bg-purple-25">
                              <div className="text-center text-gray-600">
                                <i className="fas fa-info-circle mr-2"></i>
                                Dit bestand kan worden gedownload voor lokale weergave
                              </div>
                            </div>
                          </div>
                        )}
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
                    className="w-full h-full"
                    enableLineDrawing={false}
                    enableManualMarkers={false}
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
            RAV FL&GV - Bereikbaarheid Gooi en Vechtstreek
          </p>
          <p className="text-gray-500 text-sm mt-2">
            Voor actuele informatie over wegwerkzaamheden in de regio
          </p>
        </div>
      </footer>
    </div>
  );
}
