import type { Request } from "express";

// Extend Express Request type to include multer file upload
export interface MulterRequest extends Request {
  file?: {
    path: string;
    originalname: string;
    mimetype: string;
    size: number;
  };
}