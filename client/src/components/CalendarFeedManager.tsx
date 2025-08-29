
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CalendarIcon, DownloadIcon, LinkIcon, InfoIcon } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface CalendarFeedManagerProps {
  className?: string;
}

export default function CalendarFeedManager({ className = "" }: CalendarFeedManagerProps) {
  const [copiedFeed, setCopiedFeed] = useState<string>("");
  const { toast } = useToast();

  const baseUrl = window.location.origin;

  const feeds = [
    {
      id: 'active',
      title: 'Actieve Meldingen',
      description: 'Alleen actieve wegwerkzaamheden die nog niet zijn afgelopen',
      url: `${baseUrl}/api/calendar/feed/active.ics`,
      icon: '🚧',
    },
    {
      id: 'upcoming',
      title: 'Komende Week',
      description: 'Wegwerkzaamheden die de komende 7 dagen starten',
      url: `${baseUrl}/api/calendar/feed/upcoming.ics`,
      icon: '📅',
    },
    {
      id: 'all',
      title: 'Alle Meldingen',
      description: 'Alle wegwerkzaamheden (inclusief verlopen)',
      url: `${baseUrl}/api/calendar/feed/all.ics`,
      icon: '📋',
    },
  ];

  const copyToClipboard = async (url: string, feedId: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedFeed(feedId);
      toast({
        title: "Gekopieerd",
        description: "Agenda feed URL is gekopieerd naar klembord",
      });
      setTimeout(() => setCopiedFeed(""), 2000);
    } catch (error) {
      toast({
        title: "Fout",
        description: "Kon URL niet kopiëren",
        variant: "destructive",
      });
    }
  };

  const downloadFeed = (url: string, filename: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarIcon className="h-5 w-5" />
          Agenda Feed
          <Badge variant="secondary">ICS/iCal</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert>
          <InfoIcon className="h-4 w-4" />
          <AlertDescription>
            Importeer wegwerkzaamheden in je agenda-app via ICS feeds. 
            De feeds worden automatisch bijgewerkt wanneer er wijzigingen zijn.
          </AlertDescription>
        </Alert>

        <div className="space-y-3">
          {feeds.map((feed) => (
            <div key={feed.id} className="border rounded-lg p-3">
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-lg">{feed.icon}</span>
                  <div>
                    <h4 className="font-medium text-sm">{feed.title}</h4>
                    <p className="text-xs text-gray-500">{feed.description}</p>
                  </div>
                </div>
              </div>

              <div className="flex gap-2 mt-2">
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => copyToClipboard(feed.url, feed.id)}
                  className="flex items-center gap-1"
                >
                  <LinkIcon className="h-3 w-3" />
                  {copiedFeed === feed.id ? "Gekopieerd!" : "URL Kopiëren"}
                </Button>
                
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => downloadFeed(feed.url, `wegbeheer-${feed.id}.ics`)}
                  className="flex items-center gap-1"
                >
                  <DownloadIcon className="h-3 w-3" />
                  Download
                </Button>
              </div>

              <div className="mt-2">
                <code className="text-xs bg-gray-100 p-1 rounded block break-all">
                  {feed.url}
                </code>
              </div>
            </div>
          ))}
        </div>

        <div className="pt-2 border-t">
          <h4 className="font-medium text-sm mb-2">Instructies:</h4>
          <div className="text-xs text-gray-600 space-y-1">
            <p>• <strong>Google Calendar:</strong> Ga naar "Andere agenda's" → "Via URL" → Plak de feed URL</p>
            <p>• <strong>Outlook:</strong> Agenda → "Agenda toevoegen" → "Via internet"</p>
            <p>• <strong>Apple Calendar:</strong> Bestand → "Nieuwe agenda-abonnement"</p>
            <p>• <strong>Download:</strong> Download het .ics bestand en open het met je agenda-app</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
