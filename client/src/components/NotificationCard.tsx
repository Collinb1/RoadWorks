import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLocation } from "wouter";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useState } from "react";

interface NotificationCardProps {
  notification: {
    id: string;
    title: string;
    location: string;
    startDate: string;
    endDate: string;
    status: string;
    workType?: string;
    source?: string;
  };
}

export default function NotificationCard({ notification }: NotificationCardProps) {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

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
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
    },
    onError: (error) => {
      console.error('Delete notification error:', error);
      toast({
        title: "Fout",
        description: "Kon melding niet verwijderen: " + (error instanceof Error ? error.message : 'Onbekende fout'),
        variant: "destructive",
      });
    },
  });

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent card click event
    if (window.confirm(`Weet je zeker dat je de melding "${notification.title}" wilt verwijderen?`)) {
      deleteNotificationMutation.mutate(notification.id);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <Badge variant="default">Actief</Badge>;
      case 'planned':
        return <Badge variant="secondary">Gepland</Badge>;
      case 'completed':
        return <Badge variant="outline">Voltooid</Badge>;
      case 'cancelled':
        return <Badge variant="destructive">Geannuleerd</Badge>;
      case 'reviewing':
        return <Badge variant="outline" className="bg-yellow-50 text-yellow-800 border-yellow-300">Beoordelen</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('nl-NL', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div 
      className="px-6 py-4 hover:bg-muted/50 border-b border-border last:border-b-0 cursor-pointer transition-colors"
      onClick={() => setLocation(`/notifications/${notification.id}`)}
      data-testid={`notification-card-${notification.id}`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center min-w-0 flex-1">
          <div className="flex-shrink-0">
            {getStatusBadge(notification.status)}
            {notification.source === 'ndw' && (
              <Badge variant="outline" className="ml-2 text-blue-600 border-blue-300">
                <i className="fas fa-cloud-download-alt mr-1 text-xs"></i>
                NDW
              </Badge>
            )}
          </div>
          <div className="ml-4 min-w-0 flex-1">
            <div className="flex items-center">
              <p className="text-sm font-medium text-foreground truncate" data-testid={`notification-title-${notification.id}`}>
                {notification.title}
              </p>
              <i className="fas fa-map-marker-alt text-muted-foreground ml-2"></i>
            </div>
            <p className="text-sm text-muted-foreground" data-testid={`notification-location-${notification.id}`}>
              {notification.location}
            </p>
            <p className="text-xs text-muted-foreground" data-testid={`notification-period-${notification.id}`}>
              {formatDate(notification.startDate)}, {formatTime(notification.startDate)} - {formatDate(notification.endDate)}, {formatTime(notification.endDate)}
            </p>
          </div>
        </div>
        <div className="flex items-center space-x-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button 
                variant="ghost" 
                size="sm" 
                data-testid={`button-actions-${notification.id}`}
                onClick={(e) => e.stopPropagation()}
              >
                <i className="fas fa-ellipsis-v"></i>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={(e) => {
                  e.stopPropagation();
                  setLocation(`/notifications/${notification.id}/edit`);
                }}
              >
                <i className="fas fa-edit mr-2"></i>
                Bewerken
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={(e) => {
                  e.stopPropagation();
                  const shareUrl = `${window.location.origin}/notification/${notification.id}`;
                  navigator.clipboard.writeText(shareUrl);
                  toast({
                    title: "Gekopieerd",
                    description: "Publieke link is gekopieerd naar klembord",
                  });
                }}
              >
                <i className="fas fa-share-alt mr-2"></i>
                Delen
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={(e) => {
                  e.stopPropagation();
                  // TODO: Implement message generation
                  toast({
                    title: "Functie komt binnenkort",
                    description: "Bericht genereren is nog niet beschikbaar",
                  });
                }}
              >
                <i className="fas fa-comment-alt mr-2"></i>
                Bericht Genereren
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={(e) => {
                  e.stopPropagation();
                  // TODO: Implement PDF export
                  toast({
                    title: "Functie komt binnenkort",
                    description: "PDF export is nog niet beschikbaar",
                  });
                }}
              >
                <i className="fas fa-file-pdf mr-2"></i>
                PDF Export
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={handleDelete}
                disabled={deleteNotificationMutation.isPending}
                className="text-red-600 focus:text-red-600"
              >
                {deleteNotificationMutation.isPending ? (
                  <>
                    <i className="fas fa-spinner fa-spin mr-2"></i>
                    Verwijderen...
                  </>
                ) : (
                  <>
                    <i className="fas fa-trash mr-2"></i>
                    Verwijderen
                  </>
                )}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
}