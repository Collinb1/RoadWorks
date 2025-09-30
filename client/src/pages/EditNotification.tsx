import { useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useParams, useLocation } from "wouter";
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
// import GoogleCalendarManager from "@/components/GoogleCalendarManager"; // Component not available
import type { Notification, Document, WorkTypeCategory } from "@shared/schema";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

// Define ManualMarker type if it's not globally available
type ManualMarker = {
  id: string;
  coordinates: [number, number];
  description: string;
  type: string;
  icon?: string;
};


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
  navigationProcessed: z.boolean().default(false),
  latitude: z.string().optional(),
  longitude: z.string().optional(),
  status: z.string().optional(),
});

export default function EditNotification() {
  const { id } = useParams();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const [showMapModal, setShowMapModal] = useState(false);
  const [selectedCoordinates, setSelectedCoordinates] = useState<{ lat: number; lng: number } | null>(null);
  const [roadLines, setRoadLines] = useState<Array<{ id: string; coordinates: [number, number][]; color?: string; description?: string }>>([]);
  const [manualMarkers, setManualMarkers] = useState<Array<ManualMarker>>([]);
  const [addressSearch, setAddressSearch] = useState("");
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);

  // Category form
  const categorySchema = z.object({
    name: z.string().min(1, "Naam is verplicht"),
    value: z.string().min(1, "Waarde is verplicht"),
    description: z.string().optional(),
  });

  const categoryForm = useForm<z.infer<typeof categorySchema>>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: "",
      value: "",
      description: "",
    },
  });

  // Main form - moved before queries to ensure hook order consistency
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
      navigationProcessed: false,
      latitude: "",
      longitude: "",
      status: "active",
    },
  });

  // Placeholder states for form fields that were previously managed by separate useState hooks
  // These will be managed by react-hook-form now.
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocationField] = useState(""); // Renamed to avoid conflict with useLocation hook
  const [workType, setWorkType] = useState("");
  const [status, setStatus] = useState("active");
  const [emergencyServicesAccess, setEmergencyServicesAccess] = useState("");
  const [alternativeRoute, setAlternativeRoute] = useState("");
  const [areaAffected, setAreaAffected] = useState(""); // Assuming this might be needed based on context, though not in schema directly
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);

  const { data: notification, isLoading, error } = useQuery({
    queryKey: [`/api/notifications/${id}`],
    queryFn: async () => {
      const response = await fetch(`/api/notifications/${id}`);
      if (!response.ok) {
        throw new Error('Notification not found');
      }
      return response.json();
    },
  });

  const { data: workTypes = [] } = useQuery<WorkTypeCategory[]>({
    queryKey: ["/api/work-type-categories"],
  });

  const { data: documents = [] } = useQuery<Document[]>({
    queryKey: [`/api/notifications/${id}/documents`],
    enabled: !!id,
  });

  // All hooks must be called before any conditional returns
  const updateNotificationMutation = useMutation({
    mutationFn: async (data: z.infer<typeof notificationSchema>) => {
      const processedData = { ...data };
      if (processedData.startDate) {
        processedData.startDate = new Date(processedData.startDate).toISOString();
      }
      if (processedData.endDate) {
        processedData.endDate = new Date(processedData.endDate).toISOString();
      }

      const response = await apiRequest("PUT", `/api/notifications/${id}`, processedData);
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Melding bijgewerkt",
        description: "De wijzigingen zijn succesvol opgeslagen",
      });
      queryClient.invalidateQueries({ queryKey: [`/api/notifications/${id}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      setLocation(`/notifications/${id}`);
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon melding niet bijwerken: " + error.message,
        variant: "destructive",
      });
    },
  });

  const createCategoryMutation = useMutation({
    mutationFn: async (data: z.infer<typeof categorySchema>) => {
      const response = await apiRequest("POST", "/api/work-type-categories", data);
      return response.json();
    },
    onSuccess: (newCategory) => {
      toast({
        title: "Categorie toegevoegd",
        description: `Categorie ${newCategory.name} is succesvol toegevoegd`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/work-type-categories"] });
      form.setValue("workType", newCategory.value);
      setCategoryDialogOpen(false);
      categoryForm.reset();
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon categorie niet toevoegen: " + error.message,
        variant: "destructive",
      });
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
        navigationProcessed: notification.navigationProcessed || false,
        latitude: notification.latitude || "",
        longitude: notification.longitude || "",
        status: notification.status || "active",
      });

      if (notification.workType) {
        form.setValue("workType", notification.workType);
      }

      if (notification.latitude && notification.longitude) {
        setSelectedCoordinates({
          lat: parseFloat(notification.latitude),
          lng: parseFloat(notification.longitude)
        });
      }
    }
  }, [notification, form, workTypes]);

  // Load existing notification data
  useEffect(() => {
    if (id && notification) {
      setTitle(notification.title);
      setDescription(notification.description || "");
      setLocationField(notification.location || ""); // Use setLocationField
      setWorkType(notification.workType || "");
      setStatus(notification.status || "active");
      setEmergencyServicesAccess(notification.emergencyServicesAccess || "");
      setAlternativeRoute(notification.alternativeRoute || "");
      setAreaAffected(notification.areaAffected || "");

      if (notification.startDate) {
        setStartDate(new Date(notification.startDate));
      }

      if (notification.endDate) {
        setEndDate(new Date(notification.endDate));
      }

      if (notification.latitude && notification.longitude) {
        const lat = parseFloat(notification.latitude);
        const lng = parseFloat(notification.longitude);
        if (!isNaN(lat) && !isNaN(lng)) {
          setSelectedCoordinates({ lat, lng });
        }
      }
    }
  }, [id, notification]);

  // Load existing markers
  useEffect(() => {
    if (id) {
      const loadMarkers = async () => {
        try {
          const response = await fetch(`/api/notifications/${id}/markers`);
          if (response.ok) {
            const markers = await response.json();
            const formattedMarkers = markers.map((marker: any) => ({
              id: marker.id,
              coordinates: [parseFloat(marker.latitude), parseFloat(marker.longitude)] as [number, number],
              description: marker.description,
              type: marker.markerType,
              icon: marker.markerType
            }));
            setManualMarkers(formattedMarkers);
          }
        } catch (error) {
          console.error('Error loading markers:', error);
        }
      };
      loadMarkers();
    }
  }, [id]);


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
            <h2 className="text-xl font-semibold mb-2">Melding niet gevonden</h2>
            <p className="text-gray-600 mb-4">
              De melding die u zoekt bestaat niet of is mogelijk verwijderd.
            </p>
            <Button onClick={() => setLocation('/notifications')}>
              Terug naar overzicht
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Hooks moved before conditional returns - removed from here

  const onSubmit = (data: z.infer<typeof notificationSchema>) => {
    updateNotificationMutation.mutate(data);
  };

  const onCategoryFormSubmit = (data: z.infer<typeof categorySchema>) => {
    createCategoryMutation.mutate(data);
  };

  const handleMapClick = (coordinates: { lat: number; lng: number }) => {
    setSelectedCoordinates(coordinates);
    form.setValue("latitude", coordinates.lat.toString());
    form.setValue("longitude", coordinates.lng.toString());
  };

  const handleLineComplete = (coordinates: [number, number][]) => {
    const newLine = {
      id: `line-${Date.now()}`,
      coordinates,
      color: '#ef4444',
      description: 'Wegwerkzaamheden route'
    };
    setRoadLines(prev => [...prev, newLine]);
  };

  const handleMarkerAdd = async (marker: { coordinates: [number, number]; type: string; description?: string }) => {
    console.log('Adding marker in EditNotification:', marker);

    if (!id) return;

    try {
      const response = await fetch(`/api/notifications/${id}/markers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          latitude: marker.coordinates[0],
          longitude: marker.coordinates[1],
          description: marker.description || 'Marker',
          markerType: marker.type
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to save marker');
      }

      const savedMarker = await response.json();

      const newMarker: ManualMarker = {
        id: savedMarker.id,
        coordinates: marker.coordinates,
        description: marker.description || 'Marker',
        type: marker.type,
        icon: marker.type
      };

      setManualMarkers(prev => [...prev, newMarker]);
      console.log('Added and saved manual marker:', newMarker);

      toast({
        title: "Marker opgeslagen",
        description: "Marker is succesvol toegevoegd en opgeslagen.",
      });
    } catch (error) {
      console.error('Error saving marker:', error);
      toast({
        title: "Fout",
        description: "Kon marker niet opslaan. Probeer het opnieuw.",
        variant: "destructive",
      });
    }
  };

  const handleMarkerRemove = async (markerId: string) => {
    try {
      const response = await fetch(`/api/markers/${markerId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to delete marker');
      }

      setManualMarkers(prev => prev.filter(marker => marker.id !== markerId));

      toast({
        title: "Marker verwijderd",
        description: "Marker is succesvol verwijderd.",
      });
    } catch (error) {
      console.error('Error deleting marker:', error);
      toast({
        title: "Fout",
        description: "Kon marker niet verwijderen. Probeer het opnieuw.",
        variant: "destructive",
      });
    }
  };

  const statusOptions = [
    { value: "active", label: "Actief" },
    { value: "planned", label: "Gepland" },
    { value: "completed", label: "Voltooid" },
    { value: "cancelled", label: "Geannuleerd" },
  ];

  return (
    <div className="max-w-6xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <Button variant="ghost" onClick={() => setLocation('/notifications')} className="text-primary">
              <i className="fas fa-arrow-left mr-2"></i>
              Terug naar melding
            </Button>
          </div>
          <h1 className="text-3xl font-bold text-gray-900">Melding bewerken</h1>
          <p className="mt-2 text-gray-600">Pas de gegevens van de wegwerkzaamheden aan</p>
        </div>

        {/* Map Section - Full Width at Top */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Locatie op Kaart</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-96 rounded-lg overflow-hidden">
              <MapComponent
                onMapClick={handleMapClick}
                selectedCoordinates={selectedCoordinates}
                notifications={notification ? [notification] : []}
                enableLineDrawing={true}
                enableManualMarkers={true}
                enableJsonExport={true}
                enableFullInteractivity={true}
                roadLines={roadLines}
                onLineComplete={handleLineComplete}
                manualMarkers={manualMarkers}
                onMarkerAdd={handleMarkerAdd}
                onMarkerRemove={handleMarkerRemove}
                className="w-full h-96"
              />
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              Klik op de kaart om de locatie aan te passen. Gebruik de knoppen rechts om markers toe te voegen.
            </p>
          </CardContent>
        </Card>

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
                            {workTypes.map((type: WorkTypeCategory) => (
                              <SelectItem key={type.value} value={type.value}>
                                {type.name}
                              </SelectItem>
                            ))}
                            <div className="border-t p-2">
                              <Dialog open={categoryDialogOpen} onOpenChange={setCategoryDialogOpen}>
                                <DialogTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="w-full text-left justify-start"
                                  >
                                    <i className="fas fa-plus mr-2"></i>
                                    Nieuwe categorie toevoegen
                                  </Button>
                                </DialogTrigger>
                                <DialogContent className="sm:max-w-[425px]">
                                  <DialogHeader>
                                    <DialogTitle>Nieuwe Categorie Toevoegen</DialogTitle>
                                  </DialogHeader>
                                  <Form {...categoryForm}>
                                    <form onSubmit={categoryForm.handleSubmit(onCategoryFormSubmit)} className="space-y-4">
                                      <FormField
                                        control={categoryForm.control}
                                        name="name"
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Naam *</FormLabel>
                                            <FormControl>
                                              <Input placeholder="Bijv. Asfalteren" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      <FormField
                                        control={categoryForm.control}
                                        name="value"
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Waarde *</FormLabel>
                                            <FormControl>
                                              <Input placeholder="Bijv. asfalteren" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      <FormField
                                        control={categoryForm.control}
                                        name="description"
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Beschrijving</FormLabel>
                                            <FormControl>
                                              <Textarea
                                                placeholder="Korte beschrijving van de werkzaamheden..."
                                                className="resize-none"
                                                rows={3}
                                                {...field}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      <div className="flex justify-end space-x-2">
                                        <Button variant="outline" onClick={() => setCategoryDialogOpen(false)}>
                                          Annuleren
                                        </Button>
                                        <Button type="submit" disabled={createCategoryMutation.isPending}>
                                          {createCategoryMutation.isPending ? "Opslaan..." : "Opslaan"}
                                        </Button>
                                      </div>
                                    </form>
                                  </Form>
                                </DialogContent>
                              </Dialog>
                            </div>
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
                    name="status"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Status</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Selecteer status" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {statusOptions.map((status) => (
                              <SelectItem key={status.value} value={status.value}>
                                {status.label}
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
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Beschrijving</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Uitgebreide beschrijving van de werkzaamheden..."
                            className="resize-none"
                            rows={4}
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
                            placeholder="Beschrijf de alternatieve route voor verkeer..."
                            className="resize-none"
                            rows={3}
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
                        <FormLabel>Bijzondere Opmerkingen</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Eventuele bijzondere opmerkingen of instructies..."
                            className="resize-none"
                            rows={3}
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
                        <FormLabel>Toegang Hulpdiensten</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Informatie over toegang voor ambulance, brandweer, politie..."
                            className="resize-none"
                            rows={2}
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="flex items-center space-x-2 p-3 bg-blue-50 rounded-md border border-blue-200">
                    <Checkbox
                      id="navigationProcessed"
                      checked={form.watch('navigationProcessed') || false}
                      onCheckedChange={(checked) => {
                        form.setValue('navigationProcessed', checked as boolean);
                      }}
                    />
                    <label htmlFor="navigationProcessed" className="text-sm font-medium text-blue-800 cursor-pointer">
                      Werkzaamheden verwerkt in navigatie
                    </label>
                    <div className="ml-auto">
                      <i className="fas fa-route text-blue-600"></i>
                    </div>
                  </div>

                  <div className="flex justify-end space-x-2">
                    <Button type="button" variant="outline" onClick={() => setLocation('/notifications')}>
                      Annuleren
                    </Button>
                    <Button type="submit" disabled={updateNotificationMutation.isPending}>
                      {updateNotificationMutation.isPending ? "Opslaan..." : "Opslaan"}
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>

          {/* Additional Features */}
          <div className="space-y-6">
            {/* Documents */}
            <Card>
              <CardHeader>
                <CardTitle>Documenten</CardTitle>
              </CardHeader>
              <CardContent>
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
                    console.log("Files uploaded:", result);

                    // Attach each uploaded file to the notification
                    const attachResults = [];
                    for (const file of result.successful) {
                      try {
                        const response = await apiRequest("POST", `/api/notifications/${id}/documents`, {
                          uploadURL: file.uploadURL,
                          fileName: file.fileName,
                          fileSize: file.fileSize
                        });
                        attachResults.push({ success: true, fileName: file.fileName });
                      } catch (error) {
                        console.error("Error attaching document:", error);
                        attachResults.push({ success: false, fileName: file.fileName, error });
                      }
                    }

                    const successCount = attachResults.filter(r => r.success).length;
                    const failureCount = attachResults.filter(r => !r.success).length;

                    if (successCount > 0) {
                      toast({
                        title: "Documenten geüpload",
                        description: `${successCount} bestand(en) succesvol geüpload en gekoppeld`,
                      });
                    }

                    if (failureCount > 0) {
                      toast({
                        title: "Fout bij koppelen",
                        description: `${failureCount} bestand(en) geüpload maar niet gekoppeld`,
                        variant: "destructive",
                      });
                    }

                    // Refresh the page to show updated documents
                    queryClient.invalidateQueries({ queryKey: [`/api/notifications/${id}`] });
                    queryClient.invalidateQueries({ queryKey: [`/api/notifications/${id}/documents`] });
                  }}
                  buttonClassName="w-full"
                >
                  <div className="flex items-center gap-2">
                    <i className="fas fa-cloud-upload-alt"></i>
                    <span>Documenten Uploaden</span>
                  </div>
                </ObjectUploader>

                <div className="mt-4 text-sm text-muted-foreground">
                  <p>• Maximum 5 bestanden per keer</p>
                  <p>• Maximum bestandsgrootte: 10MB per bestand</p>
                  <p>• Toegestane formaten: PDF, Word, Excel, PowerPoint, afbeeldingen</p>
                </div>

                {documents && documents.length > 0 && (
                  <div className="mt-4">
                    <h4 className="font-medium mb-2">Gekoppelde documenten:</h4>
                    <div className="space-y-2">
                      {documents.map((doc: Document) => (
                        <div key={doc.id} className="flex items-center justify-between p-2 bg-muted/50 rounded">
                          <div className="flex items-center space-x-2">
                            <i className="fas fa-file-alt text-muted-foreground"></i>
                            <span className="text-sm">{doc.originalName || doc.name}</span>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {doc.size && `${Math.round(parseInt(doc.size) / 1024)} KB`}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Google Calendar - Component not available */}
            {/*
            <Card>
              <CardHeader>
                <CardTitle>Google Agenda</CardTitle>
              </CardHeader>
              <CardContent>
                <GoogleCalendarManager
                  notificationId={id!}
                  notificationTitle={form.watch('title') || 'Wegwerkzaamheden'}
                />
              </CardContent>
            </Card>
            */}
          </div>
        </div>
      </div>
  );
}