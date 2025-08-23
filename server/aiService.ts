import OpenAI from "openai";
import { InsertNotification } from "@shared/schema";
import fs from "fs/promises";
import { createRequire } from "module";
// Dynamic import to handle CommonJS module compatibility
let pdfParse: any;

// the newest OpenAI model is "gpt-4o" which was released May 13, 2024. do not change this unless explicitly requested by the user
const openai = new OpenAI({ 
  apiKey: process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY_ENV_VAR || "default_key"
});

class AIService {
  async extractTextFromFile(filePath: string, originalName?: string): Promise<string> {
    try {
      const dataBuffer = await fs.readFile(filePath);
      
      // Check file extension to determine how to process
      // Use original filename if provided (for multer uploads), otherwise use file path
      const fileName = originalName || filePath;
      const ext = fileName.toLowerCase().split('.').pop();
      
      if (ext === 'pdf') {
        // Dynamic import of pdf-parse to handle CommonJS compatibility
        if (!pdfParse) {
          try {
            // Try ES module import first
            const pdfParseModule = await import('pdf-parse');
            pdfParse = pdfParseModule.default || pdfParseModule;
          } catch (importError) {
            // Fallback to require for CommonJS modules
            const require = createRequire(import.meta.url);
            pdfParse = require('pdf-parse');
          }
        }
        
        // Extract text from PDF
        const data = await pdfParse(dataBuffer);
        return data.text;
      } else if (ext === 'txt') {
        // For text files, just read and return content
        return dataBuffer.toString('utf-8');
      } else {
        throw new Error(`Bestandstype .${ext} wordt momenteel niet ondersteund`);
      }
    } catch (error) {
      console.error('Error extracting text from file:', error);
      const errorMessage = error instanceof Error ? error.message : 'Onbekende fout';
      throw new Error(`Fout bij het verwerken van het bestand: ${errorMessage}`);
    }
  }

  async processEmailText(text: string): Promise<Omit<InsertNotification, 'createdById'>> {
    try {
      const prompt = `
Analyseer de volgende Nederlandse tekst over wegwerkzaamheden en converteer deze naar gestructureerde data.
Extraheer de volgende informatie en geef het terug in JSON formaat:

- title: korte titel voor de werkzaamheden
- description: uitgebreide beschrijving
- location: locatie/adres waar de werkzaamheden plaatsvinden
- startDate: startdatum en tijd (ISO format)
- endDate: einddatum en tijd (ISO format)
- workType: soort werkzaamheden (bijv. "asfaltering", "reparatie", "onderhoud")
- alternativeRoute: alternatieve route beschrijving
- specialNotes: bijzonderheden
- emergencyServicesAccess: beschrijving van toegankelijkheid voor nood- en hulpdiensten (bijvoorbeeld: "Hulpdiensten kunnen gebruik maken van de parallelle rijbaan" of "Toegang alleen mogelijk via omleiding")

Tekst om te analyseren:
${text}

Geef alleen JSON terug zonder extra uitleg.
      `;

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          {
            role: "system",
            content: "Je bent een expert in het analyseren van Nederlandse wegbeheer communicatie. Converteer teksten naar gestructureerde data in JSON formaat."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        response_format: { type: "json_object" },
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');
      
      // Ensure dates are properly formatted
      return {
        title: result.title || "Wegwerkzaamheden",
        description: result.description || "",
        location: result.location || "",
        startDate: new Date(result.startDate || Date.now()),
        endDate: new Date(result.endDate || Date.now() + 24 * 60 * 60 * 1000),
        workType: result.workType || "onderhoud",
        alternativeRoute: result.alternativeRoute || "",
        specialNotes: result.specialNotes || "",
        emergencyServicesAccess: result.emergencyServicesAccess || "Hulpdiensten kunnen onder OGS gebruik maken van de normale route", // default text
        status: 'active',
        isApproved: true, // AI processed items are auto-approved
      };
    } catch (error) {
      console.error("Error processing text with AI:", error);
      throw new Error("Failed to process text with AI");
    }
  }

  async generateCommunicationMessage(
    notification: any, 
    documents: any[] = []
  ): Promise<string> {
    try {
      const documentLinks = documents.map(doc => 
        `• ${doc.name} → ${process.env.REPLIT_DOMAINS?.split(',')[0] || 'localhost:5000'}${doc.objectPath}`
      ).join('\n');

      const template = `*Werkzaamheden ${notification.location} ${new Date(notification.startDate).toLocaleDateString('nl-NL')} ${new Date(notification.startDate).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })}*

Van ${new Date(notification.startDate).toLocaleDateString('nl-NL')} ${new Date(notification.startDate).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })} tot ${new Date(notification.endDate).toLocaleDateString('nl-NL')} ${new Date(notification.endDate).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })} vinden er ${notification.workType} plaats aan ${notification.location}.
${notification.alternativeRoute ? `Het verkeer kan via ${notification.alternativeRoute} zijn weg vervolgen.` : 'Verkeer wordt omgeleid.'}

${notification.specialNotes ? `Bijzonderheden: ${notification.specialNotes}` : ''}

${documentLinks ? `Documenten:\n${documentLinks}` : ''}

_Specifiek voor hulpdiensten: De Nood- en hulpdiensten kunnen onder OGS gebruik ${notification.emergencyServicesAccess ? 'wel' : 'niet'} blijven maken van de normale route._`;

      return template;
    } catch (error) {
      console.error("Error generating communication message:", error);
      throw new Error("Failed to generate communication message");
    }
  }
}

export const aiService = new AIService();
