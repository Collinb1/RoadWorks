import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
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
import { ObjectUploader } from "@/components/ObjectUploader";
import GeocodingService from "@/lib/geocoding";
import type { WorkTypeCategory } from "@shared/schema";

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
});

export default function NewNotification() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedCoordinates, setSelectedCoordinates] = useState<{ lat: number; lng: number } | null>(null);
  const [addressSearch, setAddressSearch] = useState("");
  const [isGeocoding, setIsGeocoding] = useState(false);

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
    },
  });

  const createNotificationMutation = useMutation({
    mutationFn: async (data: z.infer<typeof notificationSchema>) => {
      // Convert dates to ISO format
      const formattedData = {
        ...data,
        startDate: new Date(data.startDate).toISOString(),
        endDate: new Date(data.endDate).toISOString(),
        latitude: data.latitude || selectedCoordinates?.lat?.toString(),
        longitude: data.longitude || selectedCoordinates?.lng?.toString(),
      };

      return await apiRequest("POST", "/api/notifications", formattedData);
    },
    onSuccess: () => {
      toast({
        title: "Succes",
        description: "Melding succesvol aangemaakt",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      // Redirect to dashboard
      window.location.href = "/";
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon melding niet aanmaken: " + error.message,
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: z.infer<typeof notificationSchema>) => {
    createNotificationMutation.mutate(data);
  };

  const handleMapClick = (coordinates: { lat: number; lng: number }) => {
    console.log('Map clicked at coordinates:', coordinates);
    setSelectedCoordinates(coordinates);
    form.setValue("latitude", coordinates.lat.toString());
    form.setValue("longitude", coordinates.lng.toString());

    // Show confirmation toast
    toast({
      title: "Locatie geselecteerd",
      description: `Coördinaten: ${coordinates.lat.toFixed(6)}, ${coordinates.lng.toFixed(6)}`,
    });
  };

  const handleAddressSearch = async () => {
    if (!addressSearch) {
      toast({ title: "Fout", description: "Voer een adres in om te zoeken.", variant: "destructive" });
      return;
    }

    setIsGeocoding(true);
    try {
      const coords = await GeocodingService.geocodeAddress(addressSearch);
      if (coords) {
        const { lat, lng } = coords;
        setSelectedCoordinates({ lat, lng });
        form.setValue("latitude", lat.toString());
        form.setValue("longitude", lng.toString());
        form.setValue("location", addressSearch); // Set location input to the searched address

        toast({
          title: "Locatie gevonden",
          description: `Coördinaten: ${lat.toFixed(6)}, ${lng.toFixed(6)}`,
        });
      } else {
        toast({ title: "Niet gevonden", description: "Het opgegeven adres kon niet worden gevonden.", variant: "destructive" });
      }
    } catch (error) {
      console.error("Geocoding error:", error);
      toast({ title: "Fout bij geocoding", description: "Er is een probleem opgetreden bij het zoeken naar de locatie.", variant: "destructive" });
    } finally {
      setIsGeocoding(false);
    }
  };

  const { data: workTypes = [] } = useQuery<WorkTypeCategory[]>({
    queryKey: ["/api/work-type-categories"],
  });

  return (
    <Layout>
      <div className="max-w-4xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900" data-testid="text-page-title">Nieuwe Melding</h1>
          <p className="mt-2 text-gray-600">Voer een nieuwe wegopbreking of werkzaamheden in</p>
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
                          <Input placeholder="Bijv. Wegwerkzaamheden Hoofdstraat" {...field} data-testid="input-title" />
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
                          <Input placeholder="Bijv. Hoofdstraat 120-150, Amsterdam" {...field} data-testid="input-location" />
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
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-work-type">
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
                              <Button 
                                type="button" 
                                variant="ghost" 
                                size="sm" 
                                className="w-full text-left justify-start"
                                onClick={() => window.open('/work-type-categories', '_blank')}
                              >
                                <i className="fas fa-plus mr-2"></i>
                                Nieuwe categorie toevoegen
                              </Button>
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
                            <Input type="datetime-local" {...field} data-testid="input-start-date" />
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
                            <Input type="datetime-local" {...field} data-testid="input-end-date" />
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
                            data-testid="textarea-description"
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
                            data-testid="textarea-alternative-route"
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
                            data-testid="textarea-special-notes"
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
                      disabled={createNotificationMutation.isPending}
                      data-testid="button-submit"
                    >
                      {createNotificationMutation.isPending ? (
                        <>
                          <i className="fas fa-spinner fa-spin mr-2"></i>
                          Bezig met opslaan...
                        </>
                      ) : (
                        <>
                          <i className="fas fa-save mr-2"></i>
                          Melding Opslaan
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => window.location.href = "/"}
                      data-testid="button-cancel"
                    >
                      Annuleren
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>

          {/* Map and Document Upload */}
          <div className="space-y-6">
            {/* Map */}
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

                <div className="h-64 rounded-lg overflow-hidden">
                  <MapComponent
                    onMapClick={handleMapClick}
                    selectedCoordinates={selectedCoordinates}
                  />
                </div>
                <p className="text-sm text-muted-foreground mt-2">
                  Klik op de kaart om de locatie van de werkzaamheden aan te passen
                </p>
                {selectedCoordinates && (
                  <div className="mt-3 text-sm text-muted-foreground">
                    <p>Geselecteerde coördinaten:</p>
                    <p>Breedtegraad: {selectedCoordinates.lat.toFixed(6)}</p>
                    <p>Lengtegraad: {selectedCoordinates.lng.toFixed(6)}</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Document Upload */}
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
                  onComplete={(result) => {
                    console.log("Files uploaded:", result);
                    toast({
                      title: "Documenten geüpload",
                      description: `${result.successful.length} bestand(en) succesvol geüpload`,
                    });
                  }}
                >
                  <div className="flex items-center gap-2" data-testid="button-upload-documents">
                    <i className="fas fa-cloud-upload-alt"></i>
                    <span>Documenten Uploaden</span>
                  </div>
                </ObjectUploader>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </Layout>
  );
}