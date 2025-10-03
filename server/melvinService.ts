// Using native fetch (Node 18+)

interface MelvinAuthResponse {
  access_token: string;
  expires_in: number;
  refresh_expires_in: number;
  token_type: string;
}

interface MelvinArea {
  id: number;
  name: string;
  type: string;
}

interface MelvinExportParams {
  startPeriod?: string;
  endPeriod?: string;
  sources?: string[];
  ids?: number[];
  situationIds?: string[];
  situationRecordIds?: string[];
  activityTypes?: string[];
  areaIds?: number[];
  areaBuffer?: number;
  statuses?: string[];
  published?: boolean;
  rvmConflict?: boolean;
  restrictionTypes?: string[];
  includeDetours?: boolean;
}

interface MelvinFeature {
  type: string;
  properties: {
    workObject?: string;
    impact?: string;
    situationId?: string;
    source?: string;
    published?: boolean;
    type: string;
    impactDescription?: string;
    delay?: string;
    workType?: string;
    periods?: Array<{
      name: string;
      startDate: string;
      endDate: string;
      status: string;
      overrunning: boolean;
      order: number;
      id: number;
    }>;
    location?: {
      city?: string;
      road?: string;
      district?: string;
      comment?: string;
    };
    activityType?: string;
    roadAuthority?: {
      name: string;
      type: string;
      id: number;
    };
    situationRecordId?: string;
    addition?: string;
    status?: string;
    attachments?: Array<{
      name: string;
      url: string;
    }>;
  };
  geometry?: {
    type: string;
    coordinates: number[];
  };
  id: string;
}

interface MelvinGeoJSONResponse {
  type: string;
  features: MelvinFeature[];
}

class MelvinService {
  private static instance: MelvinService;
  private accessToken: string | null = null;
  private tokenExpiry: Date | null = null;
  
  private readonly AUTH_URL = 'https://iam.ndw.nu/auth/realms/ndw/protocol/openid-connect/token';
  private readonly AREAS_URL = 'https://melvin.ndw.nu/melvinservice/rest/area/all';
  private readonly EXPORT_URL = 'https://melvin.ndw.nu/melvinservice/rest/export';
  
  private constructor() {}

  static getInstance(): MelvinService {
    if (!MelvinService.instance) {
      MelvinService.instance = new MelvinService();
    }
    return MelvinService.instance;
  }

  async authenticate(username: string, password: string, clientId: string = 'ndw'): Promise<string> {
    try {
      const params = new URLSearchParams();
      params.append('client_id', clientId);
      params.append('username', username);
      params.append('password', password);
      params.append('grant_type', 'password');

      console.log(`Attempting Melvin authentication with client_id: ${clientId}, username: ${username}`);

      const response = await fetch(this.AUTH_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });

      if (!response.ok) {
        const errorText = await response.text();
        let errorJson;
        try {
          errorJson = JSON.parse(errorText);
        } catch {
          errorJson = { error: errorText };
        }
        
        console.error(`Melvin Auth Failed [${response.status}] with client_id "${clientId}":`, errorJson);
        
        // Only try alternatives on the first attempt (when recursion depth is 1)
        const isFirstAttempt = clientId === 'ndw' || (clientId !== 'melvin' && clientId !== 'ravgooi');
        
        if (isFirstAttempt && clientId === 'ndw') {
          console.log('→ Retrying with client_id: melvin');
          return this.authenticate(username, password, 'melvin');
        } else if (isFirstAttempt && clientId === 'melvin') {
          console.log('→ Retrying with client_id: ravgooi');
          return this.authenticate(username, password, 'ravgooi');
        }
        
        const errorMsg = errorJson.error_description || errorJson.error || errorText;
        throw new Error(`Melvin authenticatie mislukt: ${errorMsg}`);
      }

      const data = await response.json() as MelvinAuthResponse;
      this.accessToken = data.access_token;
      this.tokenExpiry = new Date(Date.now() + (data.expires_in * 1000));

      const expiresInMinutes = Math.floor(data.expires_in / 60);
      console.log(`✓ Melvin auth succesvol met client_id "${clientId}"`);
      console.log(`  Token geldig voor ${expiresInMinutes} minuten (tot ${this.tokenExpiry.toLocaleTimeString('nl-NL')})`);
      return this.accessToken;
    } catch (error) {
      console.error('Melvin authentication error:', error);
      throw error;
    }
  }

  private async ensureAuthenticated(username: string, password: string, clientId?: string): Promise<void> {
    // Add 5 minute safety buffer before expiry to avoid edge-case 401s
    const bufferMs = 5 * 60 * 1000; // 5 minutes
    const expiryWithBuffer = this.tokenExpiry ? new Date(this.tokenExpiry.getTime() - bufferMs) : null;
    
    if (!this.accessToken || !expiryWithBuffer || expiryWithBuffer < new Date()) {
      console.log('Melvin token expired or missing, re-authenticating...');
      await this.authenticate(username, password, clientId);
    }
  }

  async getAreas(username: string, password: string, clientId?: string): Promise<MelvinArea[]> {
    await this.ensureAuthenticated(username, password, clientId);

    const response = await fetch(this.AREAS_URL, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${this.accessToken}`,
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch areas: ${response.status}`);
    }

    return await response.json() as MelvinArea[];
  }

  async exportData(
    params: MelvinExportParams,
    username: string,
    password: string,
    clientId?: string
  ): Promise<MelvinGeoJSONResponse> {
    await this.ensureAuthenticated(username, password, clientId);

    const response = await fetch(this.EXPORT_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(params),
    });

    if (!response.ok) {
      const errorText = await response.text();
      let errorJson;
      try {
        errorJson = JSON.parse(errorText);
      } catch {
        errorJson = { error: errorText };
      }
      
      console.error(`Melvin Export Failed [${response.status}]:`, errorJson);
      const errorMsg = errorJson.error_description || errorJson.message || errorText;
      throw new Error(`Melvin export mislukt: ${errorMsg}`);
    }

    return await response.json() as MelvinGeoJSONResponse;
  }

  // Check if a Melvin feature meets criteria for pending review
  shouldRequireApproval(feature: MelvinFeature): boolean {
    const props = feature.properties;
    const location = props.location || {};
    
    // Check 1: Regio Gooi en Vechtstreek
    const gooiVechtstreekRegions = [
      'gooi',
      'vechtstreek',
      'huizen',
      'blaricum',
      'laren',
      'hilversum',
      'wijdemeren',
      'weesp',
      'bussum',
      'naarden',
      'muiden',
      'loosdrecht',
      'nederhorst den berg',
      'kortenhoef',
      'ankeveen'
    ];
    
    const city = (location.city || '').toLowerCase();
    const district = (location.district || '').toLowerCase();
    const road = (location.road || '').toLowerCase();
    
    const isGooiVechtstreekRegion = gooiVechtstreekRegions.some(region => 
      city.includes(region) || district.includes(region) || road.includes(region)
    );
    
    if (!isGooiVechtstreekRegion) {
      return false; // Not in Gooi en Vechtstreek, skip
    }
    
    // Check 2: Hulpdiensten hebben GEEN toegang
    const impactDesc = (props.impactDescription || '').toLowerCase();
    const addition = (props.addition || '').toLowerCase();
    const comment = (location.comment || '').toLowerCase();
    
    const combinedText = `${impactDesc} ${addition} ${comment}`;
    
    // Zoek naar indicaties dat hulpdiensten geen toegang hebben
    const noEmergencyAccessIndicators = [
      'hulpdiensten geen',
      'geen doorgang hulpdiensten',
      'geen toegang hulpdiensten',
      'volledige afsluiting',
      'volledig afgesloten',
      'volledig gesloten',
      'totale afsluiting'
    ];
    
    const hasNoEmergencyAccess = noEmergencyAccessIndicators.some(indicator => 
      combinedText.includes(indicator)
    );
    
    return hasNoEmergencyAccess;
  }

  mapMelvinToNotification(feature: MelvinFeature) {
    if (feature.properties.type !== 'SITUATION') {
      return null; // Skip non-situation features (detours, restrictions, etc.)
    }

    const props = feature.properties;
    const location = props.location || {};
    const period = props.periods && props.periods.length > 0 ? props.periods[0] : null;

    // Skip if no valid period dates
    if (!period || !period.startDate || !period.endDate) {
      console.warn(`Skipping Melvin feature ${feature.id}: missing period dates`);
      return null;
    }

    // Build location string
    let locationStr = '';
    if (location.road) locationStr += location.road;
    if (location.city) locationStr += (locationStr ? ', ' : '') + location.city;
    if (location.district) locationStr += (locationStr ? ', ' : '') + location.district;
    if (!locationStr) locationStr = 'Onbekende locatie';

    // Build description
    let description = props.addition || '';
    if (location.comment) {
      description += (description ? '\n\n' : '') + location.comment;
    }
    if (props.impactDescription) {
      description += (description ? '\n' : '') + `Impact: ${props.impactDescription}`;
    }
    
    // Add emergency services access note if feature requires approval
    const requiresApproval = this.shouldRequireApproval(feature);
    let emergencyAccess = '';
    if (requiresApproval) {
      const impactDesc = (props.impactDescription || '').toLowerCase();
      emergencyAccess = impactDesc.includes('hulpdiensten') && 
                        impactDesc.includes('geen') ? 
                        'Hulpdiensten hebben GEEN doorgang' : 
                        'Volledige afsluiting - hulpdiensten hebben GEEN doorgang';
      description += (description ? '\n\n' : '') + `⚠️ ${emergencyAccess}`;
    }

    // Map work type
    const workTypeMap: { [key: string]: string } = {
      'MAINTENANCE': 'onderhoud',
      'CONSTRUCTION': 'aanleg',
      'EVENT': 'evenement',
      'WORK': 'werkzaamheden'
    };
    const workType = workTypeMap[props.workType || 'WORK'] || 'werkzaamheden';

    // Map status
    const statusMap: { [key: string]: string } = {
      'INITIAL': 'concept',
      'CONCEPT': 'concept',
      'FINAL': 'actief',
      'START': 'actief',
      'DELETED': 'geannuleerd'
    };
    const status = statusMap[props.status || 'INITIAL'] || 'actief';

    // Get coordinates
    let latitude: number | null = null;
    let longitude: number | null = null;
    if (feature.geometry && feature.geometry.type === 'Point' && feature.geometry.coordinates.length >= 2) {
      longitude = feature.geometry.coordinates[0];
      latitude = feature.geometry.coordinates[1];
    }

    return {
      title: props.addition || `${workType} ${locationStr}`,
      description,
      location: locationStr,
      startDate: period?.startDate ? new Date(period.startDate) : new Date(),
      endDate: period?.endDate ? new Date(period.endDate) : new Date(),
      workType,
      status,
      source: 'melvin',
      specialNotes: props.roadAuthority ? `Wegbeheerder: ${props.roadAuthority.name}` : '',
      emergencyServicesAccess: emergencyAccess,
      latitude: latitude?.toString(),
      longitude: longitude?.toString(),
      externalId: props.situationId || feature.id,
      attachments: props.attachments || []
    };
  }
}

export default MelvinService.getInstance();
