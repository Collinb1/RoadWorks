import { InsertNdwImport } from '@shared/schema';

interface NDWMelvinResponse {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    id: string;
    geometry: {
      type: string;
      coordinates: number[] | number[][] | number[][][];
    };
    properties: {
      id: string;
      location?: string;
      description?: string;
      start_time?: string;
      end_time?: string;
      road_type?: string;
      work_type?: string;
      impact?: string;
      alternative_route?: string;
      emergency_access?: boolean;
    };
  }>;
}

class NDWService {
  private readonly apiUrl = 'https://api.ndw.nu/v1/melvin'; // NDW Melvin API endpoint
  private readonly apiKey = process.env.NDW_API_KEY || process.env.NDW_API_KEY_ENV_VAR || "default_key";

  async fetchLatestData(): Promise<NDWMelvinResponse> {
    try {
      const response = await fetch(`${this.apiUrl}/traffic-events`, {
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`NDW API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json() as NDWMelvinResponse;
      return data;
    } catch (error) {
      console.warn("NDW API unavailable, returning empty data:", error instanceof Error ? error.message : 'Unknown error');
      // Return empty collection if API fails
      return {
        type: "FeatureCollection",
        features: []
      };
    }
  }

  async processImportData(data: NDWMelvinResponse): Promise<InsertNdwImport[]> {
    const imports: InsertNdwImport[] = [];

    for (const feature of data.features) {
      try {
        // Extract coordinates for location mapping
        let coordinates: { lat?: number; lng?: number } = {};
        if (feature.geometry.coordinates) {
          if (feature.geometry.type === 'Point' && Array.isArray(feature.geometry.coordinates)) {
            const coords = feature.geometry.coordinates as number[];
            coordinates = {
              lng: coords[0],
              lat: coords[1],
            };
          }
        }

        // Create import record
        const importRecord: InsertNdwImport = {
          externalId: feature.properties.id,
          rawData: feature,
          status: 'pending', // All imports require manual review
        };

        imports.push(importRecord);
      } catch (error) {
        console.error(`Error processing NDW feature ${feature.id}:`, error);
        continue;
      }
    }

    return imports;
  }

  // Convert NDW data to our notification format for approval
  convertNDWToNotification(ndwData: any): Omit<any, 'id' | 'createdAt' | 'updatedAt' | 'createdById'> {
    const properties = ndwData.properties || {};
    const geometry = ndwData.geometry || {};
    
    // Extract coordinates
    let latitude: string | undefined;
    let longitude: string | undefined;
    
    if (geometry.type === 'Point' && Array.isArray(geometry.coordinates)) {
      const coords = geometry.coordinates as number[];
      longitude = coords[0]?.toString();
      latitude = coords[1]?.toString();
    }

    // Parse dates
    const startDate = properties.start_time ? new Date(properties.start_time) : new Date();
    const endDate = properties.end_time ? new Date(properties.end_time) : new Date(Date.now() + 24 * 60 * 60 * 1000);

    return {
      title: `NDW: ${properties.work_type || 'Wegwerkzaamheden'} - ${properties.location || 'Locatie onbekend'}`,
      description: properties.description || properties.impact || 'Geïmporteerd van NDW Melvin API',
      location: properties.location || 'Locatie niet opgegeven',
      startDate,
      endDate,
      workType: properties.work_type || properties.road_type || 'onderhoud',
      status: 'active',
      alternativeRoute: properties.alternative_route || '',
      specialNotes: `Geïmporteerd van NDW Melvin API. Externe ID: ${properties.id}`,
      emergencyServicesAccess: properties.emergency_access !== false, // default true
      latitude,
      longitude,
      source: 'ndw',
      isApproved: false, // NDW imports require manual approval
    };
  }

  // Get specific NDW data by external ID for detailed review
  async getDetailedData(externalId: string): Promise<any> {
    try {
      const response = await fetch(`${this.apiUrl}/traffic-events/${externalId}`, {
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`NDW API error: ${response.status} ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error(`Error fetching detailed NDW data for ${externalId}:`, error);
      return null;
    }
  }
}

export const ndwService = new NDWService();
