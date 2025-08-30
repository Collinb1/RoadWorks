import type { Request } from "express";
import type { File } from "multer";

// Extend Express Request type to include multer file upload
export interface MulterRequest extends Request {
  file?: File;
}