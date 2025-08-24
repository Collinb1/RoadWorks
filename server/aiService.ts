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

  async processEmailText(emailText: string): Promise<Omit<InsertNotification, 'createdById'> | null> {
    try {
      // First, check if this email actually contains road work information
      const validationPrompt = `
Analyseer de volgende email tekst en bepaal of deze daadwerkelijk over wegwerkzaamheden, opbrekingen, of gerelateerde infrastructuurwerkzaamheden gaat.

Email tekst:
${emailText}

Geef je antwoord in het volgende JSON formaat:
{
  "isRoadWorkRelated": true/false,
  "confidence": 0-100,
  "reason": "Korte uitleg waarom dit wel/niet over wegwerkzaamheden gaat"
}

Voorbeelden van RELEVANTE content:
- Aankondigingen van wegwerkzaamheden, asfaltering, rioolwerkzaamheden
- Meldingen over opbrekingen, wegafsluitingen
- Onderhoud aan wegen, stoepen, nutsvoorzieningen
- Verkeersomleidingen door werkzaamheden

Voorbeelden van NIET-RELEVANTE content:
- Algemene nieuwsbrieven, promoties, reclame
- Persoonlijke emails, vergaderverzoeken, uitnodigingen
- Facturen, administratieve berichten, betalingsherinneringen
- Automatische systeem notificaties
- Out-of-office replies, vakantie berichten
- Spam of onzin emails
- Test emails of duplicaten
- Marketing emails van bedrijven
`;

      const validationResponse = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          {
            role: "system",
            content: "Je bent een expert in het herkennen van Nederlandse wegwerkzaamheden emails. Geef alleen geldige JSON terug."
          },
          {
            role: "user",
            content: validationPrompt
          }
        ],
        temperature: 0.1,
        max_tokens: 200,
      });

      const validationContent = validationResponse.choices[0]?.message?.content;
      if (!validationContent) {
        console.log('Geen validatie response ontvangen van AI');
        return null;
      }

      const cleanedValidationContent = validationContent.replace(/```json\n?|\n?```/g, '').trim();
      const validation = JSON.parse(cleanedValidationContent);

      console.log('Email validation result:', validation);

      // If not road work related or confidence is too low, don't create a notification
      if (!validation.isRoadWorkRelated || validation.confidence < 80) {
        console.log(`Email skipped: Not road work related (confidence: ${validation.confidence}%). Reason: ${validation.reason}`);
        return null;
      }

      // If validated as road work related, proceed with processing
      const prompt = `
Je bent een AI-assistent die helpt bij het verwerken van emails over wegwerkzaamheden en opbrekingen.
Analyseer de volgende email tekst en haal er gestructureerde informatie uit voor een melding systeem.

Email tekst:
${emailText}

Geef je antwoord in het volgende JSON formaat:
{
  "title": "Korte titel van de werkzaamheden",
  "description": "Uitgebreide beschrijving van wat er gaat gebeuren",
  "location": "Specifieke locatie/straatnaam",
  "startDate": "YYYY-MM-DD",
  "endDate": "YYYY-MM-DD",
  "workType": "Een van: asfaltering, reparatie, onderhoud, renovatie, rioolwerkzaamheden, waterleiding, gasleiding, elektriciteit, overig",
  "alternativeRoute": "Alternatieve route beschrijving indien beschikbaar",
  "specialNotes": "Bijzondere opmerkingen of details",
  "emergencyServicesAccess": "Info over toegang voor hulpdiensten indien genoemd"
}

Probeer zo veel mogelijk informatie uit de email te halen. Als bepaalde informatie niet beschikbaar is, laat die velden dan leeg of geef een redelijke schatting.
Voor datums: als er geen specifieke datum staat, gebruik dan een redelijke schatting gebaseerd op de context.
`;

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          {
            role: "system",
            content: "Je bent een expert in het analyseren van Nederlandse wegwerkzaamheden emails. Geef alleen geldige JSON terug."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.1,
        max_tokens: 1000,
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new Error('Geen response ontvangen van AI');
      }

      // Parse the JSON response
      const cleanedContent = content.replace(/```json\n?|\n?```/g, '').trim();
      const parsedData = JSON.parse(cleanedContent);

      // Convert date strings to Date objects
      const processedData = {
        ...parsedData,
        startDate: parsedData.startDate ? new Date(parsedData.startDate) : new Date(),
        endDate: parsedData.endDate ? new Date(parsedData.endDate) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // Default to 1 week from now
      };

      console.log('AI processed email data:', processedData);
      return processedData;
    } catch (error) {
      console.error('Error processing email with AI:', error);

      // Fallback: create a basic notification for manual review
      return {
        title: 'Email verwerking - Handmatige controle vereist',
        description: emailText.substring(0, 500),
        location: 'Onbekend - zie email inhoud',
        startDate: new Date(),
        endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        workType: 'overig',
        alternativeRoute: '',
        specialNotes: 'Deze email kon niet automatisch worden verwerkt. Controleer de originele inhoud.',
        emergencyServicesAccess: '',
      };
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

_Specifiek voor hulpdiensten: ${notification.emergencyServicesAccess || 'Toegang niet gespecificeerd'}_`;

      return template;
    } catch (error) {
      console.error("Error generating communication message:", error);
      throw new Error("Failed to generate communication message");
    }
  }
}

export const aiService = new AIService();