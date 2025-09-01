import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface Notification {
  title: string;
  description?: string;
  location: string;
  startDate: string;
  endDate: string;
  workType: string;
  alternativeRoute?: string;
  specialNotes?: string;
  emergencyServicesAccess?: string;
}

interface CommunicationTemplateProps {
  notification?: Notification;
}

export default function CommunicationTemplate({ notification }: CommunicationTemplateProps) {
  // Function to format date and time for display
  const formatDateTime = (dateString: string) => {
    const date = new Date(dateString);
    const dateStr = date.toLocaleDateString('nl-NL', { 
      day: 'numeric', 
      month: 'long', 
      year: 'numeric' 
    });
    const timeStr = date.toLocaleTimeString('nl-NL', { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
    return `${dateStr} om ${timeStr}`;
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('nl-NL', { 
      day: 'numeric', 
      month: 'long', 
      year: 'numeric' 
    });
  };

  // Create filled template if notification is provided
  const createFilledTemplate = () => {
    if (!notification) return null;

    const startDateTime = formatDateTime(notification.startDate);
    const endDateTime = formatDateTime(notification.endDate);
    const startDate = formatDate(notification.startDate);

    return {
      title: `*Werkzaamheden ${notification.location} ${startDate}*`,
      content: `Van ${startDateTime} tot ${endDateTime} vinden er ${notification.workType} plaats aan ${notification.location}.
Hierdoor is de weg richting [bestemming] afgesloten. Het verkeer kan via ${notification.alternativeRoute || '[alternatieve route/omleiding]'} zijn weg vervolgen.`,
      specialNotes: notification.specialNotes || "Bijzonderheden: [bijvoorbeeld: éénrichtingsafsluiting, alleen voor fietsers toegankelijk, hinder voor OV, etc.]",
      documents: `Documenten:
• [Naam document 1] → [Documentlink 1]
• [Naam document 2] → [Documentlink 2]`,
      emergency: notification.emergencyServicesAccess 
        ? `_Specifiek voor hulpdiensten: ${notification.emergencyServicesAccess}_`
        : "_Specifiek voor hulpdiensten: De Nood- en hulpdiensten kunnen onder OGS gebruik [wel/niet] blijven maken van de normale route._"
    };
  };

  const templateExample = {
    title: "*Werkzaamheden [Locatie] [Datum] [Tijd]*",
    content: `Van [datum + tijd start] tot [datum + tijd eind] vinden er [soort werkzaamheden] plaats aan [locatie].
Hierdoor is de weg richting [bestemming] afgesloten. Het verkeer kan via [alternatieve route/omleiding] zijn weg vervolgen.`,
    specialNotes: "Bijzonderheden: [bijvoorbeeld: éénrichtingsafsluiting, alleen voor fietsers toegankelijk, hinder voor OV, etc.]",
    documents: `Documenten:
• [Naam document 1] → [Documentlink 1]
• [Naam document 2] → [Documentlink 2]`,
    emergency: "_Specifiek voor hulpdiensten: De Nood- en hulpdiensten kunnen onder OGS gebruik [wel/niet] blijven maken van de normale route._"
  };

  const displayTemplate = createFilledTemplate() || templateExample;

  const handleCopyTemplate = () => {
    const fullTemplate = `${displayTemplate.title}

${displayTemplate.content}

${displayTemplate.specialNotes}

${displayTemplate.documents}

${displayTemplate.emergency}`;

    navigator.clipboard.writeText(fullTemplate).then(() => {
      // Could add toast notification here
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-lg font-medium">
          <div className="flex items-center">
            <i className="fas fa-comment-alt text-blue-500 mr-2"></i>
            Communicatie Template
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopyTemplate}
            data-testid="button-copy-template"
          >
            <i className="fas fa-copy mr-1"></i>
            Kopiëren
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="bg-muted/30 rounded-lg p-4 text-sm space-y-3">
          <div className="font-semibold text-foreground">
            {displayTemplate.title}
          </div>
          
          <div className="text-muted-foreground whitespace-pre-line">
            {displayTemplate.content}
          </div>
          
          <div className="text-muted-foreground">
            {displayTemplate.specialNotes}
          </div>
          
          <div className="text-muted-foreground whitespace-pre-line">
            <strong className="text-foreground">Documenten:</strong><br />
            • [Naam document 1] → [Documentlink 1]<br />
            • [Naam document 2] → [Documentlink 2]
          </div>
          
          <div className="text-muted-foreground text-xs italic">
            {displayTemplate.emergency}
          </div>
        </div>

        <div className="mt-4 space-y-2">
          <div className="text-xs font-medium text-muted-foreground mb-2">
            Beschikbare variabelen:
          </div>
          <div className="flex flex-wrap gap-1">
            {[
              "[Locatie]", "[Datum]", "[Tijd]", "[Soort werkzaamheden]", 
              "[Bestemming]", "[Alternatieve route]", "[wel/niet]"
            ].map((variable) => (
              <Badge key={variable} variant="secondary" className="text-xs">
                {variable}
              </Badge>
            ))}
          </div>
        </div>

        <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-950/20 rounded-lg">
          <div className="text-xs text-blue-700 dark:text-blue-300">
            <i className="fas fa-info-circle mr-1"></i>
            <strong>{notification ? 'Ingevulde template:' : 'Automatische generatie:'}</strong> {notification 
              ? 'Deze template is automatisch ingevuld met de gegevens uit de huidige melding.' 
              : 'Bij het aanmaken van communicatieberichten worden deze variabelen automatisch vervangen door de werkelijke gegevens uit de melding.'}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
