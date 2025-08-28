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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import MapComponent from "@/components/MapComponent";
import GeocodingService from "@/lib/geocoding";

interface ManualMarker {
  id: string;
  coordinates: [number, number];
  description: string;
  icon?: string; // Optional: to specify icon type like 'prohibition'
}

export default function ViewNotification() {
  const { id } = useParams();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [manualAddress, setManualAddress] = useState("");
  const [geocodedCoordinates, setGeocodedCoordinates] = useState<{ lat: number; lng: number } | null>(null);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [manualMarkers, setManualMarkers] = useState<ManualMarker[]>([]);

  const { data: notification, isLoading, error } = useQuery<Notification>({
    queryKey: [`/api/notifications/${id}`],
  });

  const { data: documents = [] } = useQuery<Document[]>({
    queryKey: [`/api/notifications/${id}/documents`],
    enabled: !!id,
  });

  // Query to fetch markers for this notification
  const { data: markers = [] } = useQuery({
    queryKey: [`/api/notifications/${id}/markers`],
    enabled: !!id,
    staleTime: 0, // Always refetch to ensure fresh data
  });

  // Load markers from database into local state
  useEffect(() => {
    if (markers && Array.isArray(markers)) {
      const formattedMarkers = markers.map((marker: any) => ({
        id: marker.id,
        coordinates: [parseFloat(marker.latitude), parseFloat(marker.longitude)] as [number, number],
        description: marker.description,
        icon: marker.markerType || 'info'
      }));
      setManualMarkers(formattedMarkers);
    }
  }, [markers]);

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

  // Handler to add a manual marker
  const handleAddManualMarker = (description: string, icon?: string) => {
    if (!geocodedCoordinates) {
      toast({
        title: "Fout",
        description: "Selecteer eerst een locatie op de kaart of zoek een adres.",
        variant: "destructive",
      });
      return;
    }
    const newMarker: ManualMarker = {
      id: `marker-${Date.now()}-${Math.random()}`,
      coordinates: [geocodedCoordinates.lat, geocodedCoordinates.lng],
      description: description || "Handmatige marker",
      icon: icon || "info", // Default icon
    };
    setManualMarkers((prevMarkers) => [...prevMarkers, newMarker]);
    toast({
      title: "Marker toegevoegd",
      description: `Marker '${newMarker.description}' is toegevoegd.`,
    });
    setGeocodedCoordinates(null); // Clear selected coordinates after adding marker
  };

  // Handler to remove a manual marker
  const handleMarkerRemove = (id: string) => {
    setManualMarkers((prevMarkers) => prevMarkers.filter(marker => marker.id !== id));
    toast({
      title: "Marker verwijderd",
      description: "De geselecteerde marker is verwijderd.",
    });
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

  const updateLocationMutation = useMutation({
    mutationFn: async ({ id, latitude, longitude }: { id: string; latitude: string; longitude: string }) => {
      const response = await fetch(`/api/notifications/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ latitude, longitude }),
      });
      if (!response.ok) {
        throw new Error("Failed to update location");
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Locatie opgeslagen",
        description: "De nieuwe locatie is succesvol opgeslagen",
      });
      queryClient.invalidateQueries({ queryKey: [`/api/notifications/${id}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon locatie niet opslaan: " + error.message,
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

        {/* Map Section - Full Width */}
        <div className="mb-8">
          <Card>
            <CardHeader>
              <CardTitle>Locatie</CardTitle>
            </CardHeader>
            <CardContent>
              {isGeocoding ? (
                <div className="h-96 bg-gray-50 rounded-lg flex items-center justify-center">
                  <p>Locatie wordt geladen...</p>
                </div>
              ) : coordinates ? (
                <>
                  <div className="h-96">
                    <MapComponent
                      selectedCoordinates={coordinates}
                      notifications={[notification]}
                      manualMarkers={manualMarkers}
                      enableManualMarkers={false}
                      className="w-full h-full rounded-lg"
                      onMapClick={(coords) => {
                        setGeocodedCoordinates(coords);
                        updateLocationMutation.mutate({
                          id: id!,
                          latitude: coords.lat.toString(),
                          longitude: coords.lng.toString()
                        });
                      }}
                    />
                  </div>
                  <div className="mt-3 text-sm text-muted-foreground">
                    <div className="flex justify-between items-center">
                      <span>Klik om werklocatie handmatig aan te passen</span>
                      {manualMarkers.length > 0 && (
                        <span className="text-blue-600 font-medium">
                          {manualMarkers.length} handmatige marker(s)
                        </span>
                      )}
                    </div>
                    
                  </div>
                </>
              ) : (
                <div className="h-96 bg-gray-50 rounded-lg flex flex-col items-center justify-center">
                  <i className="fas fa-map-marker-alt text-4xl text-gray-400 mb-4"></i>
                  <h3 className="text-lg font-medium text-gray-600 mb-2">Geen locatie ingesteld</h3>
                  <p className="text-sm text-gray-500 text-center mb-4 max-w-xs">
                    Voer een adres in of gebruik de bestaande locatie om deze melding op de kaart te tonen.
                  </p>
                  <div className="flex w-full max-w-sm items-center space-x-2 mb-4">
                    <div className="relative flex-1">
                      <Input
                        type="text"
                        placeholder="Voer adres in of laat AI suggereren..."
                        value={manualAddress}
                        onChange={handleAddressChange}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="absolute right-1 top-1 h-8 px-2 text-xs"
                        onClick={async () => {
                          if (!notification?.description && !notification?.title) {
                            toast({
                              title: "Geen data",
                              description: "Geen beschrijving beschikbaar voor AI analyse.",
                              variant: "destructive",
                            });
                            return;
                          }
                          
                          try {
                            const textToAnalyze = `${notification.title || ''} ${notification.description || ''}`.trim();
                            const response = await fetch('/api/ai/extract-address', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ text: textToAnalyze })
                            });
                            
                            if (response.ok) {
                              const { address } = await response.json();
                              if (address) {
                                setManualAddress(address);
                                toast({
                                  title: "AI adres gevonden",
                                  description: `Adres gesuggereerd: ${address}`,
                                });
                              } else {
                                toast({
                                  title: "Geen adres gevonden",
                                  description: "AI kon geen adres detecteren in de tekst.",
                                  variant: "destructive",
                                });
                              }
                            }
                          } catch (error) {
                            toast({
                              title: "AI fout",
                              description: "Kon geen AI adres suggestie maken.",
                              variant: "destructive",
                            });
                          }
                        }}
                        title="Laat AI een adres suggereren uit de melding"
                      >
                        🤖
                      </Button>
                    </div>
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
                            <div className="font-medium">{document.originalName || document.name}</div>
                            <div className="text-sm text-muted-foreground">
                              {document.size && `${Math.round(parseInt(document.size) / 1024)} KB`}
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
                <Dialog>
                  <DialogTrigger asChild>
                    <Button className="w-full" variant="outline">
                      <i className="fas fa-comment-alt mr-2"></i>
                      WhatsApp Template Tonen
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle className="flex items-center text-green-600">
                        <i className="fas fa-comment-alt mr-2"></i>
                        WhatsApp Template - Ingevuld
                      </DialogTitle>
                    </DialogHeader>

                    <div className="space-y-6">
                      {/* Info Section */}
                      <div className="bg-blue-50 border-l-4 border-blue-400 p-4 rounded-r-md">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
                          <div><strong>📋 Melding:</strong> {notification.title}</div>
                          <div><strong>📍 Locatie:</strong> {notification.location || 'Niet opgegeven'}</div>
                          <div><strong>🗓️ Periode:</strong> {(() => {
                            const formatDate = (dateStr: string | null) => {
                              if (!dateStr) return '[datum niet opgegeven]';
                              const date = new Date(dateStr);
                              return date.toLocaleDateString('nl-NL', { 
                                day: 'numeric', 
                                month: 'long' 
                              });
                            };
                            return `${formatDate(notification.startDate)} - ${formatDate(notification.endDate)}`;
                          })()}</div>
                          <div><strong>⚙️ Type:</strong> {notification.workType || 'Niet opgegeven'}</div>
                        </div>
                      </div>

                      {/* Template Content */}
                      <div className="bg-gray-50 border-l-4 border-green-500 p-4 rounded-r-md">
                        <pre className="whitespace-pre-wrap font-mono text-sm leading-relaxed text-gray-800">
                          {(() => {
                            // Format dates in Dutch
                            const formatDateTime = (dateStr: string | null) => {
                              if (!dateStr) return '[datum/tijd niet opgegeven]';
                              const date = new Date(dateStr);
                              const dateStr_nl = date.toLocaleDateString('nl-NL', { 
                                day: 'numeric', 
                                month: 'long', 
                                year: 'numeric' 
                              });
                              const timeStr = date.toLocaleTimeString('nl-NL', { 
                                hour: '2-digit', 
                                minute: '2-digit' 
                              });
                              return `${dateStr_nl} om ${timeStr}`;
                            };

                            const formatDate = (dateStr: string | null) => {
                              if (!dateStr) return '[datum niet opgegeven]';
                              const date = new Date(dateStr);
                              return date.toLocaleDateString('nl-NL', { 
                                day: 'numeric', 
                                month: 'long' 
                              });
                            };

                            const formatTime = (dateStr: string | null) => {
                              if (!dateStr) return '[tijd niet opgegeven]';
                              const date = new Date(dateStr);
                              return date.toLocaleTimeString('nl-NL', { 
                                hour: '2-digit', 
                                minute: '2-digit' 
                              });
                            };

                            // Build document links
                            let documentSection = '';
                            if (documents && documents.length > 0) {
                              documentSection = '\n\nDocumenten:\n';
                              documents.forEach((doc: any) => {
                                const documentUrl = `${window.location.protocol}//${window.location.host}/d/${doc.id}`;
                                documentSection += `• ${doc.originalName || doc.name} → ${documentUrl}\n`;
                              });
                            } else {
                              documentSection = '\n\nDocumenten:\n• [Geen documenten beschikbaar]\n';
                            }

                            // Create filled template
                            return `*Werkzaamheden ${notification.location || '[locatie niet opgegeven]'} ${formatDate(notification.startDate)} ${formatTime(notification.startDate)}*

Van ${formatDateTime(notification.startDate)} tot ${formatDateTime(notification.endDate)} vinden er ${notification.workType || 'werkzaamheden'} plaats aan ${notification.location || '[locatie niet opgegeven]'}.
Hierdoor is de weg richting [bestemming] afgesloten. Het verkeer kan via ${notification.alternativeRoute || '[alternatieve route/omleiding]'} zijn weg vervolgen.

Bijzonderheden: ${notification.specialNotes || '[bijvoorbeeld: éénrichtingsafsluiting, alleen voor fietsers toegankelijk, hinder voor OV, etc.]'}${documentSection}

_Specifiek voor hulpdiensten: ${notification.emergencyServicesAccess || 'De Nood- en hulpdiensten kunnen onder OGS gebruik [wel/niet] blijven maken van de normale route.'}_`;
                          })()}
                        </pre>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex flex-col sm:flex-row gap-3">
                        <Button 
                          className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                          onClick={() => {
                            const templateText = (() => {
                              // Format dates in Dutch (same logic as above)
                              const formatDateTime = (dateStr: string | null) => {
                                if (!dateStr) return '[datum/tijd niet opgegeven]';
                                const date = new Date(dateStr);
                                const dateStr_nl = date.toLocaleDateString('nl-NL', { 
                                  day: 'numeric', 
                                  month: 'long', 
                                  year: 'numeric' 
                                });
                                const timeStr = date.toLocaleTimeString('nl-NL', { 
                                  hour: '2-digit', 
                                  minute: '2-digit' 
                                });
                                return `${dateStr_nl} om ${timeStr}`;
                              };

                              const formatDate = (dateStr: string | null) => {
                                if (!dateStr) return '[datum niet opgegeven]';
                                const date = new Date(dateStr);
                                return date.toLocaleDateString('nl-NL', { 
                                  day: 'numeric', 
                                  month: 'long' 
                                });
                              };

                              const formatTime = (dateStr: string | null) => {
                                if (!dateStr) return '[tijd niet opgegeven]';
                                const date = new Date(dateStr);
                                return date.toLocaleTimeString('nl-NL', { 
                                  hour: '2-digit', 
                                  minute: '2-digit' 
                                });
                              };

                              let documentSection = '';
                              if (documents && documents.length > 0) {
                                documentSection = '\n\nDocumenten:\n';
                                documents.forEach((doc: any) => {
                                  const documentUrl = `${window.location.protocol}//${window.location.host}/d/${doc.id}`;
                                  documentSection += `• ${doc.originalName || doc.name} → ${documentUrl}\n`;
                                });
                              } else {
                                documentSection = '\n\nDocumenten:\n• [Geen documenten beschikbaar]\n';
                              }

                              return `*Werkzaamheden ${notification.location || '[locatie niet opgegeven]'} ${formatDate(notification.startDate)} ${formatTime(notification.startDate)}*

Van ${formatDateTime(notification.startDate)} tot ${formatDateTime(notification.endDate)} vinden er ${notification.workType || 'werkzaamheden'} plaats aan ${notification.location || '[locatie niet opgegeven]'}.
Hierdoor is de weg richting [bestemming] afgesloten. Het verkeer kan via ${notification.alternativeRoute || '[alternatieve route/omleiding]'} zijn weg vervolgen.

Bijzonderheden: ${notification.specialNotes || '[bijvoorbeeld: éénrichtingsafsluiting, alleen voor fietsers toegankelijk, hinder voor OV, etc.]'}${documentSection}

_Specifiek voor hulpdiensten: ${notification.emergencyServicesAccess || 'De Nood- en hulpdiensten kunnen onder OGS gebruik [wel/niet] blijven maken van de normale route.'}_`;
                            })();

                            navigator.clipboard.writeText(templateText).then(() => {
                              toast({
                                title: "Template gekopieerd!",
                                description: "WhatsApp template is naar het klembord gekopieerd.",
                              });
                            }).catch(() => {
                              toast({
                                title: "Fout",
                                description: "Kon template niet kopiëren naar klembord.",
                                variant: "destructive",
                              });
                            });
                          }}
                        >
                          <i className="fas fa-copy mr-2"></i>
                          Kopieer Template
                        </Button>

                        <Button 
                          className="flex-1 bg-green-700 hover:bg-green-800 text-white"
                          onClick={() => {
                            const templateText = (() => {
                              // Same template generation logic
                              const formatDateTime = (dateStr: string | null) => {
                                if (!dateStr) return '[datum/tijd niet opgegeven]';
                                const date = new Date(dateStr);
                                const dateStr_nl = date.toLocaleDateString('nl-NL', { 
                                  day: 'numeric', 
                                  month: 'long', 
                                  year: 'numeric' 
                                });
                                const timeStr = date.toLocaleTimeString('nl-NL', { 
                                  hour: '2-digit', 
                                  minute: '2-digit' 
                                });
                                return `${dateStr_nl} om ${timeStr}`;
                              };

                              const formatDate = (dateStr: string | null) => {
                                if (!dateStr) return '[datum niet opgegeven]';
                                const date = new Date(dateStr);
                                return date.toLocaleDateString('nl-NL', { 
                                  day: 'numeric', 
                                  month: 'long' 
                                });
                              };

                              const formatTime = (dateStr: string | null) => {
                                if (!dateStr) return '[tijd niet opgegeven]';
                                const date = new Date(dateStr);
                                return date.toLocaleTimeString('nl-NL', { 
                                  hour: '2-digit', 
                                  minute: '2-digit' 
                                });
                              };

                              let documentSection = '';
                              if (documents && documents.length > 0) {
                                documentSection = '\n\nDocumenten:\n';
                                documents.forEach((doc: any) => {
                                  const documentUrl = `${window.location.protocol}//${window.location.host}/d/${doc.id}`;
                                  documentSection += `• ${doc.originalName || doc.name} → ${documentUrl}\n`;
                                });
                              } else {
                                documentSection = '\n\nDocumenten:\n• [Geen documenten beschikbaar]\n';
                              }

                              return `*Werkzaamheden ${notification.location || '[locatie niet opgegeven]'} ${formatDate(notification.startDate)} ${formatTime(notification.startDate)}*

Van ${formatDateTime(notification.startDate)} tot ${formatDateTime(notification.endDate)} vinden er ${notification.workType || 'werkzaamheden'} plaats aan ${notification.location || '[locatie niet opgegeven]'}.
Hierdoor is de weg richting [bestemming] afgesloten. Het verkeer kan via ${notification.alternativeRoute || '[alternatieve route/omleiding]'} zijn weg vervolgen.

Bijzonderheden: ${notification.specialNotes || '[bijvoorbeeld: éénrichtingsafsluiting, alleen voor fietsers toegankelijk, hinder voor OV, etc.]'}${documentSection}

_Specifiek voor hulpdiensten: ${notification.emergencyServicesAccess || 'De Nood- en hulpdiensten kunnen onder OGS gebruik [wel/niet] blijven maken van de normale route.'}_`;
                            })();

                            const encodedMessage = encodeURIComponent(templateText);
                            const whatsappUrl = `https://wa.me/?text=${encodedMessage}`;
                            window.open(whatsappUrl, '_blank');
                          }}
                        >
                          <i className="fab fa-whatsapp mr-2"></i>
                          Open in WhatsApp
                        </Button>
                      </div>

                      {/* Instructions */}
                      <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 rounded-r-md">
                        <h4 className="font-medium text-yellow-800 mb-2">
                          <i className="fas fa-info-circle mr-1"></i>
                          Template Instructies:
                        </h4>
                        <ul className="text-sm text-yellow-700 space-y-1">
                          <li>• Vervang [bestemming] door de gewenste bestemming</li>
                          <li>• Controleer of alle gegevens correct zijn</li>
                          <li>• Velden tussen [ ] zijn nog handmatig aan te passen</li>
                          <li>• De template volgt het standaard wegbeheer communicatieformaat</li>
                        </ul>
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>
                <Button 
                  className="w-full" 
                  variant="outline"
                  onClick={async () => {
                    try {
                      // Bouw de coordinates object
                      let coordinatesData = null;
                      if (notification.latitude && notification.longitude) {
                        coordinatesData = {
                          lat: parseFloat(notification.latitude),
                          lng: parseFloat(notification.longitude)
                        };
                      }

                      // Maak downloadUrl op basis van beschikbare documenten
                      let downloadUrl = null;
                      if (documents && documents.length > 0) {
                        const firstDoc = documents[0];
                        downloadUrl = `${window.location.protocol}//${window.location.host}/d/${firstDoc.id}`;
                      }

                      // Maak de JSON data exact zoals het Scriptable script het verwacht
                      const scriptableNotificationData = {
                        id: notification.id,
                        title: notification.title,
                        description: notification.description,
                        location: notification.location,
                        startDate: notification.startDate,
                        endDate: notification.endDate,
                        workType: notification.workType,
                        status: notification.status,
                        alternativeRoute: notification.alternativeRoute,
                        specialNotes: notification.specialNotes,
                        emergencyServicesAccess: notification.emergencyServicesAccess || 'wel',
                        downloadUrl: downloadUrl,
                        coordinates: coordinatesData,
                        documents: documents?.map((doc: any) => ({
                          id: doc.id,
                          name: doc.name,
                          originalName: doc.originalName,
                          size: doc.size
                        })) || [],
                        source: notification.source || 'manual',
                        createdAt: notification.createdAt,
                        updatedAt: notification.updatedAt
                      };

                      // Helper functies voor datum/tijd formatting (zoals in het script)
                      const formatScriptableDate = (dateStr: string | null) => {
                        if (!dateStr) return null;
                        const date = new Date(dateStr);
                        return {
                          iso: date.toISOString(),
                          readable: date.toLocaleDateString('nl-NL', {
                            day: '2-digit',
                            month: 'long',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          }),
                          timestamp: date.getTime()
                        };
                      };

                      const scriptableAnalysis = {
                        notification_data: scriptableNotificationData,
                        scriptable_format: {
                          title: notification.title,
                          location: notification.location,
                          startDate: formatScriptableDate(notification.startDate),
                          endDate: formatScriptableDate(notification.endDate),
                          description: notification.description || '',
                          alternativeRoute: notification.alternativeRoute || '',
                          emergencyServicesAccess: notification.emergencyServicesAccess || 'wel',
                          coordinates: coordinatesData,
                          downloadUrl: downloadUrl
                        },
                        script_usage: {
                          feed_url: `${window.location.protocol}//${window.location.host}/api/feeds/iphone/tomorrow`,
                          fields_used: [
                            'title', 'location', 'startDate', 'endDate', 'description', 
                            'alternativeRoute', 'emergencyServicesAccess', 'downloadUrl', 'coordinates'
                          ]
                        }
                      };

                      // Creëer een nieuw venster om de JSON output te tonen
                      const newWindow = window.open('', '_blank', 'width=1000,height=800');
                      if (newWindow) {
                        newWindow.document.write(`
                          <html>
                            <head>
                              <title>Scriptable JSON Output - ${notification.title}</title>
                              <style>
                                body { 
                                  font-family: 'SF Mono', 'Monaco', 'Inconsolata', 'Roboto Mono', monospace; 
                                  margin: 20px; 
                                  background: #1e1e1e; 
                                  color: #d4d4d4;
                                  line-height: 1.4;
                                }
                                .container { 
                                  background: #252526; 
                                  padding: 20px; 
                                  border-radius: 8px; 
                                  border: 1px solid #3c3c3c;
                                }
                                h2 { 
                                  color: #4fc1ff; 
                                  border-bottom: 2px solid #007acc; 
                                  padding-bottom: 10px;
                                  margin-top: 0;
                                }
                                h3 {
                                  color: #c586c0;
                                  margin-top: 25px;
                                }
                                pre { 
                                  background: #1e1e1e; 
                                  padding: 15px; 
                                  border-radius: 5px; 
                                  overflow: auto; 
                                  border: 1px solid #3c3c3c;
                                  font-size: 12px;
                                  max-height: 400px;
                                  color: #d4d4d4;
                                }
                                .copy-btn { 
                                  margin: 5px 5px 15px 0; 
                                  padding: 8px 15px; 
                                  background: #007acc; 
                                  color: white; 
                                  border: none; 
                                  border-radius: 4px; 
                                  cursor: pointer; 
                                  font-size: 13px;
                                  font-family: inherit;
                                }
                                .copy-btn:hover { background: #005a9e; }
                                .info { 
                                  background: #264f78; 
                                  color: #cccccc;
                                  padding: 15px; 
                                  border-radius: 5px; 
                                  margin-bottom: 20px; 
                                  border-left: 4px solid #4fc1ff;
                                }
                                .warning { 
                                  background: #553c00; 
                                  color: #ffcc99;
                                  padding: 10px; 
                                  border-radius: 5px; 
                                  margin-bottom: 15px; 
                                  border-left: 4px solid #ffcc99;
                                  font-size: 14px;
                                }
                                .url-box {
                                  background: #0f1419;
                                  padding: 10px;
                                  border-radius: 4px;
                                  border: 1px solid #3c3c3c;
                                  margin: 5px 0;
                                  font-size: 12px;
                                  color: #9cdcfe;
                                }
                              </style>
                            </head>
                            <body>
                              <div class="container">
                                <h2>📱 Scriptable Script JSON Data</h2>
                                <div class="info">
                                  <strong>Melding:</strong> ${notification.title}<br>
                                  <strong>Locatie:</strong> ${notification.location}<br>
                                  <strong>Status:</strong> ${notification.status}<br>
                                  <strong>Coördinaten:</strong> ${coordinatesData ? `${coordinatesData.lat}, ${coordinatesData.lng}` : 'Geen coördinaten'}
                                </div>

                                <div class="warning">
                                  <strong>🔧 Script velden:</strong> Het Scriptable script gebruikt: location, startDate, endDate, description, downloadUrl, coordinates, workType, alternativeRoute, emergencyServicesAccess
                                </div>

                                <button class="copy-btn" onclick="navigator.clipboard.writeText(document.getElementById('notification-json').textContent).then(() => alert('Melding JSON gekopieerd! 📋')).catch(() => alert('Kon niet kopiëren'))">
                                  📋 Kopieer Melding JSON
                                </button>
                                <button class="copy-btn" onclick="navigator.clipboard.writeText(document.getElementById('scriptable-format').textContent).then(() => alert('Scriptable Format gekopieerd! 📱')).catch(() => alert('Kon niet kopiëren'))">
                                  📱 Kopieer Scriptable Format
                                </button>
                                <button class="copy-btn" onclick="navigator.clipboard.writeText(document.getElementById('complete-analysis').textContent).then(() => alert('Complete Analyse gekopieerd! 📊')).catch(() => alert('Kon niet kopiëren'))">
                                  📊 Kopieer Alles
                                </button>

                                <h3>📄 Basis Melding Data:</h3>
                                <pre id="notification-json">${JSON.stringify(scriptableNotificationData, null, 2).replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>

                                <h3>📱 Scriptable Script Format:</h3>
                                <pre id="scriptable-format">${JSON.stringify(scriptableAnalysis.scriptable_format, null, 2).replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>

                                <h3>🔗 API URLs:</h3>
                                <div class="url-box">
                                  <strong>Morgen feed:</strong><br>
                                  ${window.location.protocol}//${window.location.host}/api/feeds/iphone/tomorrow
                                </div>
                                <div class="url-box">
                                  <strong>Alle actieve:</strong><br>
                                  ${window.location.protocol}//${window.location.host}/api/feeds/iphone
                                </div>
                                <div class="url-box">
                                  <strong>Vandaag feed:</strong><br>
                                  ${window.location.protocol}//${window.location.host}/api/feeds/iphone/today
                                </div>

                                <h3>📊 Complete Analyse (voor debugging):</h3>
                                <pre id="complete-analysis">${JSON.stringify(scriptableAnalysis, null, 2).replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>
                              </div>
                            </body>
                          </html>
                        `);
                        newWindow.document.close();
                      }
                    } catch (error) {
                      console.error('Scriptable JSON error:', error);
                      toast({
                        title: "Fout",
                        description: "Kon Scriptable JSON niet genereren: " + (error instanceof Error ? error.message : String(error)),
                        variant: "destructive",
                      });
                    }
                  }}
                >
                  <i className="fas fa-mobile-alt mr-2"></i>
                  Scriptable JSON
                </Button>
                <Button className="w-full" variant="outline">
                  <i className="fas fa-file-pdf mr-2"></i>
                  PDF Export
                </Button>
                <Button 
                  className="w-full" 
                  variant="outline"
                  onClick={async () => {
                    try {
                      // Create map data for just this notification
                      const mapData = {
                        version: "1.0",
                        title: `Kaartgegevens - ${notification.title}`,
                        description: notification.description,
                        updated: new Date().toISOString(),
                        center: coordinates ? {
                          lat: coordinates.lat,
                          lng: coordinates.lng,
                          zoom: 15
                        } : null,
                        marker: coordinates ? {
                          id: notification.id,
                          title: notification.title,
                          description: notification.description,
                          location: notification.location,
                          coordinates: coordinates,
                          startDate: notification.startDate,
                          endDate: notification.endDate,
                          workType: notification.workType,
                          status: notification.status,
                          alternativeRoute: notification.alternativeRoute,
                          specialNotes: notification.specialNotes,
                          emergencyServicesAccess: notification.emergencyServicesAccess,
                          markerColor: notification.status === 'active' ? '#ef4444' : 
                                      notification.status === 'planned' ? '#3b82f6' : 
                                      notification.status === 'reviewing' ? '#f59e0b' : '#6b7280',
                          markerIcon: '🚧'
                        } : null,
                        manualMarkers: manualMarkers.map(marker => ({
                          id: marker.id,
                          coordinates: marker.coordinates,
                          description: marker.description,
                          icon: marker.icon,
                          type: 'manual'
                        }))
                      };

                      // Create downloadable JSON file
                      const dataStr = JSON.stringify(mapData, null, 2);
                      const dataBlob = new Blob([dataStr], { type: 'application/json' });
                      const url = URL.createObjectURL(dataBlob);

                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `melding-${notification.id}-kaartgegevens.json`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);

                      toast({
                        title: "JSON geëxporteerd",
                        description: "Kaartgegevens zijn gedownload als JSON bestand",
                      });
                    } catch (error) {
                      console.error('JSON export failed:', error);
                      toast({
                        title: "Fout",
                        description: "Kon JSON niet exporteren",
                        variant: "destructive",
                      });
                    }
                  }}
                >
                  <i className="fas fa-code mr-2"></i>
                  JSON Delen
                </Button>
                <Button 
                  className="w-full" 
                  variant="outline"
                  onClick={() => {
                    const publicUrl = `${window.location.protocol}//${window.location.host}/public/notification/${notification.id}`;
                    window.open(publicUrl, '_blank');
                  }}
                >
                  <i className="fas fa-external-link-alt mr-2"></i>
                  Publieke Pagina
                </Button>
                <Button 
                  className="w-full" 
                  variant="outline"
                  onClick={() => {
                    const whatsappUrl = `${window.location.protocol}//${window.location.host}/public/whatsapp/${notification.id}`;
                    window.open(whatsappUrl, '_blank');
                  }}
                >
                  <i className="fab fa-whatsapp mr-2"></i>
                  Publieke WhatsApp
                </Button>
                <Button 
                  className="w-full" 
                  variant="outline"
                  onClick={() => {
                    const plainUrl = `${window.location.protocol}//${window.location.host}/public/whatsapp/${notification.id}/plain`;
                    window.open(plainUrl, '_blank');
                  }}
                >
                  <i className="fas fa-file-text mr-2"></i>
                  WhatsApp Platte Tekst
                </Button>
                <Button className="w-full" variant="destructive" onClick={() => deleteNotificationMutation.mutate(id!)}
                  disabled={deleteNotificationMutation.isPending}
                >
                  <i className="fas fa-trash mr-2"></i>
                  Verwijderen
                </Button>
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