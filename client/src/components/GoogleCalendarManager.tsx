
import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CalendarIcon, CheckIcon, ExternalLinkIcon, AlertCircleIcon } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface Calendar {
  id: string;
  summary: string;
  description?: string;
  primary?: boolean;
}

interface GoogleCalendarManagerProps {
  notificationId: string;
  notificationTitle: string;
  className?: string;
}

export default function GoogleCalendarManager({ 
  notificationId, 
  notificationTitle,
  className = "" 
}: GoogleCalendarManagerProps) {
  const [isConfigured, setIsConfigured] = useState(false);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [authUrl, setAuthUrl] = useState<string>("");
  const [calendars, setCalendars] = useState<Calendar[]>([]);
  const [selectedCalendar, setSelectedCalendar] = useState<string>("primary");
  const [isLoading, setIsLoading] = useState(false);
  const [eventCreated, setEventCreated] = useState(false);
  const [eventUrl, setEventUrl] = useState<string>("");
  const { toast } = useToast();

  useEffect(() => {
    checkCalendarStatus();
  }, []);

  const checkCalendarStatus = async () => {
    try {
      const response = await fetch('/api/calendar/status');
      const status = await response.json();
      
      setIsConfigured(status.isConfigured);
      setNeedsAuth(!status.isConfigured);

      if (status.isConfigured) {
        loadCalendars();
      } else {
        getAuthUrl();
      }
    } catch (error) {
      console.error('Error checking calendar status:', error);
    }
  };

  const getAuthUrl = async () => {
    try {
      const response = await fetch('/api/calendar/auth-url');
      const data = await response.json();
      
      if (data.authUrl) {
        setAuthUrl(data.authUrl);
      }
    } catch (error) {
      console.error('Error getting auth URL:', error);
    }
  };

  const loadCalendars = async () => {
    try {
      const response = await fetch('/api/calendar/calendars');
      if (response.ok) {
        const calendarsData = await response.json();
        setCalendars(calendarsData);
        
        // Find primary calendar
        const primary = calendarsData.find((cal: Calendar) => cal.primary);
        if (primary) {
          setSelectedCalendar(primary.id);
        }
      }
    } catch (error) {
      console.error('Error loading calendars:', error);
    }
  };

  const createCalendarEvent = async () => {
    if (!selectedCalendar) {
      toast({
        title: "Fout",
        description: "Selecteer eerst een agenda",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch(`/api/calendar/create-event/${notificationId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          calendarId: selectedCalendar
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setEventCreated(true);
        setEventUrl(data.eventUrl);
        toast({
          title: "Succes",
          description: "Event is toegevoegd aan Google Agenda",
        });
      } else {
        throw new Error(data.message || 'Failed to create event');
      }
    } catch (error) {
      console.error('Error creating calendar event:', error);
      toast({
        title: "Fout",
        description: "Kon event niet toevoegen aan agenda",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (!isConfigured && needsAuth) {
    return (
      <Card className={className}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarIcon className="h-5 w-5" />
            Google Agenda
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Alert>
            <AlertCircleIcon className="h-4 w-4" />
            <AlertDescription>
              Google Agenda integratie is nog niet geconfigureerd. 
              Stel GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET en GOOGLE_REFRESH_TOKEN in via de Secrets tool.
            </AlertDescription>
          </Alert>
          
          {authUrl && (
            <div className="mt-4">
              <p className="text-sm text-gray-600 mb-2">
                Of gebruik deze autorisatie URL voor eenmalige setup:
              </p>
              <Button variant="outline" size="sm" asChild>
                <a 
                  href={authUrl} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="flex items-center gap-2"
                >
                  <ExternalLinkIcon className="h-4 w-4" />
                  Autoriseer Google Agenda
                </a>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarIcon className="h-5 w-5" />
          Google Agenda
          {isConfigured && <Badge variant="secondary">Geconfigureerd</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {eventCreated ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-green-600">
              <CheckIcon className="h-4 w-4" />
              <span className="text-sm font-medium">Event toegevoegd aan agenda</span>
            </div>
            {eventUrl && (
              <Button variant="outline" size="sm" asChild>
                <a 
                  href={eventUrl} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="flex items-center gap-2"
                >
                  <ExternalLinkIcon className="h-4 w-4" />
                  Bekijk in Google Agenda
                </a>
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium mb-2 block">
                Selecteer agenda:
              </label>
              <Select value={selectedCalendar} onValueChange={setSelectedCalendar}>
                <SelectTrigger>
                  <SelectValue placeholder="Kies een agenda" />
                </SelectTrigger>
                <SelectContent>
                  {calendars.map((calendar) => (
                    <SelectItem key={calendar.id} value={calendar.id}>
                      {calendar.summary} {calendar.primary && "(Primair)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <Button 
              onClick={createCalendarEvent} 
              disabled={isLoading || !selectedCalendar}
              className="w-full"
            >
              {isLoading ? "Toevoegen..." : "Toevoegen aan Google Agenda"}
            </Button>
            
            <p className="text-xs text-gray-500">
              Event "{notificationTitle}" wordt toegevoegd met alle details
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
