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
      // First, check if this email actually contains road work information with specific focus on road closures
      const validationPrompt = `
Analyseer de volgende email tekst en bepaal of deze daadwerkelijk over wegwerkzaamheden gaat die leiden tot wegafsluitingen of verkeersbeperkingen voor een bepaalde periode.

Email tekst:
${emailText}

Geef je antwoord in het volgende JSON formaat:
{
  "isRoadWorkRelated": true/false,
  "hasRoadClosure": true/false,
  "hasSpecificPeriod": true/false,
  "confidence": 0-100,
  "reason": "Gedetailleerde uitleg waarom dit wel/niet relevant is voor wegbeheer",
  "closureDetails": "Beschrijving van welke wegen/doorgangen worden afgesloten",
  "periodDetails": "Beschrijving van de periode (start- en einddatum/tijd)"
}

STRENGE CRITERIA voor RELEVANTE content (ALLE moeten waar zijn):
1. Betreft daadwerkelijke wegwerkzaamheden, asfaltering, rioolwerkzaamheden, nutsvoorzieningen
2. Vermeld EXPLICIET wegafsluitingen, verkeersbeperkingen, doorgangen die worden geblokkeerd
3. Bevat DUIDELIJKE periode informatie (datum/tijd start en eind, of duur)

Voorbeelden van RELEVANTE content:
- "Van maandag 15 januari tot vrijdag 19 januari wordt de Hoofdstraat volledig afgesloten voor asfalteringswerkzaamheden"
- "Wegafsluiting Dorpsweg van 08:00 tot 16:00 uur wegens rioolwerkzaamheden"
- "Volledige afsluiting A12 van km 25 tot km 30 gedurende het weekend voor onderhoud"
- "Eénrichtingsverkeer op de Kerkstraat van 1 februari tot 15 februari door opbrekingen"

Voorbeelden van NIET-RELEVANTE content:
- Algemene nieuwsbrieven over wegwerkzaamheden zonder specifieke afsluitingen
- Aankondigingen zonder duidelijke periode
- Werkzaamheden zonder verkeershinder
- Algemene informatie over toekomstige plannen
- Persoonlijke emails, vergaderverzoeken, uitnodigingen
- Facturen, administratieve berichten, betalingsherinneringen
- Automatische systeem notificaties
- Out-of-office replies, vakantie berichten
- Spam, marketing emails, duplicaten, test emails

LET OP: Alleen emails die ALLE drie criteria bevatten (wegwerkzaamheden + wegafsluiting + specifieke periode) mogen als relevant worden gemarkeerd.
`;

      const validationResponse = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          {
            role: "system",
            content: "Je bent een expert in het herkennen van Nederlandse wegwerkzaamheden emails die leiden tot wegafsluitingen. Geef alleen geldige JSON terug. Wees streng in je beoordeling."
          },
          {
            role: "user",
            content: validationPrompt
          }
        ],
        temperature: 0.1,
        max_tokens: 400,
      });

      const validationContent = validationResponse.choices[0]?.message?.content;
      if (!validationContent) {
        console.log('Geen validatie response ontvangen van AI');
        return null;
      }

      const cleanedValidationContent = validationContent.replace(/```json\n?|\n?```/g, '').trim();
      const validation = JSON.parse(cleanedValidationContent);

      console.log('Email validation result:', validation);

      // Stricter validation: ALL three criteria must be met with high confidence
      const shouldProcess = validation.isRoadWorkRelated && 
                           validation.hasRoadClosure && 
                           validation.hasSpecificPeriod && 
                           validation.confidence >= 85;

      if (!shouldProcess) {
        console.log(`Email skipped: Criteria not met (confidence: ${validation.confidence}%)`);
        console.log(`- Road work related: ${validation.isRoadWorkRelated}`);
        console.log(`- Has road closure: ${validation.hasRoadClosure}`);
        console.log(`- Has specific period: ${validation.hasSpecificPeriod}`);
        console.log(`- Reason: ${validation.reason}`);
        return null;
      }

      console.log(`Email APPROVED for processing (confidence: ${validation.confidence}%)`);
      console.log(`- Closure details: ${validation.closureDetails}`);
      console.log(`- Period details: ${validation.periodDetails}`);

      // If validated as road work related, proceed with processing
      const prompt = `
Je bent een AI-assistent die helpt bij het verwerken van emails over wegwerkzaamheden die leiden tot wegafsluitingen.
Deze email is al gevalideerd als RELEVANT voor wegbeheer (bevat wegwerkzaamheden + wegafsluiting + specifieke periode).

Eerder gedetecteerde informatie:
- Wegafsluiting details: ${validation.closureDetails}
- Periode details: ${validation.periodDetails}

Email tekst:
${emailText}

Geef je antwoord in het volgende JSON formaat:
{
  "title": "Titel in formaat: 'Werkzaamheden [datum] - [status/staat] - [plaats]' bijvoorbeeld 'Werkzaamheden 15-01-2024 - Wegafsluiting - Hoofdstraat'",
  "description": "Uitgebreide beschrijving inclusief wegafsluiting details en gevolgen voor verkeer",
  "location": "Specifieke locatie/straatnaam waar de afsluiting plaatsvindt",
  "startDate": "YYYY-MM-DD",
  "endDate": "YYYY-MM-DD",
  "workType": "Een van: asfaltering, reparatie, onderhoud, renovatie, rioolwerkzaamheden, waterleiding, gasleiding, elektriciteit, overig",
  "alternativeRoute": "Alternatieve route beschrijving indien beschikbaar",
  "specialNotes": "BELANGRIJK: Benoem expliciet welke wegen/doorgangen worden afgesloten en voor welke periode",
  "emergencyServicesAccess": "Info over toegang voor hulpdiensten tijdens afsluiting"
}

BELANGRIJKE INSTRUCTIES:
- Titel moet ALTIJD dit formaat hebben: "Werkzaamheden [startdatum] - [type werkzaamheden/wegafsluiting] - [locatie]"
- Bijvoorbeeld: "Werkzaamheden 15-01-2024 - Wegafsluiting - Hoofdstraat Amsterdam"
- Bijvoorbeeld: "Werkzaamheden 20-02-2024 - Asfaltering - A12 km 25-30"
- Focus op de wegafsluiting aspecten in beschrijving
- In specialNotes: vermeld altijd de specifieke wegafsluitingen en periode
- Zorg dat startDate en endDate zo accuraat mogelijk zijn gebaseerd op de email
- Als er tijden worden genoemd, neem deze mee in de specialNotes
- Maak duidelijk welke impact dit heeft op het verkeer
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

      // Check if it's a quota/rate limit error
      if (error instanceof Error && (error.message.includes('quota') || error.message.includes('rate limit') || error.message.includes('429'))) {
        console.log('OpenAI quota exceeded, creating basic notification without AI processing');
        
        // Try to extract basic information from the text for a better title
        const textLower = emailText.toLowerCase();
        let workType = 'overig';
        let location = 'Locatie onbekend';
        
        // Simple keyword detection for work type
        if (textLower.includes('asfalter') || textLower.includes('asfalt')) {
          workType = 'asfaltering';
        } else if (textLower.includes('riool') || textLower.includes('riolering')) {
          workType = 'rioolwerkzaamheden';
        } else if (textLower.includes('onderhoud')) {
          workType = 'onderhoud';
        } else if (textLower.includes('reparatie') || textLower.includes('herstel')) {
          workType = 'reparatie';
        } else if (textLower.includes('waterleiding') || textLower.includes('water')) {
          workType = 'waterleiding';
        } else if (textLower.includes('gas') || textLower.includes('gasleiding')) {
          workType = 'gasleiding';
        } else if (textLower.includes('elektr') || textLower.includes('kabel')) {
          workType = 'elektriciteit';
        }
        
        // Try to extract location - look for common street/location patterns
        const locationPatterns = [
          /(?:straat|weg|laan|plein|park|brug|tunnel|rotonde)\s*([a-zA-Z\s]+?)(?:\s|$|,|\.|;)/gi,
          /([a-zA-Z\s]+?)(?:straat|weg|laan|plein|park|brug|tunnel|rotonde)/gi,
          /(?:te|in|aan|op)\s+([A-Z][a-zA-Z\s]+?)(?:\s|$|,|\.|;)/g
        ];
        
        for (const pattern of locationPatterns) {
          const matches = emailText.match(pattern);
          if (matches && matches.length > 0) {
            // Take the first reasonable match
            const match = matches[0].trim();
            if (match.length > 3 && match.length < 50) {
              location = match;
              break;
            }
          }
        }
        
        // Clean up location
        location = location.replace(/^(te|in|aan|op)\s+/i, '').trim();
        
        // Create a more meaningful title
        const today = new Date().toLocaleDateString('nl-NL');
        const title = `Werkzaamheden ${today} - ${workType} - ${location}`;
        
        // Create a basic notification without AI processing
        return {
          title: title.length > 100 ? `Werkzaamheden ${today} - ${workType}` : title,
          description: `Automatische AI verwerking niet beschikbaar (quota overschreden). Gedetecteerd werktype: ${workType}. Bestand inhoud: ${emailText.substring(0, 200)}${emailText.length > 200 ? '...' : ''}`,
          location: location === 'Locatie onbekend' ? "Handmatig invullen uit bestand" : location,
          startDate: new Date(),
          endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 1 week from now
          workType: workType as const,
          alternativeRoute: null,
          specialNotes: `BELANGRIJK: Dit bestand is geüpload maar kon niet automatisch verwerkt worden door AI (quota overschreden). Controleer alle gegevens handmatig en pas aan waar nodig.\n\nGedetecteerd werktype: ${workType}\nGedetecteerde locatie: ${location}\n\nOriginele inhoud:\n${emailText.substring(0, 500)}${emailText.length > 500 ? '...' : ''}`,
          emergencyServicesAccess: null,
        };
      }

      // For other errors, return null so email gets skipped
      return null;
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