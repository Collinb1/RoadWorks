import { useState, useRef } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Upload } from "lucide-react";

interface ObjectUploaderProps {
  maxNumberOfFiles?: number;
  maxFileSize?: number;
  onGetUploadParameters: () => Promise<{
    method: "PUT";
    url: string;
  }>;
  onComplete?: (result: { successful: Array<{ uploadURL: string; fileName: string; fileSize: number }> }) => void;
  buttonClassName?: string;
  children: ReactNode;
}

/**
 * A file upload component that renders as a button and provides a modal interface for
 * file management.
 * 
 * Features:
 * - Renders as a customizable button that opens a file upload modal
 * - Provides a modal interface for:
 *   - File selection
 *   - File preview
 *   - Upload progress tracking
 *   - Upload status display
 * 
 * The component uses Uppy under the hood to handle all file upload functionality.
 * All file management features are automatically handled by the Uppy dashboard modal.
 * 
 * @param props - Component props
 * @param props.maxNumberOfFiles - Maximum number of files allowed to be uploaded
 *   (default: 1)
 * @param props.maxFileSize - Maximum file size in bytes (default: 10MB)
 * @param props.onGetUploadParameters - Function to get upload parameters (method and URL).
 *   Typically used to fetch a presigned URL from the backend server for direct-to-S3
 *   uploads.
 * @param props.onComplete - Callback function called when upload is complete. Typically
 *   used to make post-upload API calls to update server state and set object ACL
 *   policies.
 * @param props.buttonClassName - Optional CSS class name for the button
 * @param props.children - Content to be rendered inside the button
 */
export function ObjectUploader({
  maxNumberOfFiles = 1,
  maxFileSize = 10485760, // 10MB default
  onGetUploadParameters,
  onComplete,
  buttonClassName,
  children,
}: ObjectUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<FileList | null>(null);

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) {
      setSelectedFiles(null);
      return;
    }

    setSelectedFiles(files);
    setIsUploading(true);
    
    try {
      const filesToUpload = Array.from(files).slice(0, maxNumberOfFiles);
      const successful = [];
      const failed = [];

      for (const file of filesToUpload) {
        try {
          if (file.size > maxFileSize) {
            failed.push({
              fileName: file.name,
              error: `Bestand te groot (max ${Math.round(maxFileSize / 1024 / 1024)}MB)`
            });
            continue;
          }

          const { url } = await onGetUploadParameters();
          
          const response = await fetch(url, {
            method: 'PUT',
            body: file,
            headers: {
              'Content-Type': file.type,
            },
          });

          if (response.ok) {
            successful.push({ 
              uploadURL: url.split('?')[0],
              fileName: file.name,
              fileSize: file.size
            });
          } else {
            failed.push({
              fileName: file.name,
              error: `Upload failed: ${response.status} ${response.statusText}`
            });
          }
        } catch (fileError) {
          console.error(`Upload error for ${file.name}:`, fileError);
          failed.push({
            fileName: file.name,
            error: fileError instanceof Error ? fileError.message : 'Unknown error'
          });
        }
      }

      if (successful.length > 0) {
        onComplete?.({ successful });
      }

      if (failed.length > 0) {
        console.warn('Some files failed to upload:', failed);
        alert(`${failed.length} bestand(en) konden niet worden geüpload. Controleer de console voor details.`);
      }

    } catch (error) {
      console.error('Upload error:', error);
      alert('Upload mislukt: ' + (error instanceof Error ? error.message : 'Onbekende fout'));
    } finally {
      setIsUploading(false);
      setSelectedFiles(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div>
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileSelect}
        style={{ display: 'none' }}
        accept="*/*"
        multiple={maxNumberOfFiles > 1}
      />
      <Button 
        onClick={() => fileInputRef.current?.click()} 
        className={buttonClassName}
        disabled={isUploading}
        data-testid="button-upload"
      >
        {isUploading ? (
          <>Uploading...</>
        ) : (
          <>{children}</>
        )}
      </Button>
      
      {selectedFiles && selectedFiles.length > 0 && (
        <div className="mt-2 text-sm text-muted-foreground">
          <i className="fas fa-file mr-1"></i>
          Geselecteerd: {Array.from(selectedFiles).map(file => file.name).join(', ')}
        </div>
      )}
    </div>
  );
}
