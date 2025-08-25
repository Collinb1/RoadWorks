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

  async processText(text: string, customPrompt?: string): Promise<Omit<InsertNotification, 'createdById'> | null> {
    try {
      // Check if this text contains explicit road closure information
      const textLower = text.toLowerCase();
      const hasExplicitClosure = textLower.includes('wegafsluiting') || 
                                  textLower.includes('afgesloten') ||
                                  textLower.includes('afsluiting') ||
                                  textLower.includes('geen doorgang') ||
                                  textLower.includes('kappen') ||
                                  textLower.includes('snoeien') ||
                                  textLower.includes('werkzaamheden');
      
      console.log('Processing text with AI:', text.substring(0, 100) + '...');
      console.log('Has explicit closure keywords:', hasExplicitClosure);

      let prompt = `
Je bent een AI-assistent die helpt bij het verwerken van tekst over wegwerkzaamheden.

Analyseer de volgende tekst en verwerk deze tot een melding:

${text}

${customPrompt ? `\nExtra instructies:\n${customPrompt}` : ''}

BELANGRIJKE REGEL: Als de tekst woorden bevat zoals "wegafsluiting", "afgesloten", "kappen", "snoeien", "werkzaamheden", dan is dit ALTIJD relevant en moet je het verwerken.

TIJD EXTRACTIE: Let goed op tijden in de tekst (bijv. "tussen 09:00 en 16:00", "van 8:00 tot 17:00"). Gebruik deze voor startTime en endTime.

Geef ALTIJD een JSON antwoord in het volgende formaat (geef nooit null terug):
{
  "title": "Titel van de werkzaamheden (bijvoorbeeld: 'WEGAFSLUITING: De Kwakel 2 Kortenhoef')",
  "description": "Uitgebreide beschrijving inclusief wegafsluiting details",
  "location": "Locatie (bijvoorbeeld: 'De Kwakel 2, Kortenhoef')",
  "startDate": "YYYY-MM-DD (probeer uit tekst te halen, anders vandaag)",
  "endDate": "YYYY-MM-DD (probeer uit tekst te halen, anders morgen)",
  "startTime": "HH:mm (starttijd uit tekst, bijv. '09:00')",
  "endTime": "HH:mm (eindtijd uit tekst, bijv. '16:00')",
  "workType": "Een van: asfaltering, reparatie, onderhoud, renovatie, rioolwerkzaamheden, waterleiding, gasleiding, elektriciteit, overig",
  "alternativeRoute": "Alternatieve route indien beschikbaar of null",
  "specialNotes": "Bijzondere opmerkingen inclusief wegafsluiting details en tijden",
  "emergencyServicesAccess": "Info over toegang hulpdiensten of null"
}
`;

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          {
            role: "system",
            content: "Je bent een expert in het analyseren van Nederlandse wegwerkzaamheden teksten. Geef ALTIJD geldige JSON terug, nooit null. Focus op wegafsluitingen en verkeersbeperkingen."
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
      console.log('AI Response:', content);
      
      if (!content) {
        throw new Error('Geen response van AI');
      }

      // Clean the response
      let cleanedContent = content.replace(/```json\n?|\n?```/g, '').trim();
      
      // If response is null or empty, create fallback
      if (cleanedContent === 'null' || !cleanedContent) {
        console.log('AI returned null, creating fallback notification');
        return this.createFallbackNotification(text);
      }

      try {
        const parsedData = JSON.parse(cleanedContent);
        console.log('Successfully parsed AI data:', parsedData);

        // Create start date with time
        let startDate = new Date();
        if (parsedData.startDate) {
          // Parse date in local timezone to avoid UTC conversion issues
          const dateStr = parsedData.startDate;
          if (dateStr.includes('T') || dateStr.includes(' ')) {
            startDate = new Date(dateStr);
          } else {
            // If only date is provided, create date at noon to avoid timezone issues
            startDate = new Date(dateStr + 'T12:00:00');
          }
          
          if (parsedData.startTime) {
            const [hours, minutes] = parsedData.startTime.split(':').map(Number);
            if (!isNaN(hours) && !isNaN(minutes)) {
              startDate.setHours(hours, minutes, 0, 0);
            }
          } else if (!dateStr.includes('T') && !dateStr.includes(' ')) {
            // Default to 09:00 if no time specified
            startDate.setHours(9, 0, 0, 0);
          }
        }

        // Create end date with time
        let endDate = new Date(Date.now() + 24 * 60 * 60 * 1000); // Default to 1 day from now
        if (parsedData.endDate) {
          // Parse date in local timezone to avoid UTC conversion issues
          const dateStr = parsedData.endDate;
          if (dateStr.includes('T') || dateStr.includes(' ')) {
            endDate = new Date(dateStr);
          } else {
            // If only date is provided, create date at noon to avoid timezone issues
            endDate = new Date(dateStr + 'T12:00:00');
          }
          
          if (parsedData.endTime) {
            const [hours, minutes] = parsedData.endTime.split(':').map(Number);
            if (!isNaN(hours) && !isNaN(minutes)) {
              endDate.setHours(hours, minutes, 0, 0);
            }
          } else if (!dateStr.includes('T') && !dateStr.includes(' ')) {
            // Default to 16:00 if no time specified
            endDate.setHours(16, 0, 0, 0);
          }
        }

        console.log('Processed dates:', { startDate, endDate });

        return {
          ...parsedData,
          startDate,
          endDate,
        };
      } catch (parseError) {
        console.error('Error parsing AI response:', parseError);
        console.log('Creating fallback notification due to parse error');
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

    // Detect work type
    if (textLower.includes('kappen') || textLower.includes('snoeien')) {
      workType = 'onderhoud';
      title = 'Boom onderhoud';
    } else if (textLower.includes('riool')) {
      workType = 'rioolwerkzaamheden';
    } else if (textLower.includes('asfalt')) {
      workType = 'asfaltering';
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
      endDate: new Date(Date.now() + 24 * 60 * 60 * 1000), // 1 day from now
      workType: workType,
      alternativeRoute: null,
      specialNotes: `BELANGRIJK: Deze melding is automatisch aangemaakt omdat AI processing faalde. Controleer alle gegevens.\n\nOriginele tekst:\n${text}`,
      emergencyServicesAccess: null,
    };
  }

  async processEmailText(emailText: string, customPrompt?: string): Promise<Omit<InsertNotification, 'createdById'> | null> {
    try {
      // Load custom settings
      const { storage } = await import('./storage');
      const aiSettings = await storage.getAiPrompts();

      // First, check if this email actually contains road work information with specific focus on road closures
      let validationPrompt = `
Analyseer de volgende email tekst en bepaal of deze daadwerkelijk over wegwerkzaamheden gaat die leiden tot wegafsluitingen of verkeersbeperkingen voor een bepaalde periode.`;

      // Add custom validation prompt if configured
      if (aiSettings?.email) {
        validationPrompt += `\n\nExtra criteria voor email validatie:\n${aiSettings.email}`;
      }

      validationPrompt += `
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

CRITERIA voor RELEVANTE content:
1. Betreft daadwerkelijke wegwerkzaamheden, asfaltering, rioolwerkzaamheden, nutsvoorzieningen, onderhoud, kappen/snoeien
2. Vermeld EXPLICIET wegafsluitingen, verkeersbeperkingen, doorgangen die worden geblokkeerd
3. Bevat DUIDELIJKE periode informatie (datum/tijd start en eind, of duur)

SPECIALE REGEL: Als de tekst het woord "WEGAFSLUITING" bevat in het onderwerp of de tekst, dan is dit ALTIJD relevant, ook als andere criteria minder duidelijk zijn.

Voorbeelden van RELEVANTE content:
- "Van maandag 15 januari tot vrijdag 19 januari wordt de Hoofdstraat volledig afgesloten voor asfalteringswerkzaamheden"
- "Wegafsluiting Dorpsweg van 08:00 tot 16:00 uur wegens rioolwerkzaamheden"
- "Volledige afsluiting A12 van km 25 tot km 30 gedurende het weekend voor onderhoud"
- "Eénrichtingsverkeer op de Kerkstraat van 1 februari tot 15 februari door opbrekingen"
- "WEGAFSLUITING: De Kwakel 2 te Kortenhoef - weg in beide richtingen afgesloten op zaterdag 30 augustus"
- "De weg is afgesloten tussen 09:00 en 16:00 uur wegens boomwerkzaamheden"
- "Geen doorgang mogelijk i.v.m. de veiligheid tijdens werkzaamheden"
- "Onderwerp: WEGAFSLUITING: M479439: De Kwakel 2 Kortenhoef Kappen / Snoeien - weg in beide richtingen afgesloten"
- "In verband met het kappen van een boom is de weg afgesloten tussen 09:00 en 16:00 uur"
- "Er is tijdens de werkzaamheden geen doorgang mogelijk i.v.m. de veiligheid"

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

      // Enhanced validation: Check for explicit road closure keywords
      const emailLower = emailText.toLowerCase();
      const hasExplicitClosure = emailLower.includes('wegafsluiting') || 
                                  emailLower.includes('afgesloten') ||
                                  emailLower.includes('afsluiting') ||
                                  emailLower.includes('geen doorgang') ||
                                  emailLower.includes('beide richtingen afgesloten') ||
                                  emailLower.includes('geen doorgang mogelijk');
      
      // Special case: If "WEGAFSLUITING" is in the subject, it's ALWAYS relevant
      const hasWegafsluitingInSubject = emailLower.includes('onderwerp:') && emailLower.includes('wegafsluiting');
      const hasDatumTijd = emailLower.includes('tussen') || emailLower.includes('van') || emailLower.includes('tot') || 
                           /\d{1,2}:\d{2}/.test(emailText) || /\d{1,2}\s+(januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december)/.test(emailLower);
      
      // Very lenient validation for explicit road closures
      const shouldProcess = hasWegafsluitingInSubject ||
                           (validation.isRoadWorkRelated &&
                           (validation.hasRoadClosure || hasExplicitClosure) &&
                           (validation.hasSpecificPeriod || hasDatumTijd) &&
                           validation.confidence >= 60) ||
                           (hasExplicitClosure && hasDatumTijd && validation.confidence >= 40);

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
      let prompt = `
Je bent een AI-assistent die helpt bij het verwerken van emails over wegwerkzaamheden die leiden tot wegafsluitingen.
Deze email is al gevalideerd als RELEVANT voor wegbeheer (bevat wegwerkzaamheden + wegafsluiting + specifieke periode).

Eerder gedetecteerde informatie:
- Wegafsluiting details: ${validation.closureDetails}
- Periode details: ${validation.periodDetails}`;

      // Add custom email prompt if configured
      if (aiSettings?.email) {
        prompt += `\n\nExtra instructies voor email verwerking:\n${aiSettings.email}`;
      }

      prompt += `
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
        console.log('Extracted text preview:', emailText.substring(0, 200) + (emailText.length > 200 ? '...' : ''));

        // Extract more meaningful information from the text
        const textLower = emailText.toLowerCase();
        let workType = 'overig';
        let location = 'Locatie onbekend';
        let dateInfo = '';

        // Enhanced keyword detection for work type
        const workTypePatterns = [
          { keywords: ['asfalter', 'asfalt', 'wegdek', 'bestrating'], type: 'asfaltering' },
          { keywords: ['riool', 'riolering', 'afvoer', 'drainage'], type: 'rioolwerkzaamheden' },
          { keywords: ['onderhoud', 'regulier onderhoud', 'periodiek'], type: 'onderhoud' },
          { keywords: ['reparatie', 'herstel', 'schade', 'defect'], type: 'reparatie' },
          { keywords: ['waterleiding', 'watervoorziening', 'waternet'], type: 'waterleiding' },
          { keywords: ['gasleiding', 'gasvoorziening', 'gasnet'], type: 'gasleiding' },
          { keywords: ['elektr', 'kabel', 'stroomvoorziening', 'nutsvoorziening'], type: 'elektriciteit' },
          { keywords: ['bouw', 'nieuwbouw', 'constructie'], type: 'renovatie' }
        ];

        for (const pattern of workTypePatterns) {
          if (pattern.keywords.some(keyword => textLower.includes(keyword))) {
            workType = pattern.type;
            break;
          }
        }

        // Enhanced location extraction with multiple patterns
        const locationPatterns = [
          // Dutch street types
          /([A-Za-z\s\-]+?)(?:straat|weg|laan|plein|park|brug|tunnel|rotonde|kade|gracht|boulevard)/gi,
          // Specific location indicators
          /(?:te|in|aan|op|bij)\s+([A-Z][a-zA-Z\s\-]+?)(?:\s|$|,|\.|;|\n)/g,
          // Address patterns
          /([A-Z][a-zA-Z\s\-]+?)\s+\d+[a-z]?(?:\s|$|,|\.|;)/g,
          // Highway patterns
          /(A\d+|N\d+|[A-Z]\d+)(?:\s+km\s+[\d\-]+)?/gi
        ];

        for (const pattern of locationPatterns) {
          const matches = emailText.match(pattern);
          if (matches && matches.length > 0) {
            for (const match of matches) {
              const cleaned = match.replace(/^(te|in|aan|op|bij)\s+/i, '').trim();
              if (cleaned.length > 2 && cleaned.length < 80 && /[a-zA-Z]/.test(cleaned)) {
                location = cleaned;
                break;
              }
            }
            if (location !== 'Locatie onbekend') break;
          }
        }

        // Try to extract date information
        const datePatterns = [
          /(\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4})/g,
          /(\d{1,2}\s+(januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december)\s+\d{4})/gi,
          /(maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)\s+\d{1,2}\s+(januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december)/gi
        ];

        for (const pattern of datePatterns) {
          const matches = emailText.match(pattern);
          if (matches && matches.length > 0) {
            dateInfo = matches[0];
            break;
          }
        }

        // Log detected information after processing
        console.log('Detected work type:', workType);
        console.log('Detected location:', location);
        console.log('Detected date info:', dateInfo || 'none');

        // Create a more meaningful title based on extracted information
        const today = new Date().toLocaleDateString('nl-NL');
        let title = '';

        if (dateInfo) {
          title = `Werkzaamheden ${dateInfo} - ${workType}`;
        } else {
          title = `Werkzaamheden ${today} - ${workType}`;
        }

        if (location !== 'Locatie onbekend') {
          title += ` - ${location}`;
        }

        // Create a basic notification without AI processing
        return {
          title: title.length > 100 ? `Werkzaamheden ${today} - ${workType}` : title,
          description: `Automatische AI verwerking niet beschikbaar (quota overschreden). Gedetecteerd werktype: ${workType}. Bestand inhoud: ${emailText.substring(0, 200)}${emailText.length > 200 ? '...' : ''}`,
          location: location === 'Locatie onbekend' ? "Handmatig invullen uit bestand" : location,
          startDate: new Date(),
          endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 1 week from now
          workType: workType,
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