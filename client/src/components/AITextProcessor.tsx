import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { isUnauthorizedError } from "@/lib/authUtils";

export default function AITextProcessor() {
  const [inputText, setInputText] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const processTextMutation = useMutation({
    mutationFn: async (text: string) => {
      const response = await apiRequest("POST", "/api/ai/process-text", { text });
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Tekst succesvol verwerkt",
        description: "Nieuwe melding is aangemaakt op basis van de AI-analyse",
      });
      setInputText("");
      // Invalidate queries to refresh data
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
    },
    onError: (error) => {
      if (isUnauthorizedError(error)) {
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
      
      toast({
        title: "Fout bij verwerking",
        description: "Kon tekst niet verwerken met AI: " + error.message,
        variant: "destructive",
      });
    },
  });

  const handleProcess = () => {
    if (!inputText.trim()) {
      toast({
        title: "Geen tekst",
        description: "Voer eerst tekst in om te verwerken",
        variant: "destructive",
      });
      return;
    }

    processTextMutation.mutate(inputText.trim());
  };

  const handleClear = () => {
    setInputText("");
  };

  const isProcessing = processTextMutation.isPending;
  const canProcess = inputText.trim().length > 10 && !isProcessing;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center text-lg font-medium">
          <i className="fas fa-robot text-green-500 mr-2"></i>
          AI Tekst Verwerking
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground mb-4">
          Plak hier tekst uit e-mail of andere bronnen om automatisch een melding te genereren.
        </p>
        
        <Textarea
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          className="w-full h-32 resize-none focus:ring-2 focus:ring-primary focus:border-primary"
          placeholder="Plak hier de tekst van een e-mail of andere bron met informatie over wegwerkzaamheden..."
          disabled={isProcessing}
          data-testid="textarea-ai-input"
        />
        
        <div className="mt-3 flex gap-2">
          <Button
            onClick={handleProcess}
            disabled={!canProcess}
            className="flex-1 bg-green-500 hover:bg-green-600 text-white"
            data-testid="button-process-ai"
          >
            {isProcessing ? (
              <>
                <i className="fas fa-spinner fa-spin mr-2"></i>
                AI verwerkt...
              </>
            ) : (
              <>
                <i className="fas fa-magic mr-2"></i>
                Verwerk met AI
              </>
            )}
          </Button>
          
          {inputText && (
            <Button
              variant="outline"
              onClick={handleClear}
              disabled={isProcessing}
              data-testid="button-clear-ai"
            >
              <i className="fas fa-eraser mr-1"></i>
              Wissen
            </Button>
          )}
        </div>

        {inputText.length > 0 && (
          <div className="mt-2 text-xs text-muted-foreground">
            {inputText.length} karakters
            {inputText.length < 10 && " (minimaal 10 karakters vereist)"}
          </div>
        )}

        <div className="mt-4 p-3 bg-muted/30 rounded-lg">
          <div className="text-xs text-muted-foreground space-y-1">
            <p><strong>Tips voor betere resultaten:</strong></p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>Zorg voor duidelijke informatie over locatie en timing</li>
              <li>Vermeld het soort werkzaamheden expliciet</li>
              <li>Geef aan of er omleidingen zijn</li>
              <li>Beschrijf de impact op verkeer en hulpdiensten</li>
            </ul>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
