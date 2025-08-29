
import { useState, useRef, useCallback } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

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
  const [uploadStatus, setUploadStatus] = useState<string>("");

  const resetInput = useCallback(() => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const handleFileSelect = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) {
      setUploadStatus("");
      return;
    }

    setIsUploading(true);
    setUploadStatus("Uploading...");
    
    try {
      const filesToUpload = Array.from(files).slice(0, maxNumberOfFiles);
      const successful: Array<{ uploadURL: string; fileName: string; fileSize: number }> = [];
      const failed: Array<{ fileName: string; error: string }> = [];

      for (const file of filesToUpload) {
        try {
          // Validate file size
          if (file.size > maxFileSize) {
            failed.push({
              fileName: file.name,
              error: `Bestand te groot (max ${Math.round(maxFileSize / 1024 / 1024)}MB)`
            });
            continue;
          }

          // Get upload URL
          const { url } = await onGetUploadParameters();
          
          // Upload file
          const response = await fetch(url, {
            method: 'PUT',
            body: file,
            headers: {
              'Content-Type': file.type || 'application/octet-stream',
            },
          });

          if (response.ok) {
            successful.push({ 
              uploadURL: url.split('?')[0],
              fileName: file.name,
              fileSize: file.size
            });
          } else {
            const errorText = await response.text().catch(() => 'Unknown error');
            failed.push({
              fileName: file.name,
              error: `Upload failed: ${response.status} ${response.statusText} - ${errorText}`
            });
          }
        } catch (fileError) {
          console.error(`Upload error for ${file.name}:`, fileError);
          failed.push({
            fileName: file.name,
            error: fileError instanceof Error ? fileError.message : 'Unknown upload error'
          });
        }
      }

      // Report results
      if (successful.length > 0) {
        onComplete?.({ successful });
        setUploadStatus(`${successful.length} bestand(en) succesvol geüpload`);
      }

      if (failed.length > 0) {
        console.warn('Upload failures:', failed);
        const errorMessage = `${failed.length} bestand(en) niet geüpload: ${failed.map(f => f.error).join(', ')}`;
        setUploadStatus(errorMessage);
        
        // Show alert for failed uploads
        setTimeout(() => {
          alert(`Sommige bestanden konden niet worden geüpload:\n${failed.map(f => `${f.fileName}: ${f.error}`).join('\n')}`);
        }, 100);
      }

      if (successful.length === 0 && failed.length === 0) {
        setUploadStatus("Geen bestanden geselecteerd");
      }

    } catch (error) {
      console.error('Upload process error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Onbekende fout bij uploaden';
      setUploadStatus(`Upload mislukt: ${errorMessage}`);
      alert(`Upload mislukt: ${errorMessage}`);
    } finally {
      setIsUploading(false);
      resetInput();
      
      // Clear status after 5 seconds
      setTimeout(() => {
        setUploadStatus("");
      }, 5000);
    }
  }, [maxNumberOfFiles, maxFileSize, onGetUploadParameters, onComplete, resetInput]);

  const handleButtonClick = useCallback(() => {
    if (!isUploading && fileInputRef.current) {
      fileInputRef.current.click();
    }
  }, [isUploading]);

  return (
    <div className="space-y-2">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileSelect}
        style={{ display: 'none' }}
        accept="*/*"
        multiple={maxNumberOfFiles > 1}
      />
      
      <Button 
        onClick={handleButtonClick}
        className={buttonClassName}
        disabled={isUploading}
        data-testid="button-upload"
      >
        {isUploading ? (
          <div className="flex items-center">
            <i className="fas fa-spinner fa-spin mr-2"></i>
            Uploading...
          </div>
        ) : (
          <>{children}</>
        )}
      </Button>
      
      {uploadStatus && (
        <div className={`text-sm ${uploadStatus.includes('succesvol') ? 'text-green-600' : 'text-red-600'}`}>
          <i className={`fas ${uploadStatus.includes('succesvol') ? 'fa-check-circle' : 'fa-exclamation-circle'} mr-1`}></i>
          {uploadStatus}
        </div>
      )}
    </div>
  );
}
