import OpenAI from "openai";
import { InsertNotification } from "@shared/schema";
import fs from "fs/promises";
import { createRequire } from "module";
import { storage } from "./storage";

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
    // Use the same method as email processing to ensure consistency
    return this.processEmailText(text, customPrompt);
  }

  async processEmailText(text: string, customPrompt?: string): Promise<Omit<InsertNotification, 'createdById'> | null> {
    try {
      console.log('Processing email text with AI...');

      // First validate if this is road work related and has closures
      const validationResult = await this.validateEmailForRoadWork(text);
      console.log('Email validation result:', validationResult);

      if (!validationResult.isRoadWorkRelated || !validationResult.hasRoadClosure) {
        console.log(`Email NOT APPROVED - Road work: ${validationResult.isRoadWorkRelated}, Has closure: ${validationResult.hasRoadClosure}`);
        return null;
      }

      console.log(`Email APPROVED for processing (confidence: ${validationResult.confidence}%)`);
      if (validationResult.closureDetails) {
        console.log(`- Closure details: ${validationResult.closureDetails}`);
      }
      if (validationResult.periodDetails) {
        console.log(`- Period details: ${validationResult.periodDetails}`);
      }

      // Process with AI to extract structured data
      const systemPrompt = customPrompt || `Je bent een expert in het analyseren van Nederlandse berichten over wegafsluitingen en verkeersmaatregelen.

CRUCIALE REGELS:
1. Analyseer ALLEEN de gegeven tekst
2. Gebruik GEEN fictieve of verzonnen datums/locaties/informatie  
3. Als een datum/tijd/locatie niet expliciet in de tekst staat, gebruik dan null
4. Baseer ALLES op de werkelijke inhoud van de tekst
5. Accepteer alle soorten wegafsluitingen: wegwerkzaamheden, evenementen, calamiteiten, onderhoud

DATUM EXTRACTIE REGELS:
- Zoek naar Nederlandse datumformaten: "2 januari 2024", "02-01-2024", "2/1/24", "maandag 2 januari"
- Zoek naar tijdperiodes: "van 8:00 tot 16:00", "tussen 9.00 en 17.00 uur"
- Zoek naar relatieve datums: "morgen", "volgende week", "vanaf maandag"
- Als alleen een startdatum gevonden wordt, probeer een einddatum af te leiden uit context
- Als tijden worden genoemd zonder datum, combineer met gevonden datum
- Let op werkdagen vs weekenden ("werkdagen", "ma t/m vr")
- BELANGRIJK: Als geen jaartal wordt genoemd in de tekst, gebruik dan ALTIJD het huidige jaar ${new Date().getFullYear()}
- Gebruik NOOIT 2023 of andere jaren die niet expliciet in de tekst staan

Geef een JSON object terug met deze exacte structuur:
{
  "title": "Titel gebaseerd op tekstinhoud (max 100 tekens)",
  "description": "Samenvatting van de wegafsluiting/verkeersmaatregelen", 
  "location": "Exacte locatie uit tekst of null",
  "startDate": "YYYY-MM-DD uit tekst of null",
  "startTime": "HH:MM uit tekst of null",
  "endDate": "YYYY-MM-DD uit tekst of null", 
  "endTime": "HH:MM uit tekst of null",
  "workType": "Een van: asfaltering, reparatie, onderhoud, renovatie, rioolwerkzaamheden, waterleiding, gasleiding, elektriciteit, evenement, calamiteit, overig",
  "alternativeRoute": "Omleidingsinfo uit tekst of null",
  "specialNotes": "Belangrijke opmerkingen uit tekst",
  "emergencyServicesAccess": "Hulpdiensten toegang info uit tekst of null"
}`;

      const userPrompt = `Analyseer deze Nederlandse email over wegwerkzaamheden en extract de informatie:

"""
${text}
"""

Geef alleen het JSON object terug zonder extra tekst.`;

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        temperature: 0.1,
        max_tokens: 1000,
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new Error('No response from OpenAI');
      }

      // Clean and parse the response
      let cleanedContent = content.replace(/```json\n?|\n?```/g, '').trim();

      // Remove any markdown formatting that might be present
      cleanedContent = cleanedContent.replace(/^```\w*\n?|\n?```$/g, '').trim();

      let parsedData;
      try {
        parsedData = JSON.parse(cleanedContent);
        console.log('AI processed email data:', parsedData);
      } catch (parseError) {
        console.error('JSON parsing failed. Raw content:', cleanedContent);
        console.error('Parse error:', parseError);

        // Try to extract JSON from the content using regex
        const jsonMatch = cleanedContent.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          try {
            parsedData = JSON.parse(jsonMatch[0]);
            console.log('Successfully parsed JSON from extracted match:', parsedData);
          } catch (extractError) {
            console.error('Extraction parsing also failed:', extractError);
            throw new Error(`AI response parsing failed: ${(parseError as Error).message}`);
          }
        } else {
          throw new Error(`No valid JSON found in AI response: ${cleanedContent.substring(0, 200)}...`);
        }
      }

      // Try to geocode the location if provided
      let coordinates = null;
      if (parsedData.location) {
        console.log('Attempting to geocode location:', parsedData.location);
        try {
          coordinates = await GeocodingService.geocodeAddress(parsedData.location);
          if (coordinates) {
            console.log('Successfully geocoded location:', coordinates);
          } else {
            console.log('Could not geocode location:', parsedData.location);
          }
        } catch (error) {
          console.error('Geocoding failed:', error);
        }
      }

      // Helper function to parse Dutch dates more reliably
      const parseDutchDate = (dateStr: string, timeStr?: string, defaultHour = 9): Date => {
        if (!dateStr || dateStr === 'null') {
          return new Date();
        }

        let parsedDate: Date;
        const currentYear = new Date().getFullYear();

        // Try different Dutch date formats
        if (dateStr.includes('T') || dateStr.includes(' ')) {
          // ISO format or date with time
          parsedDate = new Date(dateStr);
        } else if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
          // YYYY-MM-DD format
          parsedDate = new Date(dateStr + 'T12:00:00');
        } else if (dateStr.match(/^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}$/)) {
          // DD-MM-YYYY or DD/MM/YYYY format
          const parts = dateStr.split(/[-/]/);
          const day = parseInt(parts[0]);
          const month = parseInt(parts[1]) - 1; // Month is 0-indexed
          const year = parseInt(parts[2]);
          const fullYear = year < 100 ? 2000 + year : year;
          parsedDate = new Date(fullYear, month, day, defaultHour, 0, 0, 0);
        } else if (dateStr.match(/^\d{1,2}[-/]\d{1,2}$/)) {
          // DD-MM format without year - use current year
          const parts = dateStr.split(/[-/]/);
          const day = parseInt(parts[0]);
          const month = parseInt(parts[1]) - 1; // Month is 0-indexed
          parsedDate = new Date(currentYear, month, day, defaultHour, 0, 0, 0);
          console.log(`Date without year detected: ${dateStr}, using current year ${currentYear}`);
        } else {
          // Try to parse as-is and fallback
          parsedDate = new Date(dateStr);
          if (isNaN(parsedDate.getTime())) {
            console.warn(`Could not parse date: ${dateStr}, using current date with current year ${currentYear}`);
            parsedDate = new Date();
            parsedDate.setHours(defaultHour, 0, 0, 0);
          }
        }

        // Apply time if provided
        if (timeStr && timeStr !== 'null') {
          const timeMatch = timeStr.match(/(\d{1,2})[:.;](\d{2})/);
          if (timeMatch) {
            const hours = parseInt(timeMatch[1]);
            const minutes = parseInt(timeMatch[2]);
            if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
              parsedDate.setHours(hours, minutes, 0, 0);
            }
          }
        } else if (!dateStr.includes('T') && !dateStr.includes(' ')) {
          // Set default time if no time was specified
          parsedDate.setHours(defaultHour, 0, 0, 0);
        }

        // Validate that the year is reasonable - if not, use current year
        const parsedYear = parsedDate.getFullYear();
        if (parsedYear < currentYear - 1 || parsedYear > currentYear + 10) {
          console.warn(`Invalid year detected: ${parsedYear}, replacing with current year ${currentYear}`);
          parsedDate.setFullYear(currentYear);
        }
        
        // Extra check: never allow 2023 to be used unless it's actually 2023
        if (parsedYear === 2023 && currentYear !== 2023) {
          console.warn(`Detected hardcoded year 2023, replacing with current year ${currentYear}`);
          parsedDate.setFullYear(currentYear);
        }

        return parsedDate;
      };

      // Create start date with time
      let startDate = parseDutchDate(parsedData.startDate, parsedData.startTime, 9);

      // Create end date with time
      let endDate: Date;
      if (parsedData.endDate && parsedData.endDate !== 'null' && parsedData.endDate !== null) {
        endDate = parseDutchDate(parsedData.endDate, parsedData.endTime, 16);
      } else {
        // If no end date specified, default to same day at 16:00 or next day if start is late
        endDate = new Date(startDate);
        if (startDate.getHours() >= 16) {
          // If start time is late, end next day
          endDate.setDate(endDate.getDate() + 1);
          endDate.setHours(16, 0, 0, 0);
        } else {
          // Same day, end at 16:00
          endDate.setHours(16, 0, 0, 0);
        }
        
        // Ensure end is always after start
        if (endDate <= startDate) {
          endDate = new Date(startDate.getTime() + 8 * 60 * 60 * 1000); // Add 8 hours
        }
      }

      // Generate WhatsApp template - will be updated with actual notification ID after creation
      const whatsappTemplate = await this.generateWhatsAppTemplate({
        title: parsedData.title || 'Wegwerkzaamheden',
        location: parsedData.location && parsedData.location !== 'null' ? parsedData.location : null,
        startDate,
        endDate,
        workType: parsedData.workType || 'overig',
        alternativeRoute: parsedData.alternativeRoute && parsedData.alternativeRoute !== 'null' ? parsedData.alternativeRoute : null,
        specialNotes: parsedData.specialNotes && parsedData.specialNotes !== 'null' ? parsedData.specialNotes : null,
        emergencyServicesAccess: parsedData.emergencyServicesAccess && parsedData.emergencyServicesAccess !== 'null' ? parsedData.emergencyServicesAccess : null,
      });

      return {
        title: parsedData.title || 'Wegwerkzaamheden',
        description: parsedData.description || 'Geen beschrijving beschikbaar',
        location: parsedData.location && parsedData.location !== 'null' ? parsedData.location : null,
        startDate,
        endDate,
        workType: parsedData.workType || 'overig',
        alternativeRoute: parsedData.alternativeRoute && parsedData.alternativeRoute !== 'null' ? parsedData.alternativeRoute : null,
        specialNotes: parsedData.specialNotes && parsedData.specialNotes !== 'null' ? parsedData.specialNotes : null,
        emergencyServicesAccess: parsedData.emergencyServicesAccess && parsedData.emergencyServicesAccess !== 'null' ? parsedData.emergencyServicesAccess : null,
        latitude: coordinates?.lat?.toString() || null,
        longitude: coordinates?.lng?.toString() || null,
        whatsappTemplate: whatsappTemplate,
      };
    } catch (error) {
      console.error('Error processing email text with AI:', error);
      throw error;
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
      const validationPrompt = `Analyseer deze Nederlandse tekst en bepaal of er wegafsluitingen of verkeersmaatregelen zijn die relevant zijn voor wegbeheer.

RUIME CRITERIA:
- Wegwerkzaamheden (asfalt, riool, onderhoud, etc.)
- Evenementen die wegen afsluiten
- Calamiteiten die wegafsluitingen veroorzaken
- Geplande wegafsluitingen om welke reden dan ook
- Verkeersmaatregelen die de doorgang beperken

BELANGRIJK: Geef alleen een JSON object terug zonder extra tekst.

{
  "isRoadWorkRelated": boolean (true als er wegafsluitingen/verkeersmaatregelen zijn),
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

      let cleanedContent = content.replace(/```json\n?|\n?```/g, '').trim();

      // Remove any markdown formatting
      cleanedContent = cleanedContent.replace(/^```\w*\n?|\n?```$/g, '').trim();

      try {
        const result = JSON.parse(cleanedContent);

        // Als er wegafsluitingen zijn, accepteren we het ongeacht de reden
        if (result.hasRoadClosure) {
          result.isRoadWorkRelated = true;
        }

        return result;
      } catch (parseError) {
        console.error('Validation JSON parsing failed. Raw content:', cleanedContent);
        console.error('Parse error:', parseError);

        // Try to extract JSON from the content
        const jsonMatch = cleanedContent.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          try {
            const result = JSON.parse(jsonMatch[0]);
            if (result.hasRoadClosure) {
              result.isRoadWorkRelated = true;
            }
            return result;
          } catch (extractError) {
            console.error('Extraction parsing also failed:', extractError);
          }
        }

        // Return default validation if parsing fails
        return {
          isRoadWorkRelated: true,
          hasRoadClosure: true,
          hasSpecificPeriod: false,
          confidence: 50,
          reason: `JSON parsing failed: ${(parseError as Error).message}`
        };
      }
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

  async previewText(text: string): Promise<Omit<InsertNotification, 'createdById'> | null> {
    // Use the same logic as processText but don't save - just return the structured data
    console.log('previewText called with text length:', text.length);
    return this.processEmailText(text);
  }

  private async generateWhatsAppTemplate(data: {
    title: string;
    location: string | null;
    startDate: Date;
    endDate: Date;
    workType: string;
    alternativeRoute: string | null;
    specialNotes: string | null;
    emergencyServicesAccess: string | null;
  }, notificationId?: string): Promise<string> {
    try {
      // Get the WhatsApp prompt from settings
      const aiPrompts = await storage.getAiPrompts();
      const whatsappPrompt = aiPrompts?.whatsapp;

      // If no custom prompt is set, use the default template
      if (!whatsappPrompt || whatsappPrompt.trim() === '') {
        return this.generateDefaultWhatsAppTemplate(data, notificationId);
      }

      // Format dates for AI processing
      const formatDateTime = (date: Date) => {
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

      const startDateTime = formatDateTime(data.startDate);
      const endDateTime = formatDateTime(data.endDate);
      const publicUrl = notificationId ? `https://wegbeheer.replit.app/public/notification/${notificationId}` : 'Meer informatie beschikbaar via de wegbeheer app';

      // Create structured data for AI
      const notificationData = {
        title: data.title,
        description: `Van ${startDateTime} tot ${endDateTime} vinden er ${data.workType} plaats aan ${data.location || 'onbekende locatie'}.`,
        location: data.location || 'onbekende locatie',
        startDateTime,
        endDateTime,
        workType: data.workType,
        alternativeRoute: data.alternativeRoute,
        specialNotes: data.specialNotes,
        emergencyServicesAccess: data.emergencyServicesAccess,
        publicUrl
      };

      // Use AI to generate WhatsApp message based on custom prompt
      const systemPrompt = `${whatsappPrompt}

Je krijgt gestructureerde data over wegwerkzaamheden. Gebruik deze data om een WhatsApp bericht te maken volgens de gegeven instructies.

BELANGRIJKE REGELS:
1. Gebruik ALLEEN de gegeven data - verzin geen extra informatie
2. Als data null of leeg is, vermeld het niet of gebruik een algemene formulering
3. Houd WhatsApp-formatting aan: *vet*, _cursief_, geen HTML
4. Maximaal 1000 karakters
5. Gebruik Nederlandse datum/tijd formatting
6. Voeg altijd de publicUrl toe aan het einde`;

      const userPrompt = `Maak een WhatsApp bericht voor deze wegwerkzaamheden:

${JSON.stringify(notificationData, null, 2)}

Geef alleen het WhatsApp bericht terug, zonder extra uitleg.`;

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        temperature: 0.3,
        max_tokens: 500,
      });

      const aiTemplate = response.choices[0]?.message?.content?.trim();
      
      if (!aiTemplate) {
        console.error('AI failed to generate WhatsApp template, using default');
        return this.generateDefaultWhatsAppTemplate(data, notificationId);
      }

      return aiTemplate;
      
    } catch (error) {
      console.error('Error generating AI WhatsApp template:', error);
      // Fallback to default template on error
      return this.generateDefaultWhatsAppTemplate(data, notificationId);
    }
  }

  private generateDefaultWhatsAppTemplate(data: {
    title: string;
    location: string | null;
    startDate: Date;
    endDate: Date;
    workType: string;
    alternativeRoute: string | null;
    specialNotes: string | null;
    emergencyServicesAccess: string | null;
  }, notificationId?: string): string {
    const formatDateTime = (date: Date) => {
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

    const startDateTime = formatDateTime(data.startDate);
    const endDateTime = formatDateTime(data.endDate);

    // Generate more complete template without placeholders
    const locationStr = data.location || 'locatie onbekend';
    const workTypeStr = data.workType === 'overig' ? 'werkzaamheden' : data.workType;
    
    // Create more natural alternative route text
    let alternativeText = '';
    if (data.alternativeRoute) {
      alternativeText = `Het verkeer kan ${data.alternativeRoute}.`;
    } else {
      alternativeText = 'Verkeer wordt omgeleid via alternatieve routes.';
    }

    // Create more natural emergency services text  
    let emergencyText = '';
    if (data.emergencyServicesAccess) {
      emergencyText = data.emergencyServicesAccess;
    } else {
      emergencyText = 'Nood- en hulpdiensten kunnen gebruik maken van alternatieve routes.';
    }

    // Create more natural special notes
    let specialNotesText = '';
    if (data.specialNotes) {
      specialNotesText = data.specialNotes;
    } else {
      specialNotesText = 'Weggebruikers worden verzocht rekening te houden met mogelijke vertraging.';
    }

    // Generate public URL if notification ID is available
    const publicUrl = notificationId ? `https://wegbeheer.replit.app/public/notification/${notificationId}` : 'Meer informatie beschikbaar via de wegbeheer app';

    const template = `*Werkzaamheden ${locationStr} ${data.startDate.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })}*

Van ${startDateTime} tot ${endDateTime} vinden er ${workTypeStr} plaats aan ${locationStr}.
Hierdoor is de weg afgesloten. ${alternativeText}

Bijzonderheden: ${specialNotesText}

_Specifiek voor hulpdiensten: ${emergencyText}_

Voor meer info: ${publicUrl}`;

    return template;
  }
}

export default new AIService();