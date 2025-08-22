import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function CommunicationTemplate() {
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

  const handleCopyTemplate = () => {
    const fullTemplate = `${templateExample.title}

${templateExample.content}

${templateExample.specialNotes}

${templateExample.documents}

${templateExample.emergency}`;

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
            {templateExample.title}
          </div>
          
          <div className="text-muted-foreground">
            {templateExample.content}
          </div>
          
          <div className="text-muted-foreground">
            <strong className="text-foreground">Bijzonderheden:</strong> [bijvoorbeeld: éénrichtingsafsluiting, alleen voor fietsers toegankelijk, hinder voor OV, etc.]
          </div>
          
          <div className="text-muted-foreground">
            <strong className="text-foreground">Documenten:</strong><br />
            • [Naam document 1] → [Documentlink 1]<br />
            • [Naam document 2] → [Documentlink 2]
          </div>
          
          <div className="text-muted-foreground text-xs italic">
            {templateExample.emergency}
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
            <strong>Automatische generatie:</strong> Bij het aanmaken van communicatieberichten worden deze variabelen automatisch vervangen door de werkelijke gegevens uit de melding.
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
