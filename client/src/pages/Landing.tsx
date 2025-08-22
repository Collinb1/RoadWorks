import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function Landing() {
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-4">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center">
          <div className="flex justify-center mb-6">
            <div className="bg-primary rounded-full p-4">
              <i className="fas fa-road text-white text-3xl"></i>
            </div>
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Wegbeheer Meldingen
          </h1>
          <p className="text-gray-600 mb-8">
            Beheer wegwerkzaamheden en meldingen met AI-ondersteuning
          </p>
        </div>

        <Card>
          <CardContent className="pt-6">
            <div className="space-y-4">
              <div className="text-sm text-gray-600">
                <p className="mb-2">Deze applicatie biedt:</p>
                <ul className="space-y-1 list-disc pl-4">
                  <li>Invoer van wegopbrekingen met documenten</li>
                  <li>AI-gedreven tekstverwerking</li>
                  <li>Interactieve kaarten</li>
                  <li>NDW Melvin API integratie</li>
                  <li>PDF exports en mobiele feeds</li>
                </ul>
              </div>
              
              <Button 
                onClick={() => window.location.href = '/api/login'}
                className="w-full"
                data-testid="button-login"
              >
                <i className="fas fa-sign-in-alt mr-2"></i>
                Inloggen
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
