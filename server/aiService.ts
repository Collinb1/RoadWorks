import OpenAI from "openai";
import { InsertNotification } from "@shared/schema";
import fs from "fs/promises";
import { createRequire } from "module";

// Geocoding service for address resolution
class GeocodingService {
  private static readonly BASE_URL = 'https://nominatim.openstreetmap.org';

  static async geocodeAddress(address: string, countryCode: string = 'NL'): Promise<{lat: number; lng: number} | null> {
    try {
      const params = new URLSearchParams({
        q: address,
        format: 'json',
        addressdetails: '1',
        limit: '1',
        countrycodes: countryCode
      });

      const response = await fetch(`${this.BASE_URL}/search?${params}`, {
        headers: {
          'User-Agent': 'Wegbeheer-App/1.0'
        }
      });

      if (!response.ok) {
        return null;
      }

      const results = await response.json();

      if (!results || results.length === 0) {
        return null;
      }

      const result = results[0];
      return {
        lat: parseFloat(result.lat),
        lng: parseFloat(result.lon)
      };
    } catch (error) {
      console.error('Geocoding error:', error);
      return null;
    }
  }
}

// Dynamic import to handle CommonJS module compatibility
let pdfParse: any;

// the newest OpenAI model is "gpt-4o" which was released May 13, 2024. do not change this unless explicitly requested by the user
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || '',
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
    // Use the same method as email processing to ensure consistency
    return this.processEmailText(text, customPrompt);
  }

  async processEmailText(text: string, customPrompt?: string): Promise<Omit<InsertNotification, 'createdById'> | null> {
    // If no OpenAI API key is set, create a basic notification
    if (!process.env.OPENAI_API_KEY) {
      console.log("No OpenAI API key found, creating basic notification");
      return this.createBasicNotification(text);
    }

    try {
      const prompt = customPrompt || `
Analyseer de volgende tekst over wegwerkzaamheden en extraheer de belangrijkste informatie. 
Retourneer een JSON object met de volgende velden:

- title: Korte titel (max 100 karakters)
- description: Beschrijving van de werkzaamheden (max 500 karakters)
- location: Locatie/wegvak (max 100 karakters)
- workType: Type werk (max 50 karakters)
- startDate: Startdatum (ISO format, schat indien niet gegeven)
- endDate: Einddatum (ISO format, schat indien niet gegeven)
- alternativeRoute: Alternatieve route indien vermeld
- specialNotes: Bijzondere opmerkingen
- emergencyServicesAccess: Toegang hulpdiensten info

Als de tekst geen relevante informatie over wegwerkzaamheden bevat, retourneer: {"skip": true, "reason": "Geen wegwerkzaamheden informatie gevonden"}

Tekst:
${text}`;

      const completion = await openai.chat.completions.create({
        messages: [{ role: "user", content: prompt }],
        model: "gpt-3.5-turbo",
        max_tokens: 1000,
        temperature: 0.1,
      });

      const response = completion.choices[0]?.message?.content;
      if (!response) {
        throw new Error("Geen response van OpenAI ontvangen");
      }

      const parsed = JSON.parse(response);

      if (parsed.skip) {
        throw new Error(parsed.reason || "Tekst bevat geen relevante informatie");
      }

      return {
        title: parsed.title || "Wegwerkzaamheden",
        description: parsed.description || text.substring(0, 500),
        location: parsed.location || "Locatie onbekend",
        startDate: parsed.startDate ? new Date(parsed.startDate) : new Date(),
        endDate: parsed.endDate ? new Date(parsed.endDate) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        workType: parsed.workType || "Wegwerkzaamheden",
        alternativeRoute: parsed.alternativeRoute || null,
        specialNotes: parsed.specialNotes || null,
        emergencyServicesAccess: parsed.emergencyServicesAccess || null,
      };
    } catch (error) {
      console.error("AI processing failed:", error);

      // If it's a parsing error or API quota error, rethrow
      if (error instanceof Error && (error.message.includes('quota') || error.message.includes('429'))) {
        throw error;
      }

      // For other errors, create basic notification
      return this.createBasicNotification(text);
    }
  }

  private async validateEmailForRoadWork(text: string): Promise<{
    isRoadWorkRelated: boolean;
    hasRoadClosure: boolean;
    hasSpecificPeriod: boolean;
    confidence: number;
    reason: string;
    closureDetails?: string;
    periodDetails?: string;
  }> {
    try {
      const validationPrompt = `Analyseer deze Nederlandse tekst en bepaal of het gaat over wegwerkzaamheden met wegafsluitingen.

BELANGRIJK: Geef alleen een JSON object terug zonder extra tekst.

{
  "isRoadWorkRelated": boolean (true als het over wegwerkzaamheden gaat),
  "hasRoadClosure": boolean (true als er wegafsluitingen zijn),
  "hasSpecificPeriod": boolean (true als er specifieke data/tijden genoemd worden),
  "confidence": number (0-100, hoe zeker ben je),
  "reason": "string (korte uitleg van je beslissing)",
  "closureDetails": "string of null (details over afsluitingen)",
  "periodDetails": "string of null (periode informatie)"
}

Tekst om te analyseren:
"""
${text}
"""`;

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [{ role: "user", content: validationPrompt }],
        temperature: 0.1,
        max_tokens: 300,
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new Error('No validation response from OpenAI');
      }

      const cleanedContent = content.replace(/```json\n?|\n?```/g, '').trim();
      return JSON.parse(cleanedContent);
    } catch (error) {
      console.error('Error validating email:', error);
      // Default to allowing processing if validation fails
      return {
        isRoadWorkRelated: true,
        hasRoadClosure: true,
        hasSpecificPeriod: false,
        confidence: 50,
        reason: 'Validation failed, defaulting to allow processing'
      };
    }
  }

  private createBasicNotification(text: string): Omit<InsertNotification, 'createdById'> {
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