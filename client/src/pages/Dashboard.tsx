import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import StatsCard from "@/components/StatsCard";
import NotificationCard from "@/components/NotificationCard";
import AITextProcessor from "@/components/AITextProcessor";
import TodoOverview from "@/components/TodoOverview";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { useEffect, useMemo } from "react";
import { isUnauthorizedError } from "@/lib/authUtils";
import type { Notification } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";
import MapComponent from "@/components/MapComponent";


type DashboardStats = {
  activeWorks: number;
  reviewing: number;
  completedThisWeek: number;
  totalDocuments: number;
};

export default function Dashboard() {
  const { user, isLoading, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch dashboard stats
  const { data: stats = { activeWorks: 0, reviewing: 0, completedThisWeek: 0, totalDocuments: 0 }, isLoading: statsLoading, error: statsError } = useQuery<DashboardStats>({
    queryKey: ["/api/dashboard/stats"],
    retry: (failureCount, error) => {
      if (isUnauthorizedError(error)) {
        return false;
      }
      return failureCount < 3;
    },
  });


  // Fetch recent notifications
  const { data: allNotifications = [], isLoading: notificationsLoading, error: notificationsError } = useQuery<Notification[]>({
    queryKey: ["/api/notifications"],
    retry: (failureCount, error) => {
      if (isUnauthorizedError(error)) {
        return false;
      }
      return failureCount < 3;
    },
  });

  // Fetch weblinks settings
  const { data: weblinksData } = useQuery({
    queryKey: ["/api/settings/weblinks"],
    retry: (failureCount, error) => {
      if (isUnauthorizedError(error)) {
        return false;
      }
      return failureCount < 3;
    },
  });

  // Sort notifications by start date - future notifications first, then by start date
  const notifications = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    return [...allNotifications]
      .filter(notification => 
        notification.title !== '__AI_PROMPTS_SETTINGS__' &&
        notification.title !== '__AUTO_EXPIRATION_SETTING__' &&
        notification.title !== '__WEBLINKS_SETTINGS__'
      )
      .sort((a, b) => {
        const startDateA = new Date(a.startDate);
        const startDateB = new Date(b.startDate);
        
        // Reset time for date-only comparison
        const dateA = new Date(startDateA);
        const dateB = new Date(startDateB);
        dateA.setHours(0, 0, 0, 0);
        dateB.setHours(0, 0, 0, 0);
        
        // Check if dates are today or in the future
        const aIsFutureOrToday = dateA >= today;
        const bIsFutureOrToday = dateB >= today;
        
        // Future/today notifications first
        if (aIsFutureOrToday && !bIsFutureOrToday) return -1;
        if (!aIsFutureOrToday && bIsFutureOrToday) return 1;
        
        // Within same category (future/today or past), sort by start date
        if (aIsFutureOrToday && bIsFutureOrToday) {
          // For future/today: earliest first
          return dateA.getTime() - dateB.getTime();
        } else {
          // For past: most recent first
          return dateB.getTime() - dateA.getTime();
        }
      });
  }, [allNotifications]);

  // Mutation for updating expired notifications
  const updateExpiredMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/notifications/update-expired");
      return await response.json();
    },
    onSuccess: (data) => {
      const totalUpdated = (data.updated || 0) + (data.activated || 0);
      if (totalUpdated > 0) {
        toast({
          title: "Automatische Update",
          description: data.message || `${totalUpdated} melding${totalUpdated === 1 ? '' : 'en'} automatisch bijgewerkt`,
        });
      }
      // Always refresh data to get current state
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon meldingen niet automatisch bijwerken: " + error.message,
        variant: "destructive",
      });
    },
  });


  // Auto-update expired notifications on component mount
  useEffect(() => {
    if (isAuthenticated && !isLoading) {
      // Automatically update expired notifications when dashboard loads
      updateExpiredMutation.mutate();
    }
  }, [isAuthenticated, isLoading]);

  // Redirect to home if not authenticated
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      toast({
        title: "Niet geautoriseerd",
        description: "Je bent uitgelogd. Opnieuw inloggen...",
        variant: "destructive",
      });
      setTimeout(() => {
        window.location.href = "/";
      }, 500);
      return;
    }
  }, [isAuthenticated, isLoading, toast]);

  if (isLoading || !isAuthenticated) {
    return null;
  }

  const handleQuickAction = (action: string) => {
    switch (action) {
      case 'new':
        window.location.href = '/new';
        break;
      case 'ai':
        document.getElementById('ai-text-processor')?.scrollIntoView({ behavior: 'smooth' });
        break;
      case 'ndw':
        window.location.href = '/ndw-import';
        break;
      case 'pdf':
        // Handle PDF export
        break;
      default:
        break;
    }
  };

  return (
      <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900" data-testid="text-page-title">Dashboard</h1>
            <p className="mt-2 text-gray-600">Overzicht van alle wegwerkzaamheden en meldingen</p>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 mb-8">
          <StatsCard
            title="Actieve Werkzaamheden"
            value={stats.activeWorks}
            icon="fas fa-road"
            color="text-primary"
            isLoading={statsLoading}
          />
          <StatsCard
            title="In Review"
            value={stats.reviewing}
            icon="fas fa-clock"
            color="text-amber-500"
            isLoading={statsLoading}
          />
          <StatsCard
            title="Voltooid Deze Week"
            value={stats.completedThisWeek}
            icon="fas fa-check-circle"
            color="text-green-500"
            isLoading={statsLoading}
          />
          <StatsCard
            title="Documenten"
            value={stats.totalDocuments}
            icon="fas fa-file-alt"
            color="text-blue-500"
            isLoading={statsLoading}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column - Recent Notifications */}
          <div className="lg:col-span-2 space-y-6">
            {/* Recent Notifications */}
            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="text-lg font-medium">Recente Meldingen</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="space-y-0">
                  {notificationsLoading ? (
                    <div className="px-6 py-4 text-center text-muted-foreground">
                      Meldingen laden...
                    </div>
                  ) : notifications.length > 0 ? (
                    notifications.slice(0, 10).map((notification: any) => (
                      <NotificationCard
                        key={notification.id}
                        notification={notification}
                      />
                    ))
                  ) : (
                    <div className="px-6 py-8 text-center text-muted-foreground">
                      Geen meldingen gevonden
                    </div>
                  )}
                </div>
                {notifications.length > 0 && (
                  <div className="px-6 py-3 border-t bg-muted/30">
                    <Button
                      variant="ghost"
                      className="text-sm text-primary hover:text-primary/80"
                      data-testid="button-view-all"
                      onClick={() => window.location.href = '/notifications'}
                    >
                      Alle meldingen bekijken <i className="fas fa-arrow-right ml-1"></i>
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* AI Text Processor */}
            <div id="ai-text-processor">
              <AITextProcessor />
            </div>

            {/* Todo Overview for Future Notifications */}
            <TodoOverview />

            {/* Map Overview */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center text-lg font-medium">
                  <i className="fas fa-map text-blue-500 mr-2"></i>
                  Kaart Overzicht
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="aspect-video rounded-lg overflow-hidden">
                  <MapComponent
                    notifications={notifications.slice(0, 10)}
                    className="w-full h-full"
                  />
                </div>
                <Button
                  variant="ghost"
                  className="mt-3 w-full text-primary hover:text-primary/80"
                  onClick={() => window.location.href = '/map'}
                  data-testid="button-full-map"
                >
                  <i className="fas fa-expand-arrows-alt mr-2"></i>
                  Volledige kaart bekijken
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Quick Actions */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-medium">Snelle Acties</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <Button
                    variant="outline"
                    className="flex items-center justify-start p-4 h-auto hover:border-primary hover:bg-primary/5 w-full"
                    onClick={() => handleQuickAction('new')}
                    data-testid="button-new-notification"
                  >
                    <i className="fas fa-plus-circle text-primary text-xl mr-3"></i>
                    <div className="text-left">
                      <div className="text-sm font-medium">Nieuwe Wegopbreking</div>
                      <div className="text-xs text-muted-foreground">Handmatige invoer</div>
                    </div>
                  </Button>

                  <Button
                    variant="outline"
                    className="flex items-center justify-start p-4 h-auto hover:border-primary hover:bg-primary/5 w-full"
                    onClick={() => handleQuickAction('ai')}
                    data-testid="button-ai-process"
                  >
                    <i className="fas fa-robot text-primary text-xl mr-3"></i>
                    <div className="text-left">
                      <div className="text-sm font-medium">AI Verwerking</div>
                      <div className="text-xs text-muted-foreground">Email of bestand uploaden</div>
                    </div>
                  </Button>

                  <Button
                    variant="outline"
                    className="flex items-center justify-start p-4 h-auto hover:border-green-200 hover:bg-green-50 w-full"
                    onClick={() => updateExpiredMutation.mutate()}
                    disabled={updateExpiredMutation.isPending}
                    data-testid="button-update-expired"
                  >
                    <i className="fas fa-check-circle text-green-600 text-xl mr-3"></i>
                    <div className="text-left">
                      <div className="text-sm font-medium">Verlopen Bijwerken</div>
                      <div className="text-xs text-muted-foreground">Automatisch bij laden + handmatig</div>
                    </div>
                  </Button>

                  <Button
                    variant="outline"
                    className="flex items-center justify-start p-4 h-auto hover:border-primary hover:bg-primary/5 w-full"
                    onClick={() => handleQuickAction('ndw')}
                    data-testid="button-ndw-import"
                  >
                    <i className="fas fa-download text-blue-500 text-xl mr-3"></i>
                    <div className="text-left">
                      <div className="text-sm font-medium">NDW Import</div>
                      <div className="text-xs text-muted-foreground">Externe meldingen</div>
                    </div>
                  </Button>

                  <Button
                    variant="outline"
                    className="flex items-center justify-start p-4 h-auto hover:border-primary hover:bg-primary/5 w-full"
                    onClick={() => handleQuickAction('pdf')}
                    data-testid="button-pdf-export"
                  >
                    <i className="fas fa-file-pdf text-red-500 text-xl mr-3"></i>
                    <div className="text-left">
                      <div className="text-sm font-medium">PDF Export</div>
                      <div className="text-xs text-muted-foreground">Rapportage genereren</div>
                    </div>
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Bereikbaarheids weblinks */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center text-lg font-medium">
                  <i className="fas fa-external-link-alt text-blue-500 mr-2"></i>
                  Bereikbaarheids weblinks
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {weblinksData?.weblinks?.map((link: any) => (
                    <div key={link.id} className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                      <div className="flex items-center">
                        <i className={`${link.icon} text-muted-foreground mr-2`}></i>
                        <span className="text-sm font-medium">{link.name}</span>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        className={
                          link.buttonColor === 'green' ? 'bg-green-100 text-green-800 hover:bg-green-200' :
                          link.buttonColor === 'blue' ? 'bg-blue-100 text-blue-800 hover:bg-blue-200' :
                          link.buttonColor === 'red' ? 'bg-red-100 text-red-800 hover:bg-red-200' :
                          link.buttonColor === 'yellow' ? 'bg-yellow-100 text-yellow-800 hover:bg-yellow-200' :
                          link.buttonColor === 'purple' ? 'bg-purple-100 text-purple-800 hover:bg-purple-200' :
                          ''
                        }
                        data-testid={`button-weblink-${link.id}`}
                        onClick={() => window.open(link.url, '_blank')}
                      >
                        {link.buttonText}
                      </Button>
                    </div>
                  )) || (
                    // Fallback to default links if no data available
                    <>
                      <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                        <div className="flex items-center">
                          <i className="fas fa-road text-muted-foreground mr-2"></i>
                          <span className="text-sm font-medium">Verkeersinformatie</span>
                        </div>
                        <Button
                          variant="secondary"
                          size="sm"
                          data-testid="button-traffic-info"
                          onClick={() => window.open('https://www.rijkswaterstaat.nl/verkeersinformatie', '_blank')}
                        >
                          Open
                        </Button>
                      </div>

                      <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                        <div className="flex items-center">
                          <i className="fas fa-map-marked-alt text-muted-foreground mr-2"></i>
                          <span className="text-sm font-medium">Bereikbaarheidskaart</span>
                        </div>
                        <Button 
                          variant="secondary" 
                          size="sm" 
                          className="bg-green-100 text-green-800 hover:bg-green-200" 
                          data-testid="button-accessibility-map"
                          onClick={() => window.open('https://www.bereikbaarheidskaart.nl', '_blank')}
                        >
                          Kaart
                        </Button>
                      </div>

                      <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                        <div className="flex items-center">
                          <i className="fas fa-info-circle text-muted-foreground mr-2"></i>
                          <span className="text-sm font-medium">Wegwerkzaamheden</span>
                        </div>
                        <Button 
                          variant="secondary" 
                          size="sm" 
                          className="bg-blue-100 text-blue-800 hover:bg-blue-200" 
                          data-testid="button-roadworks-info"
                          onClick={() => window.open('https://www.wegwerkzaamheden.nl', '_blank')}
                        >
                          Info
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
  );
}