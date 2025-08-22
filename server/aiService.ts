import OpenAI from "openai";
import { InsertNotification } from "@shared/schema";
import { spawn } from "child_process";
import fs from "fs/promises";

// the newest OpenAI model is "gpt-4o" which was released May 13, 2024. do not change this unless explicitly requested by the user
const openai = new OpenAI({ 
  apiKey: process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY_ENV_VAR || "default_key"
});

class AIService {
  async extractTextFromFile(filePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
      // Use python with markitdown to extract text
      const python = spawn('python3', ['-c', `
import sys
try:
    from markitdown import MarkItDown
    md = MarkItDown()
    result = md.convert("${filePath}")
    print(result.text_content)
except ImportError:
    # Fallback for basic text extraction
    import os
    ext = os.path.splitext("${filePath}")[1].lower()
    if ext == '.txt':
        with open("${filePath}", 'r', encoding='utf-8') as f:
            print(f.read())
    else:
        print("Bestandstype niet ondersteund zonder MarkItDown")
except Exception as e:
    print(f"Fout bij het verwerken: {e}")
    sys.exit(1)
`]);

      let output = '';
      let error = '';

      python.stdout.on('data', (data) => {
        output += data.toString();
      });

      python.stderr.on('data', (data) => {
        error += data.toString();
      });

      python.on('close', (code) => {
        if (code === 0) {
          resolve(output.trim());
        } else {
          reject(new Error(`Failed to extract text: ${error}`));
        }
      });
    });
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
- emergencyServicesAccess: boolean - kunnen hulpdiensten er nog langs (true/false)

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
        emergencyServicesAccess: result.emergencyServicesAccess !== false, // default true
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
