
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useState, useMemo } from "react";
import Layout from "@/components/Layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import MapComponent from "@/components/MapComponent";
import type { Notification } from "@shared/schema";

export default function Notifications() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedNotifications, setSelectedNotifications] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const { data: allNotifications = [], isLoading } = useQuery<Notification[]>({
    queryKey: ["/api/notifications"],
  });

  const filteredNotifications = useMemo(() => {
    return allNotifications.filter((notification) => {
      // Search filter
      const matchesSearch = searchQuery === "" || 
        notification.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        notification.location.toLowerCase().includes(searchQuery.toLowerCase()) ||
        notification.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        notification.workType.toLowerCase().includes(searchQuery.toLowerCase());

      // Status filter
      const matchesStatus = statusFilter === "all" || 
        notification.status.toLowerCase() === statusFilter.toLowerCase();

      return matchesSearch && matchesStatus;
    });
  }, [allNotifications, searchQuery, statusFilter]);

  const notifications = filteredNotifications;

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
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon melding niet verwijderen: " + error.message,
        variant: "destructive",
      });
    },
  });

  const bulkActionMutation = useMutation({
    mutationFn: async ({ ids, action }: { ids: string[], action: string }) => {
      const promises = ids.map(async (id) => {
        if (action === "delete") {
          const response = await fetch(`/api/notifications/${id}`, {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
          });
          if (!response.ok) throw new Error(`Failed to delete notification ${id}`);
          return response.status === 204 ? null : response.json();
        } else {
          const response = await fetch(`/api/notifications/${id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: action }),
          });
          if (!response.ok) throw new Error(`Failed to update notification ${id}`);
          return response.json();
        }
      });
      return Promise.all(promises);
    },
    onSuccess: (_, { action }) => {
      const actionLabel = action === "delete" ? "verwijderd" : 
                         action === "completed" ? "voltooid" :
                         action === "reviewing" ? "op beoordelen gezet" :
                         action === "active" ? "actief gezet" : "bijgewerkt";
      toast({
        title: "Succes",
        description: `${selectedNotifications.length} meldingen succesvol ${actionLabel}`,
      });
      setSelectedNotifications([]);
      setBulkAction("");
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon bulk actie niet uitvoeren: " + error.message,
        variant: "destructive",
      });
    },
  });

  const handleDelete = (id: string, title: string) => {
    if (window.confirm(`Weet je zeker dat je de melding "${title}" wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt.`)) {
      deleteNotificationMutation.mutate(id);
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedNotifications(notifications.map(n => n.id));
    } else {
      setSelectedNotifications([]);
    }
  };

  const handleSelectNotification = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedNotifications(prev => [...prev, id]);
    } else {
      setSelectedNotifications(prev => prev.filter(nId => nId !== id));
    }
  };

  const handleBulkAction = () => {
    if (!bulkAction || selectedNotifications.length === 0) return;

    const actionLabel = bulkAction === "delete" ? "verwijderen" : 
                       bulkAction === "completed" ? "voltooien" :
                       bulkAction === "reviewing" ? "op beoordelen zetten" :
                       bulkAction === "active" ? "actief zetten" : "bijwerken";

    if (window.confirm(`Weet je zeker dat je ${selectedNotifications.length} meldingen wilt ${actionLabel}?`)) {
      bulkActionMutation.mutate({ ids: selectedNotifications, action: bulkAction });
    }
  };

  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'active':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'completed':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'planned':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'active': return 'Actief';
      case 'completed': return 'Voltooid';
      case 'planned': return 'Gepland';
      default: return status || 'Onbekend';
    }
  };

  return (
    <Layout>
      <div className="max-w-6xl mx-auto py-6 px-4">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-3xl font-bold">Alle Meldingen</h1>
            <p className="text-muted-foreground mt-1">
              Overzicht van alle wegwerkzaamheden en meldingen ({notifications.length} van {allNotifications.length})
            </p>
          </div>
          <Button onClick={() => setLocation("/new")}>
            <i className="fas fa-plus mr-2"></i>
            Nieuwe Melding
          </Button>
        </div>

        {/* Search and Filter Controls */}
        <Card className="mb-4">
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <div className="relative">
                  <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground"></i>
                  <Input
                    placeholder="Zoek op titel, locatie, beschrijving of werktype..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
              <div className="w-full sm:w-48">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Filter op status..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Alle statussen</SelectItem>
                    <SelectItem value="active">Actief</SelectItem>
                    <SelectItem value="completed">Voltooid</SelectItem>
                    <SelectItem value="planned">Gepland</SelectItem>
                    <SelectItem value="reviewing">Beoordelen</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {(searchQuery || statusFilter !== "all") && (
                <Button 
                  variant="outline" 
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("all");
                  }}
                >
                  <i className="fas fa-times mr-2"></i>
                  Reset
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        

        {notifications.length > 0 && (
          <Card className="mb-4">
            <CardContent className="p-4">
              <div className="flex items-center gap-4">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="select-all"
                    checked={selectedNotifications.length === notifications.length}
                    onCheckedChange={handleSelectAll}
                  />
                  <label htmlFor="select-all" className="text-sm font-medium">
                    Alles selecteren ({selectedNotifications.length}/{notifications.length})
                  </label>
                </div>
                
                {selectedNotifications.length > 0 && (
                  <div className="flex items-center gap-2 ml-auto">
                    <Select value={bulkAction} onValueChange={setBulkAction}>
                      <SelectTrigger className="w-48">
                        <SelectValue placeholder="Kies actie..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Zet op Actief</SelectItem>
                        <SelectItem value="completed">Zet op Voltooid</SelectItem>
                        <SelectItem value="reviewing">Zet op Beoordelen</SelectItem>
                        <SelectItem value="delete">Verwijderen</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button 
                      onClick={handleBulkAction}
                      disabled={!bulkAction || bulkActionMutation.isPending}
                      variant={bulkAction === "delete" ? "destructive" : "default"}
                    >
                      {bulkActionMutation.isPending ? (
                        <>
                          <i className="fas fa-spinner fa-spin mr-2"></i>
                          Bezig...
                        </>
                      ) : (
                        <>
                          <i className={`fas ${bulkAction === "delete" ? "fa-trash" : "fa-check"} mr-2`}></i>
                          Uitvoeren ({selectedNotifications.length})
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {isLoading ? (
          <Card>
            <CardContent className="py-8 text-center">
              <div className="text-muted-foreground">Meldingen laden...</div>
            </CardContent>
          </Card>
        ) : notifications.length > 0 ? (
          <div className="grid gap-4">
            {notifications.map((notification) => (
              <Card key={notification.id} className="hover:shadow-md transition-shadow cursor-pointer">
                <CardContent className="p-6">
                  <div className="flex justify-between items-start">
                    <div 
                      className="flex items-start gap-3 flex-1 min-w-0"
                      onClick={(e) => {
                        // Don't navigate if clicking on checkbox or action buttons
                        if ((e.target as HTMLElement).closest('[data-no-navigate]')) {
                          return;
                        }
                        setLocation(`/notifications/${notification.id}`);
                      }}
                    >
                      <div data-no-navigate>
                        <Checkbox
                          id={`select-${notification.id}`}
                          checked={selectedNotifications.includes(notification.id)}
                          onCheckedChange={(checked) => handleSelectNotification(notification.id, checked as boolean)}
                          className="mt-1"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="font-semibold text-lg truncate">
                          {notification.title}
                        </h3>
                        <Badge className={getStatusColor(notification.status)}>
                          {getStatusLabel(notification.status)}
                        </Badge>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm text-muted-foreground mb-4">
                        <div className="flex items-center">
                          <i className="fas fa-map-marker-alt mr-2 text-red-500"></i>
                          <span className="flex-1">{notification.location}</span>
                          {notification.latitude && notification.longitude ? (
                            <Badge variant="outline" className="ml-2 text-xs bg-green-50 text-green-700 border-green-200">
                              <i className="fas fa-map mr-1"></i>
                              Op kaart
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="ml-2 text-xs bg-orange-50 text-orange-700 border-orange-200">
                              <i className="fas fa-map-marker-alt mr-1"></i>
                              Geen locatie
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center">
                          <i className="fas fa-calendar mr-2 text-blue-500"></i>
                          {new Date(notification.startDate).toLocaleDateString('nl-NL')} - {new Date(notification.endDate).toLocaleDateString('nl-NL')}
                        </div>
                        <div className="flex items-center">
                          <i className="fas fa-tools mr-2 text-orange-500"></i>
                          {notification.workType}
                        </div>
                      </div>

                      {notification.description && (
                        <p className="text-sm text-muted-foreground line-clamp-2 mb-4">
                          {notification.description}
                        </p>
                      )}

                      {notification.alternativeRoute && (
                        <div className="flex items-start text-sm mb-4">
                          <i className="fas fa-route mr-2 text-green-500 mt-0.5"></i>
                          <span className="text-muted-foreground">
                            <strong>Alternatieve route:</strong> {notification.alternativeRoute}
                          </span>
                        </div>
                      )}

                      {/* Individual notification map or add location button */}
                      {notification.latitude && notification.longitude ? (
                        <div className="mt-4">
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="text-sm font-medium text-muted-foreground">
                              <i className="fas fa-map mr-2"></i>
                              Locatie
                            </h4>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                setLocation("/map");
                              }}
                            >
                              <i className="fas fa-expand-arrows-alt mr-1"></i>
                              Volledige kaart
                            </Button>
                          </div>
                          <div className="h-48 rounded-lg overflow-hidden border">
                            <MapComponent
                              notifications={[notification]}
                              className="w-full h-full"
                            />
                          </div>
                          <div className="mt-2 text-xs text-muted-foreground">
                            Coördinaten: {parseFloat(notification.latitude).toFixed(6)}, {parseFloat(notification.longitude).toFixed(6)}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-4 p-3 bg-orange-50 border border-orange-200 rounded-lg">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center">
                              <i className="fas fa-map-marker-alt text-orange-600 mr-2"></i>
                              <span className="text-sm text-orange-800">Geen locatie ingesteld</span>
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                setLocation(`/notifications/${notification.id}/edit`);
                              }}
                              className="text-orange-700 border-orange-300 hover:bg-orange-100"
                            >
                              <i className="fas fa-plus mr-1"></i>
                              Locatie toevoegen
                            </Button>
                          </div>
                          <p className="text-xs text-orange-600 mt-1">
                            Voeg coördinaten toe om deze melding op de kaart te tonen
                          </p>
                        </div>
                      )}
                      </div>
                    </div>

                    <div className="flex gap-2 ml-4" data-no-navigate>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLocation(`/notifications/${notification.id}`);
                        }}
                        className="h-9 w-9"
                        title="Bekijken"
                      >
                        <i className="fas fa-eye text-sm"></i>
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLocation(`/notifications/${notification.id}/edit`);
                        }}
                        className="h-9 w-9"
                        title="Bewerken"
                      >
                        <i className="fas fa-edit text-sm"></i>
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(notification.id, notification.title);
                        }}
                        disabled={deleteNotificationMutation.isPending}
                        className="text-red-600 hover:text-red-700 hover:border-red-300 h-9 w-9"
                        title="Verwijderen"
                      >
                        {deleteNotificationMutation.isPending ? (
                          <i className="fas fa-spinner fa-spin text-sm"></i>
                        ) : (
                          <i className="fas fa-trash text-sm"></i>
                        )}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="py-12 text-center">
              <i className="fas fa-clipboard-list text-4xl text-muted-foreground mb-4"></i>
              <div className="text-muted-foreground mb-4">Geen meldingen gevonden</div>
              <Button onClick={() => setLocation("/new")}>
                <i className="fas fa-plus mr-2"></i>
                Eerste Melding Toevoegen
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </Layout>
  );
}
