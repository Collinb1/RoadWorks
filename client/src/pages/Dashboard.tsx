import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Layout from "@/components/Layout";
import StatsCard from "@/components/StatsCard";
import NotificationCard from "@/components/NotificationCard";
import AITextProcessor from "@/components/AITextProcessor";
import CommunicationTemplate from "@/components/CommunicationTemplate";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { useEffect } from "react";
import { isUnauthorizedError } from "@/lib/authUtils";
import type { Notification } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";


type DashboardStats = {
  activeWorks: number;
  pendingReview: number;
  completedThisWeek: number;
  totalDocuments: number;
};

export default function Dashboard() {
  const { user, isLoading, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch dashboard stats
  const { data: stats = { activeWorks: 0, pendingReview: 0, completedThisWeek: 0, totalDocuments: 0 }, isLoading: statsLoading, error: statsError } = useQuery<DashboardStats>({
    queryKey: ["/api/dashboard/stats"],
    retry: (failureCount, error) => {
      if (isUnauthorizedError(error)) {
        return false;
      }
      return failureCount < 3;
    },
  });

  // Fetch recent notifications
  const { data: notifications = [], isLoading: notificationsLoading, error: notificationsError } = useQuery<Notification[]>({
    queryKey: ["/api/notifications"],
    retry: (failureCount, error) => {
      if (isUnauthorizedError(error)) {
        return false;
      }
      return failureCount < 3;
    },
  });

  // Mutation for updating expired notifications
  const updateExpiredMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/notifications/update-expired");
      return await response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Succes",
        description: data.message,
      });
      // Refresh data
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon verlopen meldingen niet bijwerken: " + error.message,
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
        window.location.href = "/api/login";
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
    <Layout>
      <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900" data-testid="text-page-title">Dashboard</h1>
            <p className="mt-2 text-gray-600">Overzicht van alle wegwerkzaamheden en meldingen</p>
          </div>
          <div className="flex gap-2">
            {/* Manual update button - now optional since auto-update runs on load */}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => updateExpiredMutation.mutate()}
              disabled={updateExpiredMutation.isPending}
              className="text-muted-foreground hover:text-foreground"
            >
              <i className="fas fa-sync mr-2"></i>
              {updateExpiredMutation.isPending ? "Bijwerken..." : "Handmatig Bijwerken"}
            </Button>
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
            value={stats.pendingReview}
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

        {/* Main Grid Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Recent Activities & Quick Actions */}
          <div className="lg:col-span-2 space-y-6">
            {/* Quick Actions */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-medium">Snelle Acties</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Button
                    variant="outline"
                    className="flex items-center justify-start p-4 h-auto hover:border-primary hover:bg-primary/5"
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
                    className="flex items-center justify-start p-4 h-auto hover:border-primary hover:bg-primary/5"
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
                    className="flex items-center justify-start p-4 h-auto hover:border-green-200 hover:bg-green-50"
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
                    className="flex items-center justify-start p-4 h-auto hover:border-primary hover:bg-primary/5"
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
                    className="flex items-center justify-start p-4 h-auto hover:border-primary hover:bg-primary/5"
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
                    notifications.slice(0, 5).map((notification: any) => (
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
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* AI Text Processing Widget */}
            <div id="ai-text-processor">
              <AITextProcessor />
            </div>

            {/* Communication Template Preview */}
            <CommunicationTemplate />

            {/* Feeds & Export */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center text-lg font-medium">
                  <i className="fas fa-share-alt text-purple-500 mr-2"></i>
                  Feeds & Export
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                    <div className="flex items-center">
                      <i className="fas fa-mobile-alt text-muted-foreground mr-2"></i>
                      <span className="text-sm font-medium">iPhone Feed</span>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      data-testid="button-json-feed"
                      onClick={() => window.open('/api/feeds/iphone', '_blank')}
                    >
                      JSON
                    </Button>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                    <div className="flex items-center">
                      <i className="fas fa-tv text-muted-foreground mr-2"></i>
                      <span className="text-sm font-medium">Yodeck Display</span>
                    </div>
                    <Button variant="secondary" size="sm" className="bg-green-100 text-green-800 hover:bg-green-200" data-testid="button-yodeck-feed">
                      Live
                    </Button>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                    <div className="flex items-center">
                      <i className="fas fa-file-pdf text-muted-foreground mr-2"></i>
                      <span className="text-sm font-medium">PDF Export</span>
                    </div>
                    <Button variant="secondary" size="sm" className="bg-red-100 text-red-800 hover:bg-red-200" data-testid="button-pdf-export-feed">
                      Export
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Map Preview */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center text-lg font-medium">
                  <i className="fas fa-map text-blue-500 mr-2"></i>
                  Kaart Overzicht
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="aspect-square bg-muted rounded-lg flex items-center justify-center relative overflow-hidden">
                  <div className="h-full w-full bg-gray-200 rounded-lg relative overflow-hidden">
                    <div className="absolute inset-0 bg-primary/20"></div>
                    {/* Mock map markers */}
                    <div className="absolute top-1/4 left-1/3 w-3 h-3 bg-red-500 rounded-full border-2 border-white shadow-lg animate-pulse"></div>
                    <div className="absolute top-2/3 left-1/2 w-3 h-3 bg-yellow-500 rounded-full border-2 border-white shadow-lg"></div>
                    <div className="absolute top-1/2 right-1/4 w-3 h-3 bg-orange-500 rounded-full border-2 border-white shadow-lg"></div>
                  </div>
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
        </div>
      </div>
    </Layout>
  );
}