import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { useState } from "react";

export default function NdwImport() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: pendingNdwImports, isLoading: isLoadingNdw } = useQuery({
    queryKey: ["/api/ndw/pending"],
  });

  const { data: pendingMelvinImports, isLoading: isLoadingMelvin } = useQuery({
    queryKey: ["/api/melvin/pending"],
  });

  const isLoading = isLoadingNdw || isLoadingMelvin;
  const pendingImports = [
    ...(pendingNdwImports || []).map((item: any) => ({ ...item, source: 'ndw' })),
    ...(pendingMelvinImports || []).map((item: any) => ({ ...item, source: 'melvin' }))
  ];

  const importMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest("POST", "/api/ndw/import");
    },
    onSuccess: () => {
      toast({
        title: "Succes",
        description: "NDW data succesvol geïmporteerd",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/ndw/pending"] });
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon NDW data niet importeren: " + error.message,
        variant: "destructive",
      });
    },
  });

  const approveMutation = useMutation({
    mutationFn: async ({ id, notificationData, source }: { id: string; notificationData: any; source: string }) => {
      const endpoint = source === 'melvin' ? `/api/melvin/${id}/approve` : `/api/ndw/${id}/approve`;
      return await apiRequest("POST", endpoint, { notificationData });
    },
    onSuccess: () => {
      toast({
        title: "Succes",
        description: "Import goedgekeurd en melding aangemaakt",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/ndw/pending"] });
      queryClient.invalidateQueries({ queryKey: ["/api/melvin/pending"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon import niet goedkeuren: " + error.message,
        variant: "destructive",
      });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async ({ id, source }: { id: string; source: string }) => {
      const endpoint = source === 'melvin' ? `/api/melvin/${id}/reject` : `/api/ndw/${id}/reject`;
      return await apiRequest("POST", endpoint);
    },
    onSuccess: () => {
      toast({
        title: "Succes",
        description: "Import afgewezen",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/ndw/pending"] });
      queryClient.invalidateQueries({ queryKey: ["/api/melvin/pending"] });
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon import niet afwijzen: " + error.message,
        variant: "destructive",
      });
    },
  });

  return (
    <div className="max-w-6xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900" data-testid="text-page-title">NDW Import</h1>
          <p className="mt-2 text-gray-600">
            Importeer en beheer meldingen van de NDW Melvin API
          </p>
        </div>

        {/* Import Actions */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>NDW / Melvin Data Importeren</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground mb-2">
                  Importeer meldingen via Settings → Melvin tab
                </p>
                <p className="text-xs text-muted-foreground">
                  Geïmporteerde meldingen vereisen handmatige goedkeuring voordat ze actief worden
                </p>
              </div>
              <Button
                onClick={() => importMutation.mutate()}
                disabled={importMutation.isPending}
                data-testid="button-import-ndw"
              >
                {importMutation.isPending ? (
                  <>
                    <i className="fas fa-spinner fa-spin mr-2"></i>
                    Importeren...
                  </>
                ) : (
                  <>
                    <i className="fas fa-download mr-2"></i>
                    Nieuwe Data Importeren
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Pending Reviews */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              Wachtende Goedkeuringen
              {pendingImports && pendingImports.length > 0 && (
                <Badge variant="secondary" className="ml-2">
                  {pendingImports.length}
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8">
                <div className="text-muted-foreground">Wachtende imports laden...</div>
              </div>
            ) : pendingImports && pendingImports.length > 0 ? (
              <div className="space-y-4">
                {pendingImports.map((importItem: any) => (
                  <NdwImportCard
                    key={importItem.id}
                    importItem={importItem}
                    onApprove={approveMutation.mutate}
                    onReject={rejectMutation.mutate}
                    isProcessing={approveMutation.isPending || rejectMutation.isPending}
                  />
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <i className="fas fa-check-circle text-4xl text-muted-foreground mb-4"></i>
                <div className="text-muted-foreground">Geen wachtende goedkeuringen</div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
  );
}

function NdwImportCard({
  importItem,
  onApprove,
  onReject,
  isProcessing,
}: {
  importItem: any;
  onApprove: (data: { id: string; notificationData: any; source: string }) => void;
  onReject: (data: { id: string; source: string }) => void;
  isProcessing: boolean;
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  
  const rawData = importItem.rawData;
  const properties = rawData?.properties || {};
  const isMelvin = importItem.source === 'melvin';
  
  // Convert data for approval (handles both NDW and Melvin)
  const handleApprove = () => {
    let notificationData;
    
    if (isMelvin) {
      // Melvin data mapping
      const location = properties.location || {};
      const period = properties.periods && properties.periods.length > 0 ? properties.periods[0] : null;
      
      let locationStr = '';
      if (location.road) locationStr += location.road;
      if (location.city) locationStr += (locationStr ? ', ' : '') + location.city;
      if (location.district) locationStr += (locationStr ? ', ' : '') + location.district;
      if (!locationStr) locationStr = 'Onbekende locatie';

      let description = properties.addition || '';
      if (location.comment) {
        description += (description ? '\n\n' : '') + location.comment;
      }
      if (properties.impactDescription) {
        description += (description ? '\n' : '') + `Impact: ${properties.impactDescription}`;
      }

      const workTypeMap: { [key: string]: string } = {
        'MAINTENANCE': 'onderhoud',
        'CONSTRUCTION': 'aanleg',
        'EVENT': 'evenement',
        'WORK': 'werkzaamheden'
      };
      const workType = workTypeMap[properties.workType || 'WORK'] || 'werkzaamheden';

      notificationData = {
        title: properties.addition || `${workType} ${locationStr}`,
        description,
        location: locationStr,
        startDate: period?.startDate ? new Date(period.startDate).toISOString() : new Date().toISOString(),
        endDate: period?.endDate ? new Date(period.endDate).toISOString() : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        workType,
        alternativeRoute: '',
        specialNotes: `Geïmporteerd van Melvin. ${properties.roadAuthority ? `Wegbeheerder: ${properties.roadAuthority.name}. ` : ''}Externe ID: ${properties.situationId || rawData.id}`,
        emergencyServicesAccess: properties.impactDescription?.toLowerCase().includes('hulpdiensten') ? 
          (properties.impactDescription.toLowerCase().includes('geen') ? 'Hulpdiensten hebben GEEN doorgang' : 'Toegang mogelijk voor hulpdiensten') :
          'Volledige afsluiting - hulpdiensten hebben GEEN doorgang',
        source: 'melvin',
        status: 'actief'
      };
    } else {
      // NDW data mapping
      notificationData = {
        title: `NDW: ${properties.work_type || 'Wegwerkzaamheden'} - ${properties.location || 'Locatie onbekend'}`,
        description: properties.description || properties.impact || 'Geïmporteerd van NDW Melvin API',
        location: properties.location || 'Locatie niet opgegeven',
        startDate: properties.start_time ? new Date(properties.start_time).toISOString() : new Date().toISOString(),
        endDate: properties.end_time ? new Date(properties.end_time).toISOString() : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        workType: properties.work_type || properties.road_type || 'onderhoud',
        alternativeRoute: properties.alternative_route || '',
        specialNotes: `Geïmporteerd van NDW Melvin API. Externe ID: ${properties.id}`,
        emergencyServicesAccess: properties.emergency_access_description || (properties.emergency_access !== false ? "Toegang mogelijk voor hulpdiensten" : "Geen toegang voor hulpdiensten"),
        source: 'ndw',
        status: 'actief'
      };
    }
    
    onApprove({ id: importItem.id, notificationData, source: importItem.source });
  };

  return (
    <div className="border rounded-lg p-4">
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <Badge variant="outline" className={isMelvin ? "text-blue-600 border-blue-300" : "text-orange-600 border-orange-300"}>
              {isMelvin ? 'Melvin Import' : 'NDW Import'}
            </Badge>
            <Badge variant="secondary">{importItem.status}</Badge>
          </div>
          
          <h3 className="font-medium text-gray-900">
            {isMelvin ? 
              (properties.addition || `${properties.workType || 'Werkzaamheden'} ${properties.location?.road || properties.location?.city || 'Locatie onbekend'}`) :
              `${properties.work_type || 'Wegwerkzaamheden'} - ${properties.location || 'Locatie onbekend'}`
            }
          </h3>
          
          <p className="text-sm text-muted-foreground mt-1">
            {isMelvin ?
              (properties.location?.comment || properties.impactDescription || 'Geen beschrijving beschikbaar') :
              (properties.description || properties.impact || 'Geen beschrijving beschikbaar')
            }
          </p>
          
          <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
            <span>
              <i className="fas fa-clock mr-1"></i>
              Geïmporteerd: {new Date(importItem.importedAt).toLocaleDateString('nl-NL')}
            </span>
            <span>
              <i className="fas fa-hashtag mr-1"></i>
              ID: {isMelvin ? (properties.situationId || rawData.id) : properties.id}
            </span>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsExpanded(!isExpanded)}
            data-testid={`button-expand-${importItem.id}`}
          >
            <i className={`fas fa-chevron-${isExpanded ? 'up' : 'down'}`}></i>
          </Button>
        </div>
      </div>
      
      {isExpanded && (
        <div className="border-t pt-3 mt-3">
          <div className="text-sm space-y-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {properties.start_time && (
                <div>
                  <span className="font-medium">Start:</span> {' '}
                  {new Date(properties.start_time).toLocaleString('nl-NL')}
                </div>
              )}
              {properties.end_time && (
                <div>
                  <span className="font-medium">Eind:</span> {' '}
                  {new Date(properties.end_time).toLocaleString('nl-NL')}
                </div>
              )}
              {properties.road_type && (
                <div>
                  <span className="font-medium">Weg type:</span> {properties.road_type}
                </div>
              )}
              {properties.alternative_route && (
                <div className="md:col-span-2">
                  <span className="font-medium">Alternatieve route:</span> {properties.alternative_route}
                </div>
              )}
            </div>
            
            <details className="mt-4">
              <summary className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground">
                Ruwe NDW data bekijken
              </summary>
              <pre className="mt-2 text-xs bg-muted p-3 rounded overflow-auto max-h-48">
                {JSON.stringify(rawData, null, 2)}
              </pre>
            </details>
          </div>
        </div>
      )}
      
      <div className="flex justify-end gap-2 mt-4 pt-3 border-t">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onReject({ id: importItem.id, source: importItem.source })}
          disabled={isProcessing}
          className="text-red-600 hover:text-red-700 hover:bg-red-50"
          data-testid={`button-reject-${importItem.id}`}
        >
          <i className="fas fa-times mr-1"></i>
          Afwijzen
        </Button>
        <Button
          size="sm"
          onClick={handleApprove}
          disabled={isProcessing}
          className="bg-green-600 hover:bg-green-700"
          data-testid={`button-approve-${importItem.id}`}
        >
          <i className="fas fa-check mr-1"></i>
          Goedkeuren & Melding Aanmaken
        </Button>
      </div>
    </div>
  );
}
