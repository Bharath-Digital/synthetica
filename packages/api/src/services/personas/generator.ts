import type {
  PersonaConfig,
  PersonaDefinition,
  CISEPackData,
  AccuracyTier,
} from '@synthetica/shared';
import { NCCS_CLASSES, NCCS_DESCRIPTIONS, type NCCSClass } from '@synthetica/shared';
import type { WeightMatrix, WeightEntry } from './weighting.js';

/**
 * Extended persona definition with voice prompts and CISE integration
 */
export interface GeneratedPersona extends PersonaDefinition {
  /** How this persona talks about products and services */
  voicePrompt: string;
  /** Language preference (en, hi, hinglish, regional) */
  languagePreference: string;
  /** Digital behavior profile */
  digitalBehavior: DigitalBehavior;
  /** Purchase channel preferences */
  purchaseChannels: string[];
  /** Price sensitivity (0-1, higher = more sensitive) */
  priceSensitivity: number;
  /** City tier (metro, tier2, tier3, rural) */
  cityTier: 'metro' | 'tier2' | 'tier3' | 'rural';
}

/**
 * Digital behavior profile for a persona
 */
export interface DigitalBehavior {
  /** Primary social platforms */
  socialPlatforms: string[];
  /** Content consumption habits */
  contentTypes: string[];
  /** Average daily screen time category */
  screenTime: 'low' | 'medium' | 'high';
  /** E-commerce comfort level */
  ecommerceComfort: 'beginner' | 'comfortable' | 'native';
  /** Preferred research sources */
  researchSources: string[];
}

/**
 * Options for persona generation
 */
export interface GeneratorOptions {
  /** Minimum number of personas to generate */
  minPersonas?: number;
  /** Maximum number of personas to generate */
  maxPersonas?: number;
  /** Include voice prompts for each persona */
  includeVoicePrompts?: boolean;
}

/**
 * Indian name pools for realistic persona generation
 */
const NAME_POOLS = {
  male: {
    north: ['Rahul', 'Amit', 'Vikram', 'Suresh', 'Rajesh', 'Arun', 'Deepak', 'Sanjay', 'Pradeep', 'Manoj'],
    south: ['Karthik', 'Aravind', 'Venkat', 'Surya', 'Prasad', 'Ramesh', 'Ganesh', 'Ravi', 'Srinivas', 'Harish'],
    east: ['Sourav', 'Debashis', 'Anirban', 'Subhash', 'Dipak', 'Pranab', 'Sujit', 'Kaushik', 'Partha', 'Bhaskar'],
    west: ['Nikhil', 'Mehul', 'Jayesh', 'Hitesh', 'Paresh', 'Ketan', 'Viral', 'Chirag', 'Jignesh', 'Hardik'],
  },
  female: {
    north: ['Priya', 'Neha', 'Anjali', 'Pooja', 'Sunita', 'Kavita', 'Rekha', 'Meena', 'Seema', 'Geeta'],
    south: ['Lakshmi', 'Deepa', 'Divya', 'Swathi', 'Padma', 'Saranya', 'Kavitha', 'Radha', 'Uma', 'Vidya'],
    east: ['Moumita', 'Sayantika', 'Shreya', 'Rituparna', 'Tanushree', 'Paromita', 'Debjani', 'Suchitra', 'Madhabi', 'Barnali'],
    west: ['Ruchi', 'Nisha', 'Kruti', 'Hetal', 'Komal', 'Darshana', 'Ami', 'Tejal', 'Falguni', 'Vaishali'],
  },
};

/**
 * Location pools by tier
 */
const LOCATION_POOLS = {
  metro: ['Mumbai', 'Delhi', 'Bangalore', 'Hyderabad', 'Chennai', 'Kolkata', 'Pune', 'Ahmedabad'],
  tier2: ['Jaipur', 'Lucknow', 'Kanpur', 'Nagpur', 'Indore', 'Bhopal', 'Patna', 'Vadodara', 'Coimbatore', 'Kochi', 'Visakhapatnam', 'Chandigarh'],
  tier3: ['Udaipur', 'Jodhpur', 'Dehradun', 'Mysore', 'Mangalore', 'Trichy', 'Madurai', 'Jalandhar', 'Amritsar', 'Agra', 'Varanasi', 'Allahabad'],
  rural: ['Barabanki, UP', 'Satara, MH', 'Raichur, KA', 'Nanded, MH', 'Karimnagar, TS', 'Tirunelveli, TN', 'Malda, WB', 'Darbhanga, BR'],
};

/**
 * Occupation pools by NCCS class
 */
const OCCUPATION_POOLS: Record<string, string[]> = {
  A1: ['CEO', 'Business Owner', 'Senior Doctor', 'Corporate Lawyer', 'Investment Banker', 'Tech Entrepreneur'],
  A2: ['Senior Manager', 'Doctor', 'Architect', 'CA', 'IT Director', 'Factory Owner'],
  A3: ['Manager', 'Engineer', 'Government Officer (Class A)', 'University Professor', 'Media Professional'],
  B1: ['Junior Manager', 'School Teacher', 'Bank Officer', 'Software Developer', 'Sales Executive'],
  B2: ['Shop Owner', 'Accountant', 'Nurse', 'Technician', 'Government Clerk'],
  C1: ['Small Business Owner', 'Skilled Worker', 'Driver (Own Vehicle)', 'Office Assistant'],
  C2: ['Factory Worker', 'Auto Driver', 'Tailor', 'Electrician', 'Carpenter'],
  D: ['Daily Wage Worker', 'House Helper', 'Security Guard', 'Peon', 'Street Vendor'],
  E1: ['Large Farmer', 'Village Trader', 'Milk Producer', 'Rural Contractor'],
  E2: ['Small Farmer', 'Agricultural Laborer', 'MGNREGA Worker', 'Rural Daily Wager'],
};

/**
 * Social platform usage by digital access level
 */
const PLATFORM_POOLS = {
  high: ['Instagram', 'YouTube', 'LinkedIn', 'Twitter/X', 'WhatsApp', 'Snapchat'],
  medium: ['YouTube', 'WhatsApp', 'Facebook', 'Instagram', 'ShareChat'],
  low: ['WhatsApp', 'YouTube', 'Facebook', 'ShareChat', 'Josh'],
};

/**
 * PersonaGenerator creates synthetic consumer personas distributed according to weight matrix.
 * Integrates CISE insights to make personas aware of real consumer sentiment.
 */
export class PersonaGenerator {
  private readonly minPersonas: number;
  private readonly maxPersonas: number;
  private readonly includeVoicePrompts: boolean;

  /**
   * Create a new PersonaGenerator
   * @param options - Generator configuration options
   */
  constructor(options: GeneratorOptions = {}) {
    this.minPersonas = options.minPersonas ?? 15;
    this.maxPersonas = options.maxPersonas ?? 25;
    this.includeVoicePrompts = options.includeVoicePrompts ?? true;
  }

  /**
   * Generate a jury of personas for a category+geo combination
   * @param category - Product category
   * @param geo - Geographic region
   * @param cisePackData - CISE intelligence pack data
   * @param weightMatrix - Population weight matrix
   * @returns Array of PersonaConfig objects ready for database storage
   */
  generateJury(
    category: string,
    geo: string,
    cisePackData: CISEPackData,
    weightMatrix: WeightMatrix
  ): PersonaConfig[] {
    const totalPersonas = this.calculatePersonaCount(weightMatrix);
    const distribution = this.calculateDistribution(weightMatrix, totalPersonas);

    const personas: PersonaConfig[] = [];
    let personaIndex = 0;

    for (const [nccs, count] of distribution) {
      const weightEntry = weightMatrix.entries.find((e) => e.nccs === nccs);
      if (!weightEntry) continue;

      for (let i = 0; i < count; i++) {
        const persona = this.generateSinglePersona(
          category,
          geo,
          nccs,
          weightEntry,
          cisePackData,
          personaIndex++
        );
        personas.push(persona);
      }
    }

    return personas;
  }

  /**
   * Calculate how many personas to generate based on weight matrix complexity
   */
  private calculatePersonaCount(weightMatrix: WeightMatrix): number {
    const significantSegments = weightMatrix.entries.filter((e) => e.weight > 0.05).length;
    const baseCount = Math.max(this.minPersonas, significantSegments * 2);
    return Math.min(baseCount, this.maxPersonas);
  }

  /**
   * Calculate distribution of personas across NCCS classes
   */
  private calculateDistribution(
    weightMatrix: WeightMatrix,
    totalCount: number
  ): Map<NCCSClass, number> {
    const distribution = new Map<NCCSClass, number>();
    let allocated = 0;

    // First pass: allocate based on weights
    for (const entry of weightMatrix.entries) {
      const count = Math.floor(entry.weight * totalCount);
      if (count > 0) {
        distribution.set(entry.nccs, count);
        allocated += count;
      }
    }

    // Ensure at least one persona for significant segments
    for (const entry of weightMatrix.entries) {
      if (entry.weight > 0.03 && !distribution.has(entry.nccs) && allocated < totalCount) {
        distribution.set(entry.nccs, 1);
        allocated++;
      }
    }

    // Distribute remaining personas to highest-weight segments
    const sortedEntries = [...weightMatrix.entries].sort((a, b) => b.weight - a.weight);
    let entryIndex = 0;
    while (allocated < totalCount && sortedEntries.length > 0) {
      const entry = sortedEntries[entryIndex % sortedEntries.length]!;
      const current = distribution.get(entry.nccs) ?? 0;
      distribution.set(entry.nccs, current + 1);
      allocated++;
      entryIndex++;
    }

    return distribution;
  }

  /**
   * Generate a single persona with all attributes
   */
  private generateSinglePersona(
    category: string,
    geo: string,
    nccs: NCCSClass,
    weightEntry: WeightEntry,
    cisePackData: CISEPackData,
    index: number
  ): PersonaConfig {
    const cityTier = this.determineCityTier(weightEntry.urbanRuralRatio, nccs);
    const region = this.determineRegion(geo);
    const gender = this.selectGender(index);
    const age = this.generateAge(nccs, weightEntry);
    const name = this.generateName(gender, region);
    const location = this.selectLocation(cityTier, geo);
    const occupation = this.selectOccupation(nccs);
    const languagePreference = this.determineLanguage(region, nccs, cityTier);
    const digitalBehavior = this.generateDigitalBehavior(weightEntry.digitalAccess, nccs);
    const purchaseChannels = this.determinePurchaseChannels(cityTier, weightEntry.digitalAccess);
    const priceSensitivity = this.calculatePriceSensitivity(nccs, weightEntry.spendingPower);

    // Build psychographics from CISE data
    const psychographics = this.buildPsychographics(cisePackData, nccs, categoryContext(category));

    // Build buying behavior from CISE data
    const buyingBehavior = this.buildBuyingBehavior(cisePackData, nccs, purchaseChannels);

    const personaDefinition: GeneratedPersona = {
      name,
      age,
      gender,
      location,
      occupation,
      income: this.getIncomeRange(nccs),
      nccs,
      psychographics,
      buyingBehavior,
      voicePrompt: this.includeVoicePrompts
        ? this.generateVoicePrompt(name, age, nccs, languagePreference, cisePackData, category)
        : '',
      languagePreference,
      digitalBehavior,
      purchaseChannels,
      priceSensitivity,
      cityTier,
    };

    // Determine accuracy tier based on data availability
    const hasRichDemographics = weightEntry.weight > 0.05;
    const hasCiseData = cisePackData.painPoints.length > 0 || cisePackData.desires.length > 0;
    const accuracyTier: AccuracyTier = hasRichDemographics && hasCiseData ? 'validated' : 'experimental';

    return {
      id: this.generatePersonaId(category, geo, index),
      category,
      geo,
      personaJson: personaDefinition,
      demographicSource: hasRichDemographics ? 'hces' : 'cise_derived',
      accuracyTier,
      calibrationScore: undefined,
    };
  }

  /**
   * Determine city tier based on urban/rural ratio and NCCS
   */
  private determineCityTier(urbanRuralRatio: number, nccs: NCCSClass): 'metro' | 'tier2' | 'tier3' | 'rural' {
    // Rural classes are primarily rural
    if (nccs === 'E1' || nccs === 'E2') {
      return urbanRuralRatio > 0.3 ? 'tier3' : 'rural';
    }

    // Urban elite primarily in metros
    if (nccs === 'A1' || nccs === 'A2') {
      return urbanRuralRatio > 0.8 ? 'metro' : 'tier2';
    }

    // Other classes distributed
    if (urbanRuralRatio > 0.7) return 'metro';
    if (urbanRuralRatio > 0.5) return 'tier2';
    if (urbanRuralRatio > 0.25) return 'tier3';
    return 'rural';
  }

  /**
   * Determine region based on geo
   */
  private determineRegion(geo: string): 'north' | 'south' | 'east' | 'west' {
    const normalizedGeo = geo.toLowerCase();

    const northStates = ['delhi', 'uttar_pradesh', 'haryana', 'punjab', 'rajasthan', 'madhya_pradesh', 'himachal_pradesh', 'uttarakhand', 'jammu', 'kashmir'];
    const southStates = ['karnataka', 'kerala', 'tamil_nadu', 'telangana', 'andhra_pradesh', 'bangalore', 'chennai', 'hyderabad'];
    const eastStates = ['west_bengal', 'bihar', 'jharkhand', 'odisha', 'assam', 'kolkata'];
    const westStates = ['maharashtra', 'gujarat', 'goa', 'mumbai', 'pune', 'ahmedabad'];

    if (northStates.some((s) => normalizedGeo.includes(s))) return 'north';
    if (southStates.some((s) => normalizedGeo.includes(s))) return 'south';
    if (eastStates.some((s) => normalizedGeo.includes(s))) return 'east';
    if (westStates.some((s) => normalizedGeo.includes(s))) return 'west';

    // Default to north for unknown
    return 'north';
  }

  /**
   * Select gender with slight variation
   */
  private selectGender(index: number): string {
    // Roughly 50-50 with slight randomization
    return index % 2 === 0 ? 'Male' : 'Female';
  }

  /**
   * Generate age based on NCCS and weight entry
   */
  private generateAge(nccs: NCCSClass, weightEntry: WeightEntry): number {
    // Higher NCCS tends to skew slightly older (established careers)
    const baseAge = nccs.startsWith('A') ? 35 : nccs.startsWith('B') ? 32 : nccs.startsWith('C') ? 30 : 28;

    // Add variation based on digital access (lower access = potentially older)
    const ageModifier = (1 - weightEntry.digitalAccess) * 15;

    // Add randomness within ±10 years of computed age
    const AGE_RANDOM_OFFSET_RANGE = 20; // -10 to +10
    const randomOffset = Math.floor(Math.random() * AGE_RANDOM_OFFSET_RANGE) - (AGE_RANDOM_OFFSET_RANGE / 2);

    return Math.max(18, Math.min(65, baseAge + ageModifier + randomOffset));
  }

  /**
   * Generate culturally appropriate name
   */
  private generateName(gender: string, region: 'north' | 'south' | 'east' | 'west'): string {
    const genderKey = gender.toLowerCase() === 'female' ? 'female' : 'male';
    const pool = NAME_POOLS[genderKey][region];
    const index = Math.floor(Math.random() * pool.length);
    return pool[index]!;
  }

  /**
   * Select location based on city tier and geo
   */
  private selectLocation(cityTier: 'metro' | 'tier2' | 'tier3' | 'rural', geo: string): string {
    const pool = LOCATION_POOLS[cityTier];

    // Try to match with geo first
    const geoMatch = pool.find((loc) => loc.toLowerCase().includes(geo.toLowerCase().replace(/_/g, ' ')));
    if (geoMatch) return geoMatch;

    // Otherwise random from pool
    const index = Math.floor(Math.random() * pool.length);
    return pool[index]!;
  }

  /**
   * Select occupation based on NCCS class
   */
  private selectOccupation(nccs: NCCSClass): string {
    const pool = OCCUPATION_POOLS[nccs] ?? OCCUPATION_POOLS['B2']!;
    const index = Math.floor(Math.random() * pool.length);
    return pool[index]!;
  }

  /**
   * Get income range label for NCCS class
   */
  private getIncomeRange(nccs: NCCSClass): string {
    const ranges: Record<NCCSClass, string> = {
      A1: '₹50L+ per annum',
      A2: '₹25-50L per annum',
      A3: '₹15-25L per annum',
      B1: '₹8-15L per annum',
      B2: '₹5-8L per annum',
      C1: '₹3-5L per annum',
      C2: '₹2-3L per annum',
      D: '₹1-2L per annum',
      E1: '₹80K-1.5L per annum',
      E2: 'Below ₹80K per annum',
    };
    return ranges[nccs];
  }

  /**
   * Determine language preference
   */
  private determineLanguage(
    region: 'north' | 'south' | 'east' | 'west',
    nccs: NCCSClass,
    cityTier: 'metro' | 'tier2' | 'tier3' | 'rural'
  ): string {
    // Urban elite tends to be English-comfortable
    if ((nccs === 'A1' || nccs === 'A2') && cityTier === 'metro') {
      return 'English';
    }

    // Metro middle class often Hinglish
    if (cityTier === 'metro' && (nccs.startsWith('A') || nccs.startsWith('B'))) {
      return region === 'north' ? 'Hinglish' : 'English';
    }

    // Regional preferences
    const regionalLanguages: Record<string, string> = {
      north: 'Hindi',
      south: 'Tamil/Telugu/Kannada',
      east: 'Bengali',
      west: 'Marathi/Gujarati',
    };

    return regionalLanguages[region] ?? 'Hindi';
  }

  /**
   * Generate digital behavior profile
   */
  private generateDigitalBehavior(digitalAccess: number, nccs: NCCSClass): DigitalBehavior {
    const accessLevel = digitalAccess > 0.7 ? 'high' : digitalAccess > 0.4 ? 'medium' : 'low';
    const platforms = PLATFORM_POOLS[accessLevel];

    // Select 2-4 platforms
    const selectedPlatforms = platforms.slice(0, Math.floor(Math.random() * 3) + 2);

    const contentTypes = this.getContentTypes(accessLevel, nccs);
    const researchSources = this.getResearchSources(accessLevel, nccs);

    return {
      socialPlatforms: selectedPlatforms,
      contentTypes,
      screenTime: accessLevel === 'high' ? 'high' : accessLevel === 'medium' ? 'medium' : 'low',
      ecommerceComfort: accessLevel === 'high' ? 'native' : accessLevel === 'medium' ? 'comfortable' : 'beginner',
      researchSources,
    };
  }

  /**
   * Get content types based on digital access
   */
  private getContentTypes(accessLevel: 'high' | 'medium' | 'low', nccs: NCCSClass): string[] {
    const baseTypes = {
      high: ['Video', 'Reels/Shorts', 'Articles', 'Podcasts', 'Newsletters'],
      medium: ['Video', 'Reels/Shorts', 'WhatsApp forwards', 'News'],
      low: ['Video', 'WhatsApp forwards', 'TV'],
    };

    return baseTypes[accessLevel].slice(0, 3 + Math.floor(Math.random() * 2));
  }

  /**
   * Get research sources based on digital access
   */
  private getResearchSources(accessLevel: 'high' | 'medium' | 'low', nccs: NCCSClass): string[] {
    const sources = {
      high: ['Google Search', 'YouTube Reviews', 'Expert Reviews', 'Reddit', 'Brand Websites'],
      medium: ['YouTube', 'Google', 'Family/Friends', 'Local Shops'],
      low: ['Family/Friends', 'Local Shops', 'TV Ads', 'Neighbors'],
    };

    return sources[accessLevel];
  }

  /**
   * Determine purchase channels based on tier and digital access
   */
  private determinePurchaseChannels(
    cityTier: 'metro' | 'tier2' | 'tier3' | 'rural',
    digitalAccess: number
  ): string[] {
    const channels: string[] = [];

    // E-commerce access
    if (digitalAccess > 0.6) {
      channels.push('Amazon', 'Flipkart');
      if (cityTier === 'metro') channels.push('Myntra', 'Nykaa');
    } else if (digitalAccess > 0.3) {
      channels.push('Flipkart');
    }

    // Physical retail
    if (cityTier === 'metro') {
      channels.push('Brand Stores', 'Malls');
    } else if (cityTier === 'tier2') {
      channels.push('Multi-brand Stores', 'Local Markets');
    } else {
      channels.push('Local Shops', 'Weekly Markets');
    }

    // Cash on delivery preference for lower digital access
    if (digitalAccess < 0.5) {
      channels.push('COD Only');
    }

    return channels;
  }

  /**
   * Calculate price sensitivity
   */
  private calculatePriceSensitivity(nccs: NCCSClass, spendingPower: number): number {
    // Base sensitivity inversely related to spending power
    const baseSensitivity = 1 - spendingPower;

    // Adjust by NCCS (lower classes more price-sensitive)
    const nccsMultiplier: Record<NCCSClass, number> = {
      A1: 0.3,
      A2: 0.4,
      A3: 0.5,
      B1: 0.6,
      B2: 0.7,
      C1: 0.8,
      C2: 0.85,
      D: 0.9,
      E1: 0.95,
      E2: 1.0,
    };

    return Math.min(baseSensitivity * 0.4 + nccsMultiplier[nccs] * 0.6, 1);
  }

  /**
   * Build psychographics from CISE data
   */
  private buildPsychographics(
    ciseData: CISEPackData,
    nccs: NCCSClass,
    categoryContext: string
  ): PersonaDefinition['psychographics'] {
    // Extract relevant pain points for this segment
    const painPoints = ciseData.painPoints
      .slice(0, 5)
      .map((p) => p.text)
      .filter((_, i) => i % 2 === (nccs.charCodeAt(0) % 2)); // Distribute across personas

    // Extract desires
    const desires = ciseData.desires.slice(0, 4).map((d) => d.text);

    // Generate values based on NCCS
    const values = this.generateValues(nccs);

    // Generate interests
    const interests = this.generateInterests(nccs, categoryContext);

    // Media consumption
    const mediaConsumption = this.generateMediaConsumption(nccs);

    return {
      values,
      interests,
      painPoints: painPoints.length > 0 ? painPoints : ['Value for money', 'Quality assurance'],
      mediaConsumption,
    };
  }

  /**
   * Generate values based on NCCS class
   */
  private generateValues(nccs: NCCSClass): string[] {
    const valuesByClass: Record<string, string[]> = {
      A: ['Quality', 'Exclusivity', 'Status', 'Convenience', 'Global Standards'],
      B: ['Reliability', 'Brand Trust', 'Family Welfare', 'Career Growth', 'Education'],
      C: ['Value for Money', 'Durability', 'Family Security', 'Social Mobility', 'Savings'],
      D: ['Affordability', 'Basic Needs', 'Employment', 'Community', 'Stability'],
      E: ['Family', 'Agriculture', 'Land', 'Community Standing', 'Children\'s Future'],
    };

    const classPrefix = nccs[0] as string;
    return valuesByClass[classPrefix] ?? valuesByClass['B']!;
  }

  /**
   * Generate interests based on NCCS and category
   */
  private generateInterests(nccs: NCCSClass, categoryContext: string): string[] {
    const commonInterests = [categoryContext];

    const interestsByClass: Record<string, string[]> = {
      A: ['Travel', 'Fine Dining', 'Golf', 'International News', 'Investments'],
      B: ['Cricket', 'Movies', 'Technology', 'Career Development', 'Family Activities'],
      C: ['Cricket', 'Local News', 'Savings Schemes', 'Kids Education', 'Religious Activities'],
      D: ['Cricket', 'Local Events', 'Daily Soaps', 'Community Gatherings'],
      E: ['Farming', 'Local Festivals', 'Village Events', 'Cricket', 'Weather'],
    };

    const classPrefix = nccs[0] as string;
    const classInterests = interestsByClass[classPrefix] ?? interestsByClass['B']!;

    return [...commonInterests, ...classInterests.slice(0, 3)];
  }

  /**
   * Generate media consumption patterns
   */
  private generateMediaConsumption(nccs: NCCSClass): string[] {
    const mediaByClass: Record<string, string[]> = {
      A: ['Netflix/Prime Video', 'Business News', 'LinkedIn', 'Podcasts', 'International Publications'],
      B: ['YouTube', 'Instagram', 'TV News', 'OTT Platforms', 'WhatsApp Groups'],
      C: ['YouTube', 'Facebook', 'TV Serials', 'Local Newspapers', 'WhatsApp'],
      D: ['Free TV', 'YouTube', 'WhatsApp', 'Local Radio'],
      E: ['Local TV', 'Radio', 'WhatsApp', 'Community Word of Mouth'],
    };

    const classPrefix = nccs[0] as string;
    return mediaByClass[classPrefix] ?? mediaByClass['B']!;
  }

  /**
   * Build buying behavior from CISE data
   */
  private buildBuyingBehavior(
    ciseData: CISEPackData,
    nccs: NCCSClass,
    channels: string[]
  ): PersonaDefinition['buyingBehavior'] {
    // Extract triggers from CISE
    const triggers = ciseData.triggers.slice(0, 3).map((t) => t.text);

    // Extract objections as barriers
    const barriers = ciseData.objections.slice(0, 3).map((o) => o.text);

    // Decision factors vary by NCCS
    const decisionFactors = this.generateDecisionFactors(nccs);

    return {
      triggers: triggers.length > 0 ? triggers : ['Good Deal', 'Recommendation', 'Need'],
      barriers: barriers.length > 0 ? barriers : ['Price Too High', 'Quality Concerns'],
      decisionFactors,
      preferredChannels: channels,
    };
  }

  /**
   * Generate decision factors based on NCCS
   */
  private generateDecisionFactors(nccs: NCCSClass): string[] {
    const factorsByClass: Record<string, string[]> = {
      A: ['Brand Reputation', 'Features', 'Exclusivity', 'Service Quality', 'Reviews'],
      B: ['Value for Money', 'Brand Trust', 'Features', 'Warranty', 'Reviews'],
      C: ['Price', 'Durability', 'Local Availability', 'Word of Mouth', 'EMI Options'],
      D: ['Lowest Price', 'Basic Functionality', 'Local Shop Trust', 'Payment Flexibility'],
      E: ['Price', 'Durability', 'Local Reputation', 'Family Recommendation'],
    };

    const classPrefix = nccs[0] as string;
    return factorsByClass[classPrefix] ?? factorsByClass['B']!;
  }

  /**
   * Generate voice prompt for persona
   */
  private generateVoicePrompt(
    name: string,
    age: number,
    nccs: NCCSClass,
    language: string,
    ciseData: CISEPackData,
    category: string
  ): string {
    const nccsDesc = NCCS_DESCRIPTIONS[nccs];

    // Get language patterns from CISE
    const patterns = ciseData.languagePatterns.slice(0, 2);
    const patternExamples = patterns.flatMap((p) => p.examples).slice(0, 2);

    // Get top pain point and desire
    const topPainPoint = ciseData.painPoints[0]?.text ?? 'value for money';
    const topDesire = ciseData.desires[0]?.text ?? 'quality products';

    const voicePrompt = `You are ${name}, a ${age}-year-old ${nccsDesc} consumer. ` +
      `You primarily communicate in ${language}. ` +
      `When evaluating ${category} products, you care most about "${topDesire}" but often worry about "${topPainPoint}". ` +
      (patternExamples.length > 0
        ? `You tend to express yourself like: "${patternExamples.join('", "')}". `
        : '') +
      `Your responses should reflect your socioeconomic background, digital comfort level, and regional sensibilities. ` +
      `Be authentic to your persona when evaluating ads and products.`;

    return voicePrompt;
  }

  /**
   * Generate unique persona ID
   */
  private generatePersonaId(category: string, geo: string, index: number): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 6);
    return `persona_${category}_${geo}_${index}_${timestamp}_${random}`;
  }
}

/**
 * Helper to provide category context for interest generation
 */
function categoryContext(category: string): string {
  const contexts: Record<string, string> = {
    automotive: 'Cars & Vehicles',
    beauty: 'Beauty & Skincare',
    consumer_electronics: 'Gadgets & Electronics',
    education: 'Learning & Education',
    fashion: 'Fashion & Style',
    finance: 'Personal Finance',
    fitness: 'Health & Fitness',
    food_beverage: 'Food & Dining',
    gaming: 'Gaming',
    health: 'Healthcare',
    home_decor: 'Home & Living',
    insurance: 'Insurance',
    jewelry: 'Jewelry & Accessories',
    kitchen_appliances: 'Kitchen & Appliances',
    luggage: 'Travel Gear',
    mobile_apps: 'Mobile Apps',
    personal_care: 'Personal Care',
    real_estate: 'Real Estate',
    retail: 'Shopping',
    saas: 'Software Tools',
    sports: 'Sports',
    telecom: 'Telecom & Connectivity',
    travel: 'Travel & Experiences',
  };

  return contexts[category] ?? category;
}
