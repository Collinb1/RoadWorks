import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, useLocation } from "wouter";
import { useState, useEffect, useCallback } from "react";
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
import { Checkbox } from "@/components/ui/checkbox";
import { FormField, FormItem, FormLabel } from "@/components/ui/form";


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
  const [editableTemplate, setEditableTemplate] = useState("");
  const [todoList, setTodoList] = useState<Array<{
    id: string;
    text: string;
    completed: boolean;
    createdAt: string;
  }>>([]);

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
    if (markers && Array.isArray(markers) && markers.length > 0) {
      const formattedMarkers = markers.map((marker: any) => ({
        id: marker.id,
        coordinates: [parseFloat(marker.latitude), parseFloat(marker.longitude)] as [number, number],
        description: marker.description,
        icon: marker.markerType || 'info'
      }));
      setManualMarkers(formattedMarkers);
    }
  }, [markers.length]);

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

  // Query to fetch WhatsApp template from JSON feed API
  const { data: whatsappData, isLoading: whatsappLoading, refetch: refetchTemplate } = useQuery({
    queryKey: [`/api/public/notifications/${id}/whatsapp`],
    enabled: !!notification,
  });

  // Fetch todos
  const { data: todos = [], isLoading: todosLoading } = useQuery<Array<{
    id: string;
    text: string;
    completed: boolean;
    createdAt: string;
    notificationId: string;
  }>>({
    queryKey: [`/api/notifications/${id}/todos`],
    enabled: !!id,
  });

  // Create todo mutation
  const createTodoMutation = useMutation({
    mutationFn: async (text: string) => {
      const response = await fetch(`/api/notifications/${id}/todos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text }),
      });
      if (!response.ok) {
        throw new Error('Failed to create todo');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/notifications/${id}/todos`] });
      toast({
        title: "Taak toegevoegd",
        description: "Taak is succesvol opgeslagen.",
      });
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon taak niet opslaan: " + error.message,
        variant: "destructive",
      });
    },
  });

  // Update todo mutation
  const updateTodoMutation = useMutation({
    mutationFn: async ({ id: todoId, completed }: { id: string; completed: boolean }) => {
      const response = await fetch(`/api/todos/${todoId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ completed }),
      });
      if (!response.ok) {
        throw new Error('Failed to update todo');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/notifications/${id}/todos`] });
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon taak niet bijwerken: " + error.message,
        variant: "destructive",
      });
    },
  });

  // Delete todo mutation
  const deleteTodoMutation = useMutation({
    mutationFn: async (todoId: string) => {
      const response = await fetch(`/api/todos/${todoId}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        throw new Error('Failed to delete todo');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/notifications/${id}/todos`] });
      toast({
        title: "Taak verwijderd",
        description: "Taak is succesvol verwijderd.",
      });
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon taak niet verwijderen: " + error.message,
        variant: "destructive",
      });
    },
  });

  // Save WhatsApp template mutation
  const saveWhatsAppTemplateMutation = useMutation({
    mutationFn: async (template: string) => {
      const response = await fetch(`/api/notifications/${id}/whatsapp-template`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.JSON.stringify({ template }),
      });
      if (!response.ok) {
        throw new Error('Failed to save WhatsApp template');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/notifications/${id}`] });
      toast({
        title: "Template opgeslagen",
        description: "WhatsApp template is succesvol opgeslagen.",
      });
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon template niet opslaan: " + error.message,
        variant: "destructive",
      });
    },
  });

  // Initialize WhatsApp template - prefer stored template from notification, fallback to JSON feed
  useEffect(() => {
    if (notification && !editableTemplate) {
      // First try to use the stored whatsappTemplate from the notification
      if (notification.whatsappTemplate) {
        setEditableTemplate(notification.whatsappTemplate);
      }
      // Fallback to JSON feed template if no stored template
      else if (whatsappData && whatsappData.message) {
        setEditableTemplate(whatsappData.message);
      }
    }
  }, [notification, whatsappData, editableTemplate]);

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
    mutationFn: useCallback(async ({ id, status }: { id: string; status: string }) => {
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
    }, []),
    onSuccess: useCallback(() => {
      toast({
        title: "Succes",
        description: "Status succesvol bijgewerkt",
      });
      queryClient.invalidateQueries({ queryKey: [`/api/notifications/${id}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
    }, [toast, queryClient, id]),
    onError: useCallback((error: Error) => {
      toast({
        title: "Fout",
        description: "Kon status niet bijwerken: " + error.message,
        variant: "destructive",
      });
    }, [toast]),
  });

  const deleteNotificationMutation = useMutation({
    mutationFn: useCallback(async (id: string) => {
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
    }, []),
    onSuccess: useCallback(() => {
      toast({
        title: "Succes",
        description: "Melding succesvol verwijderd",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setLocation("/dashboard");
    }, [toast, queryClient, setLocation]),
    onError: useCallback((error: Error) => {
      toast({
        title: "Fout",
        description: "Kon melding niet verwijderen: " + error.message,
        variant: "destructive",
      });
    }, [toast]),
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

  // Mutation to update notification, including navigationProcessed
  const updateNotificationMutation = useMutation({
    mutationFn: async ({ id, navigationProcessed }: { id: string; navigationProcessed: boolean }) => {
      const response = await fetch(`/api/notifications/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ navigationProcessed }),
      });
      if (!response.ok) {
        throw new Error('Failed to update notification');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/notifications/${id}`] });
      toast({
        title: "Melding bijgewerkt",
        description: "De status van de melding is succesvol bijgewerkt.",
      });
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon melding niet bijwerken: " + error.message,
        variant: "destructive",
      });
    },
  });


  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto py-6 px-4">
        <div className="text-center">Melding laden...</div>
      </div>
    );
  }

  if (error || !notification) {
    return (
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
    <div className="max-w-6xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <Button variant="ghost" onClick={() => setLocation('/dashboard')} className="text-primary">
              <i className="fas fa-arrow-left mr-2"></i>
              Terug naar Dashboard
            </Button>
            <div className="flex items-center space-x-2">
              <Button
                variant="outline"
                onClick={() => {
                  const publicUrl = `${window.location.protocol}//${window.location.host}/public/notification/${notification.id}`;
                  window.open(publicUrl, '_blank');
                }}
                className="bg-blue-50 hover:bg-blue-100 border-blue-300 text-blue-700"
              >
                <i className="fas fa-external-link-alt mr-2"></i>
                Publieke Pagina
              </Button>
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
                    />
                  </div>
                  <div className="mt-3 text-sm text-muted-foreground">
                    <div className="flex justify-between items-center">
                      <span>Locatie op kaart</span>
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

                {/* WhatsApp Template Example */}
                <div className="mt-6 border-t pt-6">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="font-medium text-green-600">
                      <i className="fab fa-whatsapp mr-2"></i>
                      WhatsApp Template Voorbeeld
                    </h4>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          // First try stored template, then JSON feed
                          if (notification?.whatsappTemplate) {
                            setEditableTemplate(notification.whatsappTemplate);
                            toast({
                              title: "Template vernieuwd",
                              description: "WhatsApp template is vernieuwd vanuit de opgeslagen AI template.",
                            });
                          } else {
                            await refetchTemplate();
                            if (whatsappData && whatsappData.message) {
                              setEditableTemplate(whatsappData.message);
                              toast({
                                title: "Template vernieuwd",
                                description: "WhatsApp template is opgehaald uit de JSON feed.",
                              });
                            }
                          }
                        }}
                      >
                        <i className="fas fa-sync mr-1"></i>
                        Vernieuwen
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <textarea
                      value={editableTemplate}
                      onChange={(e) => setEditableTemplate(e.target.value)}
                      className="w-full h-48 p-3 border border-gray-300 rounded-md font-mono text-sm resize-y bg-gray-50"
                      placeholder="WhatsApp template wordt geladen..."
                    />

                    <div className="flex flex-col sm:flex-row gap-2">
                      <Button
                        className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
                        onClick={() => saveWhatsAppTemplateMutation.mutate(editableTemplate)}
                        disabled={saveWhatsAppTemplateMutation.isPending}
                      >
                        <i className="fas fa-save mr-2"></i>
                        {saveWhatsAppTemplateMutation.isPending ? 'Opslaan...' : 'Opslaan Template'}
                      </Button>

                      <Button
                        className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                        onClick={() => {
                          navigator.clipboard.writeText(editableTemplate).then(() => {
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
                          const encodedMessage = encodeURIComponent(editableTemplate);
                          const whatsappUrl = `https://wa.me/?text=${encodedMessage}`;
                          window.open(whatsappUrl, '_blank');
                        }}
                      >
                        <i className="fab fa-whatsapp mr-2"></i>
                        Open in WhatsApp
                      </Button>
                    </div>


                  </div>

                  {/* Todo List Section */}
                  <div className="mt-6 border-t pt-6">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="font-medium text-orange-600">
                        <i className="fas fa-tasks mr-2"></i>
                        To-Do Lijst voor deze melding
                      </h4>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const newTask = prompt("Nieuwe taak:");
                          if (newTask && newTask.trim()) {
                            createTodoMutation.mutate(newTask.trim());
                          }
                        }}
                      >
                        <i className="fas fa-plus mr-1"></i>
                        Taak Toevoegen
                      </Button>
                    </div>

                    <div className="space-y-2">
                      {todos.length > 0 ? (
                        todos.map((todo) => (
                          <div key={todo.id} className="flex items-center gap-3 p-3 border border-gray-200 rounded-md bg-gray-50">
                            <input
                              type="checkbox"
                              checked={todo.completed}
                              onChange={(e) => {
                                updateTodoMutation.mutate({ id: todo.id, completed: e.target.checked });
                              }}
                              className="h-4 w-4 text-orange-600 focus:ring-orange-500 border-gray-300 rounded"
                            />
                            <span
                              className={`flex-1 text-sm ${
                                todo.completed
                                  ? 'line-through text-gray-500'
                                  : 'text-gray-900'
                              }`}
                            >
                              {todo.text}
                            </span>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                if (window.confirm(`Weet je zeker dat je "${todo.text}" wilt verwijderen?`)) {
                                  deleteTodoMutation.mutate(todo.id);
                                }
                              }}
                              className="text-red-500 hover:text-red-700 h-8 w-8 p-0"
                            >
                              <i className="fas fa-trash text-xs"></i>
                            </Button>
                          </div>
                        ))
                      ) : (
                        <div className="text-center py-6 text-gray-500">
                          <i className="fas fa-clipboard-list text-2xl mb-2"></i>
                          <p className="text-sm">Geen taken toegevoegd</p>
                          <p className="text-xs text-gray-400 mt-1">
                            Klik op "Taak Toevoegen" om een nieuwe taak toe te voegen
                          </p>
                        </div>
                      )}

                      {todos.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-gray-200">
                          <div className="flex justify-between items-center text-xs text-gray-500">
                            <span>
                              {todos.filter(t => t.completed).length} van {todos.length} taken voltooid
                            </span>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                if (window.confirm("Weet je zeker dat je alle voltooide taken wilt verwijderen?")) {
                                  const completedTodos = todos.filter(t => t.completed);
                                  completedTodos.forEach(todo => deleteTodoMutation.mutate(todo.id));
                                }
                              }}
                              className="text-gray-400 hover:text-gray-600 text-xs h-6"
                              disabled={todos.filter(t => t.completed).length === 0}
                            >
                              <i className="fas fa-broom mr-1"></i>
                              Voltooide wissen
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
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

                <div className="flex items-center space-x-2 p-3 bg-blue-50 rounded-md border border-blue-200">
                  <Checkbox
                    id="navigationProcessed"
                    checked={notification.navigationProcessed || false}
                    onCheckedChange={(checked) => {
                      updateNotificationMutation.mutate({
                        id: id!,
                        navigationProcessed: checked as boolean
                      });
                    }}
                    disabled={updateNotificationMutation.isPending}
                  />
                  <label htmlFor="navigationProcessed" className="text-sm font-medium text-blue-800 cursor-pointer">
                    Werkzaamheden verwerkt in navigatie
                  </label>
                  <div className="ml-auto">
                    <i className="fas fa-route text-blue-600"></i>
                  </div>
                </div>

                <Button
                  className="w-full"
                  variant="outline"
                  onClick={() => setLocation(`/notifications/${id}/edit`)}
                >
                  <i className="fas fa-edit mr-2"></i>
                  Bewerken
                </Button>

                <Button className="w-full" variant="outline">
                  <i className="fas fa-file-pdf mr-2"></i>
                  PDF Export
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
  );
}