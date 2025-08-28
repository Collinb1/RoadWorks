import { useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useParams, useLocation } from "wouter";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import MapComponent from "@/components/MapComponent";
import GeocodingService from "@/lib/geocoding";
import { ObjectUploader } from "@/components/ObjectUploader";
import GoogleCalendarManager from "@/components/GoogleCalendarManager";
import type { Notification, Document } from "@shared/schema";

// Component to show existing documents
function ExistingDocuments({ notificationId }: { notificationId?: string }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: documents, isLoading } = useQuery<Document[]>({
    queryKey: [`/api/notifications/${notificationId}/documents`],
    enabled: !!notificationId,
  });

  const deleteDocumentMutation = useMutation({
    mutationFn: async (documentId: string) => {
      const response = await fetch(`/api/documents/${documentId}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        throw new Error('Kon document niet verwijderen');
      }
    },
    onSuccess: () => {
      toast({
        title: "Document verwijderd",
        description: "Het document is succesvol verwijderd",
      });
      // Refresh documents list
      queryClient.invalidateQueries({ queryKey: [`/api/notifications/${notificationId}/documents`] });
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon document niet verwijderen: " + error.message,
        variant: "destructive",
      });
    },
  });

  const handleDeleteDocument = (documentId: string, documentName: string) => {
    if (window.confirm(`Weet je zeker dat je "${documentName}" wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt.`)) {
      deleteDocumentMutation.mutate(documentId);
    }
  };

  if (isLoading) {
    return <div className="text-sm text-muted-foreground">Documenten laden...</div>;
  }

  if (!documents || documents.length === 0) {
    return <div className="text-sm text-muted-foreground">Nog geen documenten gekoppeld</div>;
  }

  return (
    <div>
      <h4 className="text-sm font-medium mb-2">Bestaande documenten ({documents.length})</h4>
      <div className="space-y-2">
        {documents.map((document) => (
          <div key={document.id} className="flex items-center justify-between p-2 border rounded-lg">
            <div className="flex items-center space-x-2">
              <i className="fas fa-file-alt text-muted-foreground text-sm"></i>
              <div>
                <div className="text-sm font-medium">{document.originalName || document.name}</div>
                <div className="text-xs text-muted-foreground">
                  {document.originalName && document.originalName !== document.name && (
                    <span>ID: {document.name} • </span>
                  )}
                  {document.size && `${Math.round(parseInt(document.size) / 1024)} KB`}
                </div>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.open(`/d/${document.id}`, '_blank')}
              >
                <i className="fas fa-download mr-1"></i>
                Download
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleDeleteDocument(document.id, document.originalName || document.name)}
                disabled={deleteDocumentMutation.isPending}
                className="text-red-600 hover:text-red-700 hover:bg-red-50"
              >
                {deleteDocumentMutation.isPending ? (
                  <i className="fas fa-spinner fa-spin"></i>
                ) : (
                  <i className="fas fa-trash"></i>
                )}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const notificationSchema = z.object({
  title: z.string().min(1, "Titel is verplicht"),
  description: z.string().optional(),
  location: z.string().min(1, "Locatie is verplicht"),
  startDate: z.string().min(1, "Startdatum is verplicht"),
  endDate: z.string().min(1, "Einddatum is verplicht"),
  workType: z.string().min(1, "Soort werkzaamheden is verplicht").max(255, "Soort werkzaamheden mag maximaal 255 karakters zijn"),
  alternativeRoute: z.string().optional(),
  specialNotes: z.string().optional(),
  emergencyServicesAccess: z.string().default(""),
  latitude: z.string().optional(),
  longitude: z.string().optional(),
  status: z.string().optional(),
});

export default function EditNotification() {
  const { id } = useParams();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const [selectedCoordinates, setSelectedCoordinates] = useState<{ lat: number; lng: number } | null>(null);
  const [roadLines, setRoadLines] = useState<Array<{ id: string; coordinates: [number, number][]; description?: string }>>([]);
  const [addressSearch, setAddressSearch] = useState("");
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [manualMarkers, setManualMarkers] = useState<Array<{ id: string; coordinates: [number, number]; description: string; icon?: string }>>([]);

  const handleLineAdd = (coordinates: [number, number][]) => {
    // Convert coordinates to the road line format
    const newLine = {
      id: `line-${Date.now()}`,
      coordinates,
      description: "Nieuwe route"
    };
    setRoadLines(prev => [...prev, newLine]);
  };

  // Create marker mutation
  const createMarkerMutation = useMutation({
    mutationFn: async (markerData: { coordinates: [number, number]; type: string; description?: string }) => {
      const response = await apiRequest("POST", "/api/markers", {
        notificationId: id,
        latitude: markerData.coordinates[0].toString(),
        longitude: markerData.coordinates[1].toString(),
        description: markerData.description || `${markerData.type} marker`,
        markerType: markerData.type,
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/notifications/${id}/markers`] });
    },
    onError: (error) => {
      console.error("Failed to create marker:", error);
      toast({
        title: "Fout",
        description: "Kon marker niet toevoegen",
        variant: "destructive",
      });
    },
  });

  // Delete marker mutation
  const deleteMarkerMutation = useMutation({
    mutationFn: async (markerId: string) => {
      await apiRequest("DELETE", `/api/markers/${markerId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/notifications/${id}/markers`] });
    },
    onError: (error) => {
      console.error("Failed to delete marker:", error);
      toast({
        title: "Fout",
        description: "Kon marker niet verwijderen",
        variant: "destructive",
      });
    },
  });

  const handleMarkerRemove = (markerId: string) => {
    deleteMarkerMutation.mutate(markerId, {
      onSuccess: () => {
        toast({
          title: "Marker verwijderd",
          description: "De marker is verwijderd van de kaart",
        });
      },
      onError: (error) => {
        console.error("Failed to delete marker:", error);
        toast({
          title: "Fout",
          description: "Kon marker niet verwijderen",
          variant: "destructive",
        });
      }
    });
  };

  const { data: notification, isLoading, error } = useQuery<Notification>({
    queryKey: [`/api/notifications/${id}`],
  });

  // Query to fetch markers for this notification
  const { data: markers = [] } = useQuery({
    queryKey: [`/api/notifications/${id}/markers`],
    enabled: !!id,
    staleTime: 0, // Always refetch to ensure fresh data
  });

  const form = useForm<z.infer<typeof notificationSchema>>({
    resolver: zodResolver(notificationSchema),
    defaultValues: {
      title: "",
      description: "",
      location: "",
      startDate: "",
      endDate: "",
      workType: "",
      alternativeRoute: "",
      specialNotes: "",
      emergencyServicesAccess: "",
      latitude: "",
      longitude: "",
      status: "active",
    },
  });

  useEffect(() => {
    if (notification) {
      const startDate = notification.startDate ? new Date(notification.startDate).toISOString().slice(0, 16) : "";
      const endDate = notification.endDate ? new Date(notification.endDate).toISOString().slice(0, 16) : "";

      form.reset({
        title: notification.title || "",
        description: notification.description || "",
        location: notification.location || "",
        startDate,
        endDate,
        workType: notification.workType || "",
        alternativeRoute: notification.alternativeRoute || "",
        specialNotes: notification.specialNotes || "",
        emergencyServicesAccess: notification.emergencyServicesAccess ?? "",
        latitude: notification.latitude || "",
        longitude: notification.longitude || "",
        status: notification.status || "active",
      });

      if (notification.latitude && notification.longitude) {
        setSelectedCoordinates({
          lat: parseFloat(notification.latitude),
          lng: parseFloat(notification.longitude)
        });
      }
    }
  }, [notification, form]);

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

  const updateNotificationMutation = useMutation({
    mutationFn: async (data: z.infer<typeof notificationSchema>) => {
      const formattedData = {
        ...data,
        startDate: new Date(data.startDate),
        endDate: new Date(data.endDate),
        latitude: data.latitude || selectedCoordinates?.lat?.toString(),
        longitude: data.longitude || selectedCoordinates?.lng?.toString(),
        // Remove route field since it's not part of the notification schema
      };

      return await apiRequest("PUT", `/api/notifications/${id}`, formattedData);
    },
    onSuccess: () => {
      toast({
        title: "Succes",
        description: "Melding succesvol bijgewerkt",
      });
      queryClient.invalidateQueries({ queryKey: [`/api/notifications/${id}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setLocation('/dashboard');
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon melding niet bijwerken: " + error.message,
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: z.infer<typeof notificationSchema>) => {
    updateNotificationMutation.mutate(data);
  };

  const handleMapClick = (coordinates: { lat: number; lng: number }) => {
    setSelectedCoordinates(coordinates);
    form.setValue("latitude", coordinates.lat.toString());
    form.setValue("longitude", coordinates.lng.toString());
  };

  const handleAddressSearch = async () => {
    if (!addressSearch.trim()) {
      toast({
        title: "Fout",
        description: "Voer een adres in om te zoeken",
        variant: "destructive",
      });
      return;
    }

    setIsGeocoding(true);
    try {
      const result = await GeocodingService.geocodeAddress(addressSearch);

      if (result) {
        setSelectedCoordinates({ lat: result.lat, lng: result.lng });
        form.setValue("latitude", result.lat.toString());
        form.setValue("longitude", result.lng.toString());

        toast({
          title: "Adres gevonden!",
          description: `Coördinaten: ${result.lat.toFixed(6)}, ${result.lng.toFixed(6)}`,
        });
      } else {
        toast({
          title: "Adres niet gevonden",
          description: "Controleer het adres en probeer het opnieuw",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Geocoding error:', error);
      toast({
        title: "Fout bij zoeken",
        description: "Er is een fout opgetreden bij het zoeken naar het adres",
        variant: "destructive",
      });
    } finally {
      setIsGeocoding(false);
    }
  };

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

  const workTypes = [
    { value: "asfaltering", label: "Asfaltering" },
    { value: "reparatie", label: "Reparatie" },
    { value: "onderhoud", label: "Onderhoud" },
    { value: "renovatie", label: "Renovatie" },
    { value: "rioolwerkzaamheden", label: "Rioolwerkzaamheden" },
    { value: "waterleiding", label: "Waterleiding" },
    { value: "gasleiding", label: "Gasleiding" },
    { value: "elektriciteit", label: "Elektriciteit" },
    { value: "overig", label: "Overig" },
  ];

  const statusOptions = [
    { value: "active", label: "Actief" },
    { value: "planned", label: "Gepland" },
    { value: "completed", label: "Voltooid" },
    { value: "cancelled", label: "Geannuleerd" },
  ];

  return (
    <Layout>
      <div className="max-w-6xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <Button variant="ghost" onClick={() => setLocation(`/notifications/${id}`)} className="text-primary">
              <i className="fas fa-arrow-left mr-2"></i>
              Terug naar melding
            </Button>
          </div>
          <h1 className="text-3xl font-bold text-gray-900">Melding bewerken</h1>
          <p className="mt-2 text-gray-600">Pas de gegevens van de wegwerkzaamheden aan</p>
        </div>

        {/* Map Section - Full Width */}
        <div className="mb-8">
          <Card>
            <CardHeader>
              <CardTitle>Locatie op Kaart</CardTitle>
            </CardHeader>
            <CardContent>
              {/* Address Search */}
              <div className="mb-4 space-y-2">
                <label className="text-sm font-medium">Zoek op adres</label>
                <div className="flex gap-2">
                  <Input
                    placeholder="Bijv. Hoofdstraat 123, Amsterdam"
                    value={addressSearch}
                    onChange={(e) => setAddressSearch(e.target.value)}
                    onKeyPress={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddressSearch();
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleAddressSearch}
                    disabled={isGeocoding}
                  >
                    {isGeocoding ? (
                      <i className="fas fa-spinner fa-spin"></i>
                    ) : (
                      <i className="fas fa-search"></i>
                    )}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Voer een adres in om automatisch de coördinaten te vinden
                </p>
              </div>

              <div className="h-96 rounded-lg overflow-hidden">
                <MapComponent
                  onMapClick={handleMapClick}
                  selectedCoordinates={selectedCoordinates}
                  notifications={notification ? [notification] : []}
                  roadLines={roadLines}
                  onLineComplete={handleLineAdd}
                  enableManualMarkers={true}
                  manualMarkers={manualMarkers}
                  enableJsonExport={true}
                  onMarkerAdd={(marker) => {
                    // Create the marker in the database
                    createMarkerMutation.mutate(marker, {
                      onSuccess: () => {
                        toast({
                          title: "Marker toegevoegd",
                          description: `${marker.description || marker.type + ' marker'} is toegevoegd op de kaart`,
                        });
                      },
                      onError: (error) => {
                        console.error("Failed to create marker:", error);
                        toast({
                          title: "Fout",
                          description: "Kon marker niet toevoegen",
                          variant: "destructive",
                        });
                      }
                    });
                  }}
                  onMarkerRemove={handleMarkerRemove}
                />
              </div>
              <div className="mt-3 text-sm text-muted-foreground">
                <div className="flex justify-between items-center">
                  <span>Klik om werklocatie aan te passen of gebruik de kaart tools</span>
                  {manualMarkers.length > 0 && (
                    <span className="text-blue-600 font-medium">
                      {manualMarkers.length} handmatige marker(s)
                    </span>
                  )}
                </div>
                {manualMarkers.length > 0 && (
                  <div className="mt-2 p-2 bg-gray-50 rounded border">
                    <div className="text-xs font-medium mb-1">Geplaatste markers:</div>
                    {manualMarkers.map((marker) => (
                      <div key={marker.id} className="text-xs text-gray-600 flex items-center justify-between">
                        <span>{marker.description} ({marker.coordinates[0].toFixed(5)}, {marker.coordinates[1].toFixed(5)})</span>
                        <button
                          onClick={() => handleMarkerRemove(marker.id)}
                          className="text-red-600 hover:text-red-800 ml-2"
                          title="Marker verwijderen"
                        >
                          <i className="fas fa-times text-xs"></i>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Form */}
          <Card>
            <CardHeader>
              <CardTitle>Melding Details</CardTitle>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                  <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Titel *</FormLabel>
                        <FormControl>
                          <Input placeholder="Bijv. Wegwerkzaamheden Hoofdstraat" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="location"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Locatie *</FormLabel>
                        <FormControl>
                          <Input placeholder="Bijv. Hoofdstraat 120-150, Amsterdam" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="workType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Soort Werkzaamheden *</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Selecteer soort werkzaamheden" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {workTypes.map((type) => (
                              <SelectItem key={type.value} value={type.value}>
                                {type.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="status"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Status *</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Selecteer status" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="active">Actief</SelectItem>
                            <SelectItem value="planned">Gepland</SelectItem>
                            <SelectItem value="completed">Voltooid</SelectItem>
                            <SelectItem value="cancelled">Geannuleerd</SelectItem>
                            <SelectItem value="reviewing">Beoordelen</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="startDate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Startdatum *</FormLabel>
                          <FormControl>
                            <Input type="datetime-local" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="endDate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Einddatum *</FormLabel>
                          <FormControl>
                            <Input type="datetime-local" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Beschrijving</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Uitgebreide beschrijving van de werkzaamheden"
                            className="min-h-[100px]"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="alternativeRoute"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Alternatieve Route</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Beschrijf de alternatieve route voor verkeer"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="specialNotes"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Bijzonderheden</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Bijv. éénrichtingsafsluiting, alleen voor fietsers toegankelijk, hinder voor OV"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="emergencyServicesAccess"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Toegang hulpdiensten</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Beschrijf de toegankelijkheid voor nood- en hulpdiensten (bijv. 'Volledige toegang via parallelweg' of 'Geen toegang tussen 09:00-17:00')"
                            {...field}
                            data-testid="textarea-emergency-access"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {selectedCoordinates && (
                    <div className="text-sm text-muted-foreground">
                      <p>Geselecteerde coördinaten:</p>
                      <p>Breedtegraad: {selectedCoordinates.lat.toFixed(6)}</p>
                      <p>Lengtegraad: {selectedCoordinates.lng.toFixed(6)}</p>
                    </div>
                  )}

                  <div className="flex gap-4">
                    <Button
                      type="submit"
                      disabled={updateNotificationMutation.isPending}
                    >
                      {updateNotificationMutation.isPending ? (
                        <>
                          <i className="fas fa-spinner fa-spin mr-2"></i>
                          Bezig met opslaan...
                        </>
                      ) : (
                        <>
                          <i className="fas fa-save mr-2"></i>
                          Wijzigingen Opslaan
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={async () => {
                        try {
                          const response = await fetch('/api/feed/map');
                          const mapData = await response.json();

                          // Create downloadable JSON file
                          const dataStr = JSON.stringify(mapData, null, 2);
                          const dataBlob = new Blob([dataStr], { type: 'application/json' });
                          const url = URL.createObjectURL(dataBlob);

                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `wegbeheer-kaart-data-${new Date().toISOString().split('T')[0]}.json`;
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                          URL.revokeObjectURL(url);
                        } catch (error) {
                          console.error('JSON export failed:', error);
                        }
                      }}
                      title="Kaartgegevens exporteren als JSON"
                    >
                      <i className="fas fa-code mr-2"></i>
                      Export JSON
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setLocation('/dashboard')}
                    >
                      Annuleren
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>

          {/* Document Upload and Management */}
          <Card>
            <CardHeader>
              <CardTitle>Documenten Beheer</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Show existing documents */}
              <ExistingDocuments notificationId={id} />

              {/* Upload new documents */}
              <div>
                <h4 className="text-sm font-medium mb-2">Nieuwe documenten uploaden</h4>
                <ObjectUploader
                maxNumberOfFiles={5}
                maxFileSize={10485760} // 10MB
                onGetUploadParameters={async () => {
                  const response = await apiRequest("POST", "/api/objects/upload");
                  const data = await response.json();
                  return {
                    method: "PUT" as const,
                    url: data.uploadURL,
                  };
                }}
                onComplete={async (result) => {
                  if (!id) {
                    toast({
                      title: "Fout",
                      description: "Kan documenten niet koppelen: melding ID ontbreekt",
                      variant: "destructive",
                    });
                    return;
                  }

                  try {
                    // Create document records for uploaded files
                    for (const uploadedFile of result.successful) {
                      // Extract the upload URL without query parameters
                      const uploadUrl = uploadedFile.uploadURL.split('?')[0];

                      await apiRequest("POST", "/api/documents", {
                        name: uploadedFile.fileName || "Onbekend Document",
                        originalName: uploadedFile.fileName || "Onbekend Document",
                        notificationId: id,
                        objectUrl: uploadUrl,
                        size: uploadedFile.fileSize ? uploadedFile.fileSize.toString() : undefined,
                      });
                    }

                    toast({
                      title: "Documenten geüpload",
                      description: `${result.successful.length} bestand(en) succesvol geüpload en gekoppeld`,
                    });

                    // Refresh queries to show new documents
                    queryClient.invalidateQueries({ queryKey: [`/api/notifications/${id}/documents`] });
                    queryClient.invalidateQueries({ queryKey: [`/api/notifications/${id}`] });
                  } catch (error) {
                    console.error("Error linking uploaded documents:", error);
                    toast({
                      title: "Fout",
                      description: "Documenten geüpload maar koppeling mislukt: " + (error instanceof Error ? error.message : "Onbekende fout"),
                      variant: "destructive",
                    });
                  }
                }}
              >
                <div className="flex items-center gap-2">
                  <i className="fas fa-cloud-upload-alt"></i>
                  <span>Documenten Uploaden</span>
                </div>
              </ObjectUploader>
              </div>
            </CardContent>
          </Card>

          {/* Google Calendar Integration */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold">Google Agenda</h3>
            <GoogleCalendarManager 
              notificationId={id!}
              notificationTitle={form.watch('title') || 'Wegwerkzaamheden'}
            />
          </div>

          <div className="flex justify-end space-x-2">
            <Button type="button" variant="outline" onClick={() => setLocation('/notifications')}>
              Annuleren
            </Button>
            <Button type="submit" disabled={updateMutation.isPending}>
              {updateMutation.isPending ? "Opslaan..." : "Opslaan"}
            </Button>
          </div>
        </form>
      </Form>
</old_str>
</changes>