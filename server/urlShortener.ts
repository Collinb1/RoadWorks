
import { storage } from "./storage";
import { nanoid } from "nanoid";

export class UrlShortenerService {
  // Generate a short code for a document
  static async createShortUrl(documentId: string): Promise<string> {
    const shortCode = nanoid(6); // 6 character short code
    await storage.createShortUrl(shortCode, documentId);
    return shortCode;
  }

  // Get document ID from short code
  static async getDocumentIdFromShortCode(shortCode: string): Promise<string | null> {
    return await storage.getDocumentIdByShortCode(shortCode);
  }
}
