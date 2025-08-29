
import { useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

export default function PublicWhatsApp() {
  const { id } = useParams();
  const { toast } = useToast();

  const { data: whatsappData, isLoading, error } = useQuery({
    queryKey: [`/api/public/notifications/${id}/whatsapp`],
    queryFn: async () => {
      const response = await fetch(`/api/public/notifications/${id}/whatsapp`);
      if (!response.ok) {
        throw new Error('WhatsApp bericht niet gevonden');
      }
      return response.json();
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    refetchOnWindowFocus: false,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600 mx-auto mb-4"></div>
          <p className="text-gray-600">WhatsApp bericht laden...</p>
        </div>
      </div>
    );
  }

  if (error || !whatsappData) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="text-6xl mb-4">📱</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">WhatsApp bericht niet gevonden</h1>
          <p className="text-gray-600">Het opgevraagde WhatsApp bericht bestaat niet of is niet meer beschikbaar.</p>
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

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(whatsappData.message);
      toast({
        title: "Gekopieerd!",
        description: "WhatsApp bericht is naar het klembord gekopieerd.",
      });
    } catch (error) {
      toast({
        title: "Fout",
        description: "Kon bericht niet kopiëren naar klembord.",
        variant: "destructive",
      });
    }
  };

  const openWhatsApp = () => {
    window.open(whatsappData.whatsappUrl, '_blank');
  };

  const viewNotificationPage = () => {
    window.open(`/public/notification/${id}`, '_blank');
  };

  return (
    <div className="min-h-screen bg-white">
      {/* Header */}
      <div className="bg-white border-b-2 border-green-600 py-6">
        <div className="container mx-auto px-4">
          <div className="flex items-center justify-center">
            <div className="flex items-center space-x-6">
              <img 
                src="/rav-fl-gv-logo.png" 
                alt="RAV FL&GV Logo" 
                className="h-16 w-auto"
              />
              <div className="text-center">
                <h1 className="text-3xl font-bold text-gray-900">WhatsApp Bericht</h1>
                <p className="text-xl text-gray-700">Bereikbaarheid Gooi en Vechtstreek</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8 bg-white">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Notification Info */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-xl">{whatsappData.notification.title}</CardTitle>
                <Badge className={`${getStatusColor(whatsappData.notification.status)} text-white`}>
                  {getStatusText(whatsappData.notification.status)}
                </Badge>
              </div>
              <p className="text-gray-600">
                <i className="fas fa-map-marker-alt mr-2"></i>
                {whatsappData.notification.location}
              </p>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h4 className="font-medium text-gray-700 mb-1">Type werkzaamheden</h4>
                  <p className="text-gray-900">{whatsappData.notification.workType}</p>
                </div>
                <div>
                  <h4 className="font-medium text-gray-700 mb-1">Periode</h4>
                  <p className="text-gray-900">
                    {new Date(whatsappData.notification.startDate).toLocaleDateString('nl-NL')} - {new Date(whatsappData.notification.endDate).toLocaleDateString('nl-NL')}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* WhatsApp Message */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center text-green-600">
                <i className="fab fa-whatsapp mr-2"></i>
                WhatsApp Communicatie Bericht
              </CardTitle>
              <p className="text-sm text-gray-600">
                Onderstaand bericht is klaar om te versturen via WhatsApp
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Message Preview */}
              <div className="bg-green-50 border-l-4 border-green-500 p-4 rounded-r-md">
                <pre className="whitespace-pre-wrap font-mono text-sm leading-relaxed text-gray-800">
                  {whatsappData.message}
                </pre>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-3">
                <Button 
                  className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                  onClick={copyToClipboard}
                >
                  <i className="fas fa-copy mr-2"></i>
                  Kopieer Bericht
                </Button>

                <Button 
                  className="flex-1 bg-green-700 hover:bg-green-800 text-white"
                  onClick={openWhatsApp}
                >
                  <i className="fab fa-whatsapp mr-2"></i>
                  Open in WhatsApp
                </Button>

                <Button 
                  className="flex-1 bg-gray-600 hover:bg-gray-700 text-white"
                  onClick={() => {
                    window.open(`/public/whatsapp/${id}/plain`, '_blank');
                  }}
                >
                  <i className="fas fa-file-text mr-2"></i>
                  Platte Tekst Versie
                </Button>

                <Button 
                  variant="outline"
                  className="flex-1"
                  onClick={viewNotificationPage}
                >
                  <i className="fas fa-eye mr-2"></i>
                  Bekijk Melding
                </Button>
              </div>

              {/* Instructions */}
              <div className="bg-blue-50 border-l-4 border-blue-400 p-4 rounded-r-md">
                <h4 className="font-medium text-blue-800 mb-2">
                  <i className="fas fa-info-circle mr-1"></i>
                  Instructies:
                </h4>
                <ul className="text-sm text-blue-700 space-y-1">
                  <li>• Kopieer het bericht naar je klembord</li>
                  <li>• Open WhatsApp en plak het bericht in een chat</li>
                  <li>• Controleer of alle gegevens correct zijn voordat je verstuurt</li>
                  <li>• Velden tussen [ ] zijn nog handmatig aan te passen</li>
                </ul>
              </div>

              {/* Documents */}
              {whatsappData.documents && whatsappData.documents.length > 0 && (
                <div className="bg-gray-50 border border-gray-200 p-4 rounded-md">
                  <h4 className="font-medium text-gray-700 mb-2">
                    <i className="fas fa-paperclip mr-1"></i>
                    Bijgevoegde documenten ({whatsappData.documents.length}):
                  </h4>
                  <ul className="text-sm text-gray-600 space-y-1">
                    {whatsappData.documents.map((doc: any) => (
                      <li key={doc.id} className="flex items-center space-x-2">
                        <i className="fas fa-file-alt text-gray-400"></i>
                        <span>{doc.originalName || doc.name}</span>
                        {doc.size && <span className="text-gray-400">({Math.round(parseInt(doc.size) / 1024)} KB)</span>}
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-gray-500 mt-2">
                    Document links zijn al in het bericht opgenomen
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Footer */}
      <footer className="bg-white text-gray-800 py-8 mt-12 border-t">
        <div className="container mx-auto px-4 text-center">
          <p className="text-gray-700">
            RAV Flevoland & Gooi en Vechtstreek - Bereikbaarheid
          </p>
          <p className="text-gray-500 text-sm mt-2">
            WhatsApp communicatie voor wegwerkzaamheden
          </p>
        </div>
      </footer>
    </div>
  );
}
