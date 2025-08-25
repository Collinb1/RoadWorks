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
      const fileName = originalName || filePath;
      const ext = fileName.toLowerCase().split('.').pop();

      if (ext === 'pdf') {
        // Dynamic import of pdf-parse
        if (!pdfParse) {
          try {
            const pdfParseModule = await import('pdf-parse');
            pdfParse = pdfParseModule.default || pdfParseModule;
          } catch (importError) {
            const require = createRequire(import.meta.url);
            pdfParse = require('pdf-parse');
          }
        }

        const data = await pdfParse(dataBuffer);
        return data.text;
      } else if (ext === 'txt') {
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

  async processText(text: string, customPrompt?: string): Promise<Omit<InsertNotification, 'createdById'> | null> {
    try {
      console.log('=== AI SERVICE DEBUG ===');
      console.log('Input text:', text);
      console.log('Text length:', text.length);

      // First, check if this text actually contains road work information
      const textLower = text.toLowerCase();
      const roadWorkKeywords = [
        'wegafsluiting', 'afgesloten', 'afsluiting', 'wegwerkzaamheden',
        'werkzaamheden', 'kappen', 'snoeien', 'onderhoud',
        'reparatie', 'asfaltering', 'riool', 'waterleiding', 'gasleiding',
        'verkeer', 'omleiding', 'doorgang', 'bereikbaar'
      ];

      const hasRoadWorkKeywords = roadWorkKeywords.some(keyword => textLower.includes(keyword));
      console.log('Has road work keywords:', hasRoadWorkKeywords);
      console.log('Keywords found:', roadWorkKeywords.filter(keyword => textLower.includes(keyword)));

      if (!hasRoadWorkKeywords) {
        console.log('No road work keywords found - returning null');
        return null;
      }

      // Create a very explicit prompt
      const systemPrompt = `Je bent een expert in het analyseren van Nederlandse teksten over wegwerkzaamheden.

BELANGRIJKE REGELS:
1. Analyseer ALLEEN de gegeven tekst
2. Gebruik GEEN verzonnen informatie
3. Als informatie niet in de tekst staat, gebruik dan null
4. Als de tekst niet over wegwerkzaamheden gaat, geef 'NOT_RELEVANT' terug

Geef een JSON object terug met deze exacte velden:
{
  "title": "Exacte titel uit de tekst of korte samenvatting",
  "description": "Beschrijving gebaseerd op tekst",
  "location": "Locatie uit tekst of null",
  "startDate": "YYYY-MM-DD uit tekst of null",
  "endDate": "YYYY-MM-DD uit tekst of null", 
  "startTime": "HH:MM uit tekst of null",
  "endTime": "HH:MM uit tekst of null",
  "workType": "Een van: asfaltering, reparatie, onderhoud, renovatie, rioolwerkzaamheden, waterleiding, gasleiding, elektriciteit, overig",
  "alternativeRoute": "Route uit tekst of null",
  "specialNotes": "Opmerkingen uit tekst of null",
  "emergencyServicesAccess": "Info uit tekst of null"
}

Als de tekst NIET over wegwerkzaamheden gaat, geef dan alleen terug: "NOT_RELEVANT"`;

      const userPrompt = `Analyseer deze tekst:

"""
${text}
"""

Geef het JSON object terug zoals gevraagd.`;

      console.log('Sending to OpenAI...');
      console.log('System prompt length:', systemPrompt.length);
      console.log('User prompt length:', userPrompt.length);

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          {
            role: "system",
            content: systemPrompt
          },
          {
            role: "user", 
            content: userPrompt
          }
        ],
        temperature: 0.1,
        max_tokens: 800,
      });

      const content = response.choices[0]?.message?.content;
      console.log('Raw AI Response:', content);

      if (!content) {
        console.log('No response from AI');
        return null;
      }

      // Clean the response
      let cleanedContent = content.replace(/```json\n?|\n?```/g, '').trim();
      console.log('Cleaned content:', cleanedContent);

      // Check if AI said this is not relevant
      if (cleanedContent === 'NOT_RELEVANT' || cleanedContent.includes('NOT_RELEVANT')) {
        console.log('AI determined text is not relevant');
        return null;
      }

      // Try to parse JSON
      try {
        const parsedData = JSON.parse(cleanedContent);
        console.log('Successfully parsed AI data:', parsedData);

        // Process dates with times
        let startDate = new Date();
        if (parsedData.startDate) {
          startDate = new Date(parsedData.startDate);
          if (parsedData.startTime && parsedData.startTime !== null) {
            const [hours, minutes] = parsedData.startTime.split(':').map(Number);
            if (!isNaN(hours) && !isNaN(minutes)) {
              startDate.setHours(hours, minutes, 0, 0);
            }
          }
        }

        let endDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
        if (parsedData.endDate) {
          endDate = new Date(parsedData.endDate);
          if (parsedData.endTime && parsedData.endTime !== null) {
            const [hours, minutes] = parsedData.endTime.split(':').map(Number);
            if (!isNaN(hours) && !isNaN(minutes)) {
              endDate.setHours(hours, minutes, 0, 0);
            }
          }
        }

        console.log('Final processed dates:', { startDate, endDate });

        return {
          ...parsedData,
          startDate,
          endDate,
        };
      } catch (parseError) {
        console.error('Error parsing AI response:', parseError);
        console.log('Creating fallback notification');
        return this.createFallbackNotification(text);
      }
    } catch (error) {
      console.error('Error processing text with AI:', error);
      console.log('Creating fallback notification due to AI error');
      return this.createFallbackNotification(text);
    }
  }

  private createFallbackNotification(text: string): Omit<InsertNotification, 'createdById'> {
    // Extract basic information from text
    const textLower = text.toLowerCase();
    let workType = 'overig';
    let location = 'Locatie uit tekst';
    let title = 'Werkzaamheden';

    // Detect work type from keywords
    if (textLower.includes('kappen') || textLower.includes('snoeien')) {
      workType = 'onderhoud';
      title = 'Boom onderhoud';
    } else if (textLower.includes('riool')) {
      workType = 'rioolwerkzaamheden';
      title = 'Rioolwerkzaamheden';
    } else if (textLower.includes('asfalt')) {
      workType = 'asfaltering';
      title = 'Asfaltwerkzaamheden';
    } else if (textLower.includes('wegafsluiting')) {
      workType = 'reparatie';
      title = 'Wegafsluiting';
    }

    // Try to extract location
    const locationMatch = text.match(/([A-Z][a-zA-Z\s]+\d*[a-zA-Z\s]*)/g);
    if (locationMatch && locationMatch.length > 0) {
      location = locationMatch[0].substring(0, 50);
    }

    // Create title from text start
    const titleMatch = text.match(/^([^:]+:?\s*[^:]+)/);
    if (titleMatch) {
      title = titleMatch[1].substring(0, 80);
    }

    console.log('Created fallback notification:', { title, location, workType });

    return {
      title: title,
      description: `Automatisch verwerkt: ${text.substring(0, 200)}${text.length > 200 ? '...' : ''}`,
      location: location,
      startDate: new Date(),
      endDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
      workType: workType,
      alternativeRoute: null,
      specialNotes: `BELANGRIJK: Deze melding is automatisch aangemaakt omdat AI processing faalde. Controleer alle gegevens.\n\nOriginele tekst:\n${text}`,
      emergencyServicesAccess: null,
    };
  }

  // ... rest of the methods for email processing etc would go here
}

export default new AIService();