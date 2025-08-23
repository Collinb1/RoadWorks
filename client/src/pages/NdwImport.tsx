import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { useState } from "react";

export default function NdwImport() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: pendingImports, isLoading } = useQuery({
    queryKey: ["/api/ndw/pending"],
  });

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
    mutationFn: async ({ id, notificationData }: { id: string; notificationData: any }) => {
      return await apiRequest("POST", `/api/ndw/${id}/approve`, { notificationData });
    },
    onSuccess: () => {
      toast({
        title: "Succes",
        description: "NDW import goedgekeurd en melding aangemaakt",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/ndw/pending"] });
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
    mutationFn: async (id: string) => {
      return await apiRequest("POST", `/api/ndw/${id}/reject`);
    },
    onSuccess: () => {
      toast({
        title: "Succes",
        description: "NDW import afgewezen",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/ndw/pending"] });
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
    <Layout>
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
            <CardTitle>NDW Data Importeren</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground mb-2">
                  Haal de nieuwste meldingen op van de NDW Melvin API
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
    </Layout>
  );
}

function NdwImportCard({
  importItem,
  onApprove,
  onReject,
  isProcessing,
}: {
  importItem: any;
  onApprove: (data: { id: string; notificationData: any }) => void;
  onReject: (id: string) => void;
  isProcessing: boolean;
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  
  const rawData = importItem.rawData;
  const properties = rawData?.properties || {};
  
  // Convert NDW data for approval
  const handleApprove = () => {
    const notificationData = {
      title: `NDW: ${properties.work_type || 'Wegwerkzaamheden'} - ${properties.location || 'Locatie onbekend'}`,
      description: properties.description || properties.impact || 'Geïmporteerd van NDW Melvin API',
      location: properties.location || 'Locatie niet opgegeven',
      startDate: properties.start_time ? new Date(properties.start_time).toISOString() : new Date().toISOString(),
      endDate: properties.end_time ? new Date(properties.end_time).toISOString() : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      workType: properties.work_type || properties.road_type || 'onderhoud',
      alternativeRoute: properties.alternative_route || '',
      specialNotes: `Geïmporteerd van NDW Melvin API. Externe ID: ${properties.id}`,
      emergencyServicesAccess: properties.emergency_access_description || (properties.emergency_access !== false ? "Toegang mogelijk voor hulpdiensten" : "Geen toegang voor hulpdiensten"),
    };
    
    onApprove({ id: importItem.id, notificationData });
  };

  return (
    <div className="border rounded-lg p-4">
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <Badge variant="outline" className="text-orange-600 border-orange-300">
              NDW Import
            </Badge>
            <Badge variant="secondary">{importItem.status}</Badge>
          </div>
          
          <h3 className="font-medium text-gray-900">
            {properties.work_type || 'Wegwerkzaamheden'} - {properties.location || 'Locatie onbekend'}
          </h3>
          
          <p className="text-sm text-muted-foreground mt-1">
            {properties.description || properties.impact || 'Geen beschrijving beschikbaar'}
          </p>
          
          <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
            <span>
              <i className="fas fa-clock mr-1"></i>
              Geïmporteerd: {new Date(importItem.importedAt).toLocaleDateString('nl-NL')}
            </span>
            <span>
              <i className="fas fa-hashtag mr-1"></i>
              ID: {properties.id}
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
          onClick={() => onReject(importItem.id)}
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
