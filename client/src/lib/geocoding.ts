
interface GeocodingResult {
  lat: number;
  lng: number;
  display_name: string;
  address?: {
    house_number?: string;
    road?: string;
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    country?: string;
  };
}

class GeocodingService {
  private static readonly BASE_URL = 'https://nominatim.openstreetmap.org';
  
  /**
   * Geocode an address to coordinates
   * @param address Full address string (e.g., "Hoofdstraat 123, Amsterdam")
   * @param countryCode Optional country code (default: "NL" for Netherlands)
   */
  static async geocodeAddress(address: string, countryCode: string = 'NL'): Promise<GeocodingResult | null> {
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
        throw new Error(`Geocoding API error: ${response.status}`);
      }

      const results = await response.json();
      
      if (!results || results.length === 0) {
        return null;
      }

      const result = results[0];
      return {
        lat: parseFloat(result.lat),
        lng: parseFloat(result.lon),
        display_name: result.display_name,
        address: result.address
      };
    } catch (error) {
      console.error('Geocoding error:', error);
      return null;
    }
  }

  /**
   * Reverse geocode coordinates to address
   * @param lat Latitude
   * @param lng Longitude
   */
  static async reverseGeocode(lat: number, lng: number): Promise<GeocodingResult | null> {
    try {
      const params = new URLSearchParams({
        lat: lat.toString(),
        lon: lng.toString(),
        format: 'json',
        addressdetails: '1'
      });

      const response = await fetch(`${this.BASE_URL}/reverse?${params}`, {
        headers: {
          'User-Agent': 'Wegbeheer-App/1.0'
        }
      });

      if (!response.ok) {
        throw new Error(`Reverse geocoding API error: ${response.status}`);
      }

      const result = await response.json();
      
      if (!result) {
        return null;
      }

      return {
        lat: parseFloat(result.lat),
        lng: parseFloat(result.lon),
        display_name: result.display_name,
        address: result.address
      };
    } catch (error) {
      console.error('Reverse geocoding error:', error);
      return null;
    }
  }

  /**
   * Format an address from individual components
   * @param streetName Street name
   * @param houseNumber House number (optional)
   * @param city City name
   */
  static formatAddress(streetName: string, houseNumber?: string, city?: string): string {
    let address = streetName;
    if (houseNumber) {
      address += ` ${houseNumber}`;
    }
    if (city) {
      address += `, ${city}`;
    }
    return address;
  }

  /**
   * Extract address components from a formatted address string
   * @param address Full address string
   */
  static parseAddress(address: string): { street?: string; number?: string; city?: string } {
    // Simple regex to extract components from Dutch addresses
    const patterns = [
      // "Hoofdstraat 123, Amsterdam"
      /^(.+?)\s+(\d+[a-zA-Z]?)\s*,\s*(.+)$/,
      // "Hoofdstraat 123"
      /^(.+?)\s+(\d+[a-zA-Z]?)$/,
      // "Hoofdstraat, Amsterdam"
      /^(.+?)\s*,\s*(.+)$/
    ];

    for (const pattern of patterns) {
      const match = address.match(pattern);
      if (match) {
        if (match.length === 4) {
          // Street, number, city
          return {
            street: match[1].trim(),
            number: match[2].trim(),
            city: match[3].trim()
          };
        } else if (match.length === 3) {
          // Could be street + number or street + city
          if (/\d/.test(match[2])) {
            // Street + number
            return {
              street: match[1].trim(),
              number: match[2].trim()
            };
          } else {
            // Street + city
            return {
              street: match[1].trim(),
              city: match[2].trim()
            };
          }
        }
      }
    }

    // If no pattern matches, return the whole string as street
    return { street: address.trim() };
  }
}

export default GeocodingService;
export type { GeocodingResult };
