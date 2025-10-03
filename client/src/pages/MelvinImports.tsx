import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

interface NotificationDraft {
  title: string;
  description: string;
  location: string;
  startDate: Date;
  endDate: Date;
  workType: string;
  status: string;
  source: string;
  specialNotes?: string;
  emergencyServicesAccess?: string;
  latitude?: string;
  longitude?: string;
}

interface MelvinImport {
  id: string;
  externalId: string;
  rawData: any;
  notificationDraft: NotificationDraft;
  isPending: boolean;
  status: string;
  importedAt: string;
}

export default function MelvinImports() {
  const { toast } = useToast();

  // Fetch pending imports
  const { data: pendingImports = [], isLoading, refetch } = useQuery<MelvinImport[]>({
    queryKey: ['/api/melvin/pending'],
  });

  // Approve single import
  const approveMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/melvin/${id}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) {
        throw new Error('Failed to approve import');
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Goedgekeurd",
        description: "Melding is toegevoegd aan de meldingen",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/melvin/pending'] });
      queryClient.invalidateQueries({ queryKey: ['/api/notifications'] });
    },
    onError: (error: any) => {
      toast({
        title: "Fout",
        description: error.message || "Kon melding niet goedkeuren",
        variant: "destructive",
      });
    },
  });

  // Reject/Delete single import
  const rejectMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/melvin/${id}/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) {
        throw new Error('Failed to reject import');
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Verwijderd",
        description: "Import is verwijderd",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/melvin/pending'] });
    },
    onError: (error: any) => {
      toast({
        title: "Fout",
        description: error.message || "Kon import niet verwijderen",
        variant: "destructive",
      });
    },
  });

  // Approve all imports
  const approveAllMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/melvin/approve-all', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) {
        throw new Error('Failed to approve all imports');
      }
      return response.json();
    },
    onSuccess: (data: any) => {
      toast({
        title: "Alles goedgekeurd",
        description: `${data.approvedCount} meldingen toegevoegd`,
      });
      queryClient.invalidateQueries({ queryKey: ['/api/melvin/pending'] });
      queryClient.invalidateQueries({ queryKey: ['/api/notifications'] });
    },
    onError: (error: any) => {
      toast({
        title: "Fout",
        description: error.message || "Kon niet alle meldingen goedkeuren",
        variant: "destructive",
      });
    },
  });

  // Delete all imports
  const deleteAllMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/melvin/delete-all', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) {
        throw new Error('Failed to delete all imports');
      }
      return response.json();
    },
    onSuccess: (data: any) => {
      toast({
        title: "Alles verwijderd",
        description: `${data.deletedCount} imports verwijderd`,
      });
      queryClient.invalidateQueries({ queryKey: ['/api/melvin/pending'] });
    },
    onError: (error: any) => {
      toast({
        title: "Fout",
        description: error.message || "Kon niet alle imports verwijderen",
        variant: "destructive",
      });
    },
  });

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-center h-64">
          <i className="fas fa-spinner fa-spin text-4xl text-gray-400"></i>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 flex items-center">
          <i className="fas fa-road text-orange-500 mr-3"></i>
          Melvin Import Goedkeuring
        </h1>
        <p className="mt-2 text-gray-600">
          Bekijk en keur meldingen goed uit Gooi en Vechtstreek voor handmatige review
        </p>
      </div>

      {pendingImports.length === 0 ? (
        <Card>
          <CardContent className="py-12">
            <div className="text-center">
              <i className="fas fa-check-circle text-6xl text-green-500 mb-4"></i>
              <h3 className="text-lg font-medium text-gray-900 mb-2">Geen imports in afwachting</h3>
              <p className="text-gray-600">Er zijn momenteel geen Melvin imports die goedkeuring nodig hebben</p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="mb-6 flex gap-3">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button 
                  variant="default" 
                  className="flex items-center"
                  disabled={approveAllMutation.isPending}
                  data-testid="button-approve-all"
                >
                  <i className="fas fa-check-double mr-2"></i>
                  Alles Goedkeuren ({pendingImports.length})
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Alle meldingen goedkeuren?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Dit zal {pendingImports.length} melding(en) toevoegen aan je actieve meldingen.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Annuleren</AlertDialogCancel>
                  <AlertDialogAction onClick={() => approveAllMutation.mutate()}>
                    Goedkeuren
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button 
                  variant="destructive" 
                  className="flex items-center"
                  disabled={deleteAllMutation.isPending}
                  data-testid="button-delete-all"
                >
                  <i className="fas fa-trash mr-2"></i>
                  Alles Wissen
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Alle imports wissen?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Dit zal {pendingImports.length} import(s) permanent verwijderen. Deze actie kan niet ongedaan worden gemaakt.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Annuleren</AlertDialogCancel>
                  <AlertDialogAction onClick={() => deleteAllMutation.mutate()}>
                    Wissen
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>

          <div className="space-y-4">
            {pendingImports.map((melvinImport) => {
              const draft = melvinImport.notificationDraft;
              if (!draft) return null;

              return (
                <Card key={melvinImport.id} data-testid={`import-card-${melvinImport.id}`}>
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <i className="fas fa-exclamation-triangle text-red-500"></i>
                        <span>{draft.title}</span>
                      </div>
                      <div className="flex gap-2">
                        <Badge variant="secondary">{draft.workType}</Badge>
                        <Badge variant="outline" className="bg-red-50 text-red-700 border-red-300">
                          <i className="fas fa-ambulance mr-1"></i>
                          Geen hulpdiensten toegang
                        </Badge>
                      </div>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <h4 className="font-medium text-gray-700 mb-2">
                          <i className="fas fa-map-marker-alt text-blue-500 mr-2"></i>
                          Locatie
                        </h4>
                        <p className="text-gray-900">{draft.location}</p>
                      </div>

                      <div>
                        <h4 className="font-medium text-gray-700 mb-2">
                          <i className="fas fa-calendar text-green-500 mr-2"></i>
                          Periode
                        </h4>
                        <p className="text-gray-900">
                          {new Date(draft.startDate).toLocaleDateString('nl-NL')} - {new Date(draft.endDate).toLocaleDateString('nl-NL')}
                        </p>
                      </div>
                    </div>

                    <div>
                      <h4 className="font-medium text-gray-700 mb-2">
                        <i className="fas fa-info-circle text-purple-500 mr-2"></i>
                        Beschrijving
                      </h4>
                      <p className="text-gray-900 whitespace-pre-wrap">{draft.description}</p>
                    </div>

                    {draft.emergencyServicesAccess && (
                      <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                        <p className="text-red-800 font-medium">
                          <i className="fas fa-exclamation-circle mr-2"></i>
                          {draft.emergencyServicesAccess}
                        </p>
                      </div>
                    )}

                    <Separator />

                    <div className="flex justify-end gap-3">
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button 
                            variant="outline" 
                            disabled={rejectMutation.isPending}
                            data-testid={`button-delete-${melvinImport.id}`}
                          >
                            <i className="fas fa-trash mr-2"></i>
                            Wissen
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Import wissen?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Weet je zeker dat je deze import wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Annuleren</AlertDialogCancel>
                            <AlertDialogAction onClick={() => rejectMutation.mutate(melvinImport.id)}>
                              Wissen
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>

                      <Button 
                        onClick={() => approveMutation.mutate(melvinImport.id)}
                        disabled={approveMutation.isPending}
                        data-testid={`button-approve-${melvinImport.id}`}
                      >
                        <i className="fas fa-check mr-2"></i>
                        Goedkeuren
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
