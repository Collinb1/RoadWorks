
import { EmailManager } from "@/components/EmailManager";

export default function Email() {
  return (
    <div className="container mx-auto py-6">
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Email Beheer</h1>
          <p className="text-muted-foreground">
            Configureer en beheer email functionaliteit voor het versturen en ontvangen van emails.
            Inkomende emails worden automatisch door AI verwerkt naar meldingen.
          </p>
        </div>
        
        <EmailManager />
      </div>
    </div>
  );
}
