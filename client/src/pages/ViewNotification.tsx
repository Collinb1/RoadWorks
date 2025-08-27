import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, useLocation } from "wouter";
import { useState, useEffect } from "react";
import Layout from "@/components/Layout";
import type { Notification, Document } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import MapComponent from "@/components/MapComponent";
import GeocodingService from "@/lib/geocoding";

export default function ViewNotification() {
  const { id } = useParams();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [manualAddress, setManualAddress] = useState("");
  const [geocodedCoordinates, setGeocodedCoordinates] = useState<{ lat: number; lng: number } | null>(null);
  const [isGeocoding, setIsGeocoding] = useState(false);

  const { data: notification, isLoading, error } = useQuery<Notification>({
    queryKey: [`/api/notifications/${id}`],
  });

  const { data: documents = [] } = useQuery<Document[]>({
    queryKey: [`/api/notifications/${id}/documents`],
    enabled: !!id,
  });

  // Geocode the address from notification.location if no coordinates are available
  useEffect(() => {
    if (notification && !notification.latitude && !notification.longitude && notification.location) {
      const fetchGeocodedAddress = async () => {
        setIsGeocoding(true);
        try {
          const coords = await GeocodingService.geocodeAddress(notification.location);
          if (coords) {
            setGeocodedCoordinates(coords);
          }
        } catch (e) {
          console.error("Failed to geocode address:", e);
          toast({
            title: "Fout",
            description: "Kon locatie niet automatisch vinden.",
            variant: "destructive",
          });
        } finally {
          setIsGeocoding(false);
        }
      };
      fetchGeocodedAddress();
    }
  }, [notification, toast]);

  // Update manualAddress state and trigger geocoding on input change
  const handleAddressChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setManualAddress(event.target.value);
    setGeocodedCoordinates(null); // Clear previous geocoded coordinates
    setIsGeocoding(false); // Reset geocoding state
  };

  // Function to manually geocode the address
  const handleGeocodeManualAddress = async () => {
    if (!manualAddress) {
      toast({
        title: "Fout",
        description: "Voer een adres in om te zoeken.",
        variant: "destructive",
      });
      return;
    }
    setIsGeocoding(true);
    try {
      const coords = await GeocodingService.geocodeAddress(manualAddress);
      if (coords) {
        setGeocodedCoordinates(coords);
        toast({
          title: "Locatie gevonden",
          description: "Locatie is succesvol geocodificeerd.",
        });
      } else {
        toast({
          title: "Locatie niet gevonden",
          description: "Het ingevoerde adres kon niet worden gevonden.",
          variant: "destructive",
        });
        setGeocodedCoordinates(null);
      }
    } catch (e) {
      console.error("Failed to geocode address:", e);
      toast({
        title: "Fout",
        description: "Kon locatie niet vinden.",
        variant: "destructive",
      });
      setGeocodedCoordinates(null);
    } finally {
      setIsGeocoding(false);
    }
  };


  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const response = await fetch(`/api/notifications/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) {
        throw new Error("Failed to update status");
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Succes",
        description: "Status succesvol bijgewerkt",
      });
      queryClient.invalidateQueries({ queryKey: [`/api/notifications/${id}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon status niet bijwerken: " + error.message,
        variant: "destructive",
      });
    },
  });

  const deleteNotificationMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/notifications/${id}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
      });
      if (!response.ok) {
        throw new Error("Failed to delete notification");
      }
      return response.status === 204 ? null : response.json();
    },
    onSuccess: () => {
      toast({
        title: "Succes",
        description: "Melding succesvol verwijderd",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setLocation("/dashboard");
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon melding niet verwijderen: " + error.message,
        variant: "destructive",
      });
    },
  });

  const generateWhatsAppMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/notifications/${id}/generate-whatsapp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
      });
      if (!response.ok) {
        throw new Error("Failed to generate WhatsApp message");
      }
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "WhatsApp bericht gegenereerd",
        description: "Bericht is gekopieerd naar klembord en WhatsApp wordt geopend",
      });

      // Copy message to clipboard
      navigator.clipboard.writeText(data.message).catch(() => {
        console.warn("Could not copy to clipboard");
      });

      // Open WhatsApp with the message
      window.open(data.whatsappUrl, '_blank');
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon WhatsApp bericht niet genereren: " + error.message,
        variant: "destructive",
      });
    },
  });

  if (isLoading) {
    return (
      <Layout>
        <div className="max-w-4xl mx-auto py-6 px-4">
          <div className="text-center">Melding laden...</div>
        </div>
      </Layout>
    );
  }

  if (error || !notification) {
    return (
      <Layout>
        <div className="max-w-4xl mx-auto py-6 px-4">
          <Card>
            <CardContent className="py-8 text-center">
              <i className="fas fa-exclamation-triangle text-4xl text-yellow-500 mb-4"></i>
              <div className="text-lg font-medium mb-2">Melding niet gevonden</div>
              <p className="text-muted-foreground mb-4">De gevraagde melding bestaat niet of is niet toegankelijk.</p>
              <Button onClick={() => setLocation('/dashboard')}>
                Terug naar Dashboard
              </Button>
            </CardContent>
          </Card>
        </div>
      </Layout>
    );
  }

  const getStatusBadge = (status: string | null) => {
    if (!status) return <Badge variant="outline">Onbekend</Badge>;

    switch (status) {
      case 'active':
        return <Badge className="bg-yellow-100 text-yellow-800 hover:bg-yellow-200">Actief</Badge>;
      case 'planned':
        return <Badge variant="secondary" className="bg-blue-100 text-blue-800 hover:bg-blue-200">Gepland</Badge>;
      case 'completed':
        return <Badge className="bg-green-100 text-green-800 hover:bg-green-200">Voltooid</Badge>;
      case 'cancelled':
        return <Badge variant="destructive">Geannuleerd</Badge>;
      case 'reviewing':
        return <Badge variant="outline" className="bg-yellow-50 text-yellow-800 border-yellow-300">Beoordelen</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const formatDateTime = (date: Date | string | null) => {
    if (!date) return 'Onbekend';
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    return dateObj.toLocaleString('nl-NL', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const coordinates = notification.latitude && notification.longitude ? {
    lat: parseFloat(notification.latitude),
    lng: parseFloat(notification.longitude)
  } : geocodedCoordinates;

  return (
    <Layout>
      <div className="max-w-6xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <Button variant="ghost" onClick={() => setLocation('/dashboard')} className="text-primary">
              <i className="fas fa-arrow-left mr-2"></i>
              Terug naar Dashboard
            </Button>
            <div className="flex items-center space-x-2">
              <Select
                value={notification.status || "active"}
                onValueChange={(value) => updateStatusMutation.mutate({ id: id!, status: value })}
                disabled={updateStatusMutation.isPending}
              >
                <SelectTrigger className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="planned">Gepland</SelectItem>
                  <SelectItem value="active">Actief</SelectItem>
                  <SelectItem value="completed">Voltooid</SelectItem>
                  <SelectItem value="cancelled">Geannuleerd</SelectItem>
                  <SelectItem value="reviewing">Beoordelen</SelectItem>
                </SelectContent>
              </Select>
              {notification.source && (
                <Badge variant="outline" className="text-blue-600 border-blue-300">
                  <i className="fas fa-tag mr-1 text-xs"></i>
                  {notification.source.toUpperCase()}
                </Badge>
              )}
            </div>
          </div>
          <h1 className="text-3xl font-bold text-gray-900" data-testid="notification-title">
            {notification.title}
          </h1>
          <p className="mt-2 text-gray-600" data-testid="notification-location">
            <i className="fas fa-map-marker-alt mr-2"></i>
            {notification.location || 'Geen locatie bekend'}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-6">
            {/* Details */}
            <Card>
              <CardHeader>
                <CardTitle>Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-muted-foreground">Beschrijving</label>
                  <p className="mt-1" data-testid="notification-description">
                    {notification.description || 'Geen beschrijving beschikbaar'}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Startdatum</label>
                    <p className="mt-1" data-testid="notification-start-date">
                      {formatDateTime(notification.startDate)}
                    </p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Einddatum</label>
                    <p className="mt-1" data-testid="notification-end-date">
                      {formatDateTime(notification.endDate)}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="text-sm font-medium text-muted-foreground">Type werkzaamheden</label>
                  <p className="mt-1" data-testid="notification-work-type">
                    {notification.workType}
                  </p>
                </div>

                {notification.alternativeRoute && (
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Alternatieve route</label>
                    <p className="mt-1" data-testid="notification-alternative-route">
                      {notification.alternativeRoute}
                    </p>
                  </div>
                )}

                {notification.specialNotes && (
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Bijzonderheden</label>
                    <p className="mt-1" data-testid="notification-special-notes">
                      {notification.specialNotes}
                    </p>
                  </div>
                )}

                {notification.emergencyServicesAccess && (
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Toegang hulpdiensten</label>
                    <p className="mt-1" data-testid="notification-emergency-access">
                      {notification.emergencyServicesAccess}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Documents */}
            <Card>
              <CardHeader>
                <CardTitle>Documenten ({documents.length})</CardTitle>
              </CardHeader>
              <CardContent>
                {documents.length > 0 ? (
                  <div className="space-y-3">
                    {documents.map((document: Document) => (
                      <div
                        key={document.id}
                        className="flex items-center justify-between p-3 border rounded-lg"
                      >
                        <div className="flex items-center space-x-3">
                          <i className="fas fa-file-alt text-muted-foreground"></i>
                          <div>
                            <div className="font-medium">{document.name}</div>
                            <div className="text-sm text-muted-foreground">
                              {document.originalName} {document.size && `• ${document.size}`}
                            </div>
                          </div>
                        </div>
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => window.open(`/d/${document.id}`, '_blank')}
                        >
                          <i className="fas fa-download mr-1"></i>
                          Download
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <i className="fas fa-folder-open text-3xl mb-3"></i>
                    <p>Geen documenten beschikbaar</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Actions */}
            <Card>
              <CardHeader>
                <CardTitle>Acties</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <label className="text-sm font-medium text-muted-foreground mb-2 block">Status wijzigen</label>
                  <Select
                    value={notification.status || "active"}
                    onValueChange={(value) => updateStatusMutation.mutate({ id: id!, status: value })}
                    disabled={updateStatusMutation.isPending}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="planned">Gepland</SelectItem>
                      <SelectItem value="active">Actief</SelectItem>
                      <SelectItem value="completed">Voltooid</SelectItem>
                      <SelectItem value="cancelled">Geannuleerd</SelectItem>
                      <SelectItem value="reviewing">Beoordelen</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button 
                  className="w-full" 
                  variant="outline"
                  onClick={() => setLocation(`/notifications/${id}/edit`)}
                >
                  <i className="fas fa-edit mr-2"></i>
                  Bewerken
                </Button>
                <Button 
                  className="w-full" 
                  variant="outline"
                  onClick={() => generateWhatsAppMutation.mutate(id!)}
                  disabled={generateWhatsAppMutation.isPending}
                >
                  <i className="fas fa-comment-alt mr-2"></i>
                  {generateWhatsAppMutation.isPending ? 'Genereren...' : 'WhatsApp Bericht Genereren'}
                </Button>
                <Button 
                  className="w-full" 
                  variant="outline"
                  onClick={async () => {
                    try {
                      // Haal de iPhone feed JSON op (zoals gebruikt door het Scriptable script)
                      const response = await fetch('/api/feeds/iphone', {
                        method: "GET",
                        headers: {
                          "Accept": "application/json",
                        },
                      });
                      const feedData = await response.json();
                      
                      // Filter alleen deze specifieke melding
                      const currentNotificationData = feedData.items?.find((item: any) => item.id === id);
                      
                      const displayData = {
                        feed_info: {
                          title: feedData.title,
                          description: feedData.description,
                          updated: feedData.updated,
                          total_items: feedData.items?.length || 0
                        },
                        current_notification: currentNotificationData || null,
                        scriptable_mapping: {
                          location: currentNotificationData?.location,
                          startDate: currentNotificationData?.startDate,
                          endDate: currentNotificationData?.endDate,
                          description: currentNotificationData?.description,
                          downloadUrl: currentNotificationData?.downloadUrl,
                          coordinates: currentNotificationData?.coordinates,
                          workType: currentNotificationData?.workType,
                          alternativeRoute: currentNotificationData?.alternativeRoute,
                          emergencyServicesAccess: currentNotificationData?.emergencyServicesAccess
                        }
                      };
                      
                      // Creëer een nieuw venster om de JSON output te tonen
                      const newWindow = window.open('', '_blank', 'width=900,height=700');
                      if (newWindow) {
                        newWindow.document.write(`
                          <html>
                            <head>
                              <title>iPhone Feed JSON Output - ${notification.title}</title>
                              <style>
                                body { 
                                  font-family: 'Monaco', 'Menlo', monospace; 
                                  margin: 20px; 
                                  background: #f5f5f5; 
                                  line-height: 1.4;
                                }
                                .container { 
                                  background: white; 
                                  padding: 20px; 
                                  border-radius: 8px; 
                                  box-shadow: 0 2px 10px rgba(0,0,0,0.1); 
                                }
                                h2 { 
                                  color: #333; 
                                  border-bottom: 2px solid #007cba; 
                                  padding-bottom: 10px; 
                                }
                                pre { 
                                  background: #f8f8f8; 
                                  padding: 15px; 
                                  border-radius: 5px; 
                                  overflow: auto; 
                                  border: 1px solid #e0e0e0;
                                  font-size: 12px;
                                }
                                .copy-btn { 
                                  margin-bottom: 10px; 
                                  padding: 8px 15px; 
                                  background: #007cba; 
                                  color: white; 
                                  border: none; 
                                  border-radius: 4px; 
                                  cursor: pointer; 
                                  font-size: 14px;
                                }
                                .copy-btn:hover { background: #005a87; }
                                .info { 
                                  background: #e3f2fd; 
                                  padding: 15px; 
                                  border-radius: 5px; 
                                  margin-bottom: 20px; 
                                  border-left: 4px solid #2196f3;
                                }
                                .warning { 
                                  background: #fff3e0; 
                                  padding: 10px; 
                                  border-radius: 5px; 
                                  margin-bottom: 15px; 
                                  border-left: 4px solid #ff9800;
                                  font-size: 14px;
                                }
                              </style>
                            </head>
                            <body>
                              <div class="container">
                                <h2>iPhone Scriptable Feed JSON Output</h2>
                                <div class="info">
                                  <strong>Melding:</strong> ${notification.title}<br>
                                  <strong>Feed URL:</strong> /api/feeds/iphone<br>
                                  <strong>Script verwacht:</strong> JSON met "items" array
                                </div>
                                
                                <div class="warning">
                                  <strong>Let op:</strong> Het Scriptable script gebruikt deze velden: location, startDate, endDate, description, downloadUrl, coordinates, workType, alternativeRoute, emergencyServicesAccess
                                </div>
                                
                                <button class="copy-btn" onclick="navigator.clipboard.writeText(document.getElementById('json-output').textContent).then(() => alert('JSON gekopieerd!'))">
                                  📋 Kopieer Complete JSON
                                </button>
                                <button class="copy-btn" onclick="navigator.clipboard.writeText(document.getElementById('current-notification').textContent).then(() => alert('Melding JSON gekopieerd!'))">
                                  📋 Kopieer Alleen Deze Melding
                                </button>
                                
                                <h3>Complete Feed Data:</h3>
                                <pre id="json-output">${JSON.stringify(displayData, null, 2)}</pre>
                                
                                <h3>Alleen Deze Melding (voor script testen):</h3>
                                <pre id="current-notification">${JSON.stringify(currentNotificationData, null, 2)}</pre>
                                
                                <h3>URL voor Scriptable (morgen):</h3>
                                <pre>https://${window.location.host}/api/feeds/iphone/tomorrow</pre>
                                
                                <h3>URL voor Scriptable (alle actieve):</h3>
                                <pre>https://${window.location.host}/api/feeds/iphone</pre>
                              </div>
                            </body>
                          </html>
                        `);
                        newWindow.document.close();
                      }
                    } catch (error) {
                      toast({
                        title: "Fout",
                        description: "Kon iPhone feed JSON niet ophalen: " + (error instanceof Error ? error.message : String(error)),
                        variant: "destructive",
                      });
                    }
                  }}
                >
                  <i className="fas fa-mobile-alt mr-2"></i>
                  iPhone Script JSON
                </Button>
                <Button className="w-full" variant="outline">
                  <i className="fas fa-file-pdf mr-2"></i>
                  PDF Export
                </Button>
                <Button className="w-full" variant="outline">
                  <i className="fas fa-share-alt mr-2"></i>
                  Delen
                </Button>
                <Button className="w-full" variant="destructive" onClick={() => deleteNotificationMutation.mutate(id!)}
                  disabled={deleteNotificationMutation.isPending}
                >
                  <i className="fas fa-trash mr-2"></i>
                  Verwijderen
                </Button>
              </CardContent>
            </Card>

            {/* Map */}
            <Card>
              <CardHeader>
                <CardTitle>Locatie</CardTitle>
              </CardHeader>
              <CardContent>
                {isGeocoding ? (
                  <div className="aspect-square bg-gray-50 rounded-lg flex items-center justify-center">
                    <p>Locatie wordt geladen...</p>
                  </div>
                ) : coordinates ? (
                  <>
                    <div className="aspect-square">
                      <MapComponent
                        selectedCoordinates={coordinates}
                        notifications={[notification]}
                        className="w-full h-full rounded-lg"
                      />
                    </div>
                    <div className="mt-3 text-sm text-muted-foreground">
                      Coördinaten: {coordinates.lat.toFixed(6)}, {coordinates.lng.toFixed(6)}
                    </div>
                  </>
                ) : (
                  <div className="aspect-square bg-gray-50 rounded-lg flex flex-col items-center justify-center">
                    <i className="fas fa-map-marker-alt text-4xl text-gray-400 mb-4"></i>
                    <h3 className="text-lg font-medium text-gray-600 mb-2">Geen locatie ingesteld</h3>
                    <p className="text-sm text-gray-500 text-center mb-4 max-w-xs">
                      Voer een adres in of gebruik de bestaande locatie om deze melding op de kaart te tonen.
                    </p>
                    <div className="flex w-full max-w-sm items-center space-x-2 mb-4">
                      <Input
                        type="text"
                        placeholder="Voer adres in..."
                        value={manualAddress}
                        onChange={handleAddressChange}
                      />
                      <Button onClick={handleGeocodeManualAddress} disabled={isGeocoding}>
                        Zoek
                      </Button>
                    </div>
                    {!notification.latitude && !notification.longitude && notification.location && (
                      <p className="text-sm text-gray-500">Of probeer automatische detectie van: {notification.location}</p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Metadata */}
            <Card>
              <CardHeader>
                <CardTitle>Informatie</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <label className="text-sm font-medium text-muted-foreground">Aangemaakt</label>
                  <p className="text-sm">{formatDateTime(notification.createdAt)}</p>
                </div>
                {notification.updatedAt && notification.createdAt && notification.updatedAt !== notification.createdAt && (
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Laatst bijgewerkt</label>
                    <p className="text-sm">{formatDateTime(notification.updatedAt)}</p>
                  </div>
                )}
                <div>
                  <label className="text-sm font-medium text-muted-foreground">ID</label>
                  <p className="text-sm font-mono">{notification.id}</p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </Layout>
  );
}