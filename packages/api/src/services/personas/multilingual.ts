/**
 * Multilingual Persona Manager
 *
 * Creates Indian language persona panels - personas that think and respond
 * in their native language with culturally appropriate context.
 */

import type { PersonaDefinition, AccuracyTier } from '@synthetica/shared';
import type { NCCSClass } from '@synthetica/shared';

// ============================================================================
// Types
// ============================================================================

/**
 * Supported Indian languages
 */
export type IndianLanguage = 'hi' | 'ta' | 'te' | 'kn' | 'ml' | 'bn' | 'mr' | 'gu';

/**
 * Language display names
 */
export const LANGUAGE_NAMES: Record<IndianLanguage, string> = {
  hi: 'Hindi',
  ta: 'Tamil',
  te: 'Telugu',
  kn: 'Kannada',
  ml: 'Malayalam',
  bn: 'Bengali',
  mr: 'Marathi',
  gu: 'Gujarati',
};

/**
 * Language profile for a persona
 */
export interface LanguageProfile {
  /** Primary language code */
  primaryLanguage: IndianLanguage;
  /** Secondary languages (if multilingual) */
  secondaryLanguages: IndianLanguage[];
  /** Script used */
  script: string;
  /** English proficiency level */
  englishProficiency: 'none' | 'basic' | 'moderate' | 'fluent' | 'native';
  /** Code-switching tendency (0-1) */
  codeSwitchingTendency: number;
  /** Formality level preference */
  formalityLevel: 'colloquial' | 'standard' | 'formal' | 'literary';
}

/**
 * Code-switching pattern for language mixing
 */
export interface CodeSwitchPattern {
  /** Language pair (e.g., 'hi-en' for Hinglish) */
  languagePair: string;
  /** Mixing ratio (0-1, higher = more English) */
  englishMixRatio: number;
  /** Topics where English is preferred */
  englishPreferredTopics: string[];
  /** Common borrowed terms */
  commonBorrowedTerms: string[];
  /** Sentence patterns with mixing */
  sentencePatterns: string[];
  /** Social media style patterns */
  socialMediaPatterns: string[];
}

/**
 * Cultural event in festival calendar
 */
export interface CulturalEvent {
  /** Event name in English */
  nameEn: string;
  /** Event name in native language */
  nameNative: string;
  /** Typical month(s) */
  months: number[];
  /** Regional significance (0-1) */
  significance: number;
  /** Purchase triggers associated */
  purchaseTriggers: string[];
  /** Greeting phrases */
  greetings: string[];
  /** Cultural practices */
  practices: string[];
}

/**
 * Cultural profile for a language region
 */
export interface CulturalProfile {
  /** Values important to this culture */
  coreValues: string[];
  /** Family structure norms */
  familyDynamics: string[];
  /** Decision-making patterns */
  decisionPatterns: string[];
  /** Trust signals */
  trustSignals: string[];
  /** Aspirational triggers */
  aspirationalTriggers: string[];
}

/**
 * Multilingual persona with language-specific attributes
 */
export interface MultilingualPersona extends PersonaDefinition {
  /** Language profile */
  languageProfile: LanguageProfile;
  /** Code-switching pattern */
  codeSwitchPattern: CodeSwitchPattern;
  /** Cultural profile */
  culturalProfile: CulturalProfile;
  /** Media diet in native language */
  mediaDict: MediaDiet;
  /** Festival calendar */
  festivalCalendar: CulturalEvent[];
  /** LLM system prompt in native language */
  nativeSystemPrompt: string;
  /** LLM evaluation prompt template */
  evaluationPromptTemplate: string;
}

/**
 * Media consumption diet
 */
export interface MediaDiet {
  /** Primary content platforms */
  platforms: string[];
  /** Content types consumed */
  contentTypes: string[];
  /** News sources */
  newsSources: string[];
  /** Entertainment preferences */
  entertainment: string[];
  /** Influencer types followed */
  influencerTypes: string[];
}

/**
 * Translated evaluation result
 */
export interface TranslatedEvaluation {
  /** Original evaluation in English */
  originalText: string;
  /** Translated text in target language */
  translatedText: string;
  /** Target language */
  targetLanguage: IndianLanguage;
  /** Key sentiments preserved */
  preservedSentiments: string[];
  /** Cultural adaptations made */
  culturalAdaptations: string[];
}

/**
 * Demographics input for persona creation
 */
export interface MultilingualDemographics {
  /** Age of persona */
  age: number;
  /** Gender */
  gender: 'Male' | 'Female' | 'Other';
  /** NCCS class */
  nccs: NCCSClass;
  /** City tier */
  cityTier: 'metro' | 'tier2' | 'tier3' | 'rural';
  /** Education level */
  education: 'primary' | 'secondary' | 'graduate' | 'postgraduate' | 'professional';
  /** Urban/rural */
  isUrban: boolean;
  /** Occupation */
  occupation: string;
}

/**
 * Options for multilingual manager
 */
export interface MultilingualOptions {
  /** Include detailed festival calendar */
  includeFestivalCalendar?: boolean;
  /** Include native language prompts */
  includeNativePrompts?: boolean;
  /** Code-switching intensity */
  codeSwitchingIntensity?: 'none' | 'light' | 'moderate' | 'heavy';
}

// ============================================================================
// Language Templates
// ============================================================================

/**
 * Hindi Belt Template (UP, MP, Bihar, Rajasthan, Jharkhand)
 */
const HINDI_BELT_TEMPLATE = {
  regions: ['uttar_pradesh', 'madhya_pradesh', 'bihar', 'rajasthan', 'jharkhand', 'delhi', 'haryana'],
  culturalValues: [
    'Family honor (izzat)',
    'Elder respect',
    'Religious traditions',
    'Community standing',
    'Joint family system',
    'Marriage and family',
    'Hospitality (atithi devo bhava)',
  ],
  defaultMediaDiet: {
    platforms: ['WhatsApp', 'YouTube', 'Facebook', 'ShareChat', 'Josh'],
    contentTypes: ['Devotional', 'Bollywood', 'News', 'Comedy', 'Family drama'],
    newsSources: ['Aaj Tak', 'ABP News', 'Zee News', 'Dainik Jagran', 'Dainik Bhaskar'],
    entertainment: ['Bollywood movies', 'TV serials', 'Bhajan', 'Cricket', 'Wedding videos'],
    influencerTypes: ['Family vloggers', 'Comedy creators', 'Motivational speakers', 'Religious leaders'],
  },
  purchaseTriggers: [
    'Festival season',
    'Wedding preparation',
    'Family milestone',
    'EMI availability',
    'Word of mouth recommendation',
    'Celebrity endorsement',
    'Discount offers',
  ],
  festivalCalendar: [
    { nameEn: 'Diwali', nameNative: 'दीवाली', months: [10, 11], significance: 1.0, purchaseTriggers: ['Electronics', 'Clothing', 'Home decor', 'Sweets', 'Gold'], greetings: ['शुभ दीपावली', 'दीवाली की शुभकामनाएं'], practices: ['Lakshmi puja', 'Family gathering', 'Gift exchange'] },
    { nameEn: 'Holi', nameNative: 'होली', months: [3], significance: 0.9, purchaseTriggers: ['Colors', 'Sweets', 'Clothing', 'Food items'], greetings: ['होली की शुभकामनाएं', 'हैप्पी होली'], practices: ['Color play', 'Bhang', 'Gujiya'] },
    { nameEn: 'Dussehra', nameNative: 'दशहरा', months: [10], significance: 0.85, purchaseTriggers: ['New clothes', 'Vehicles', 'Gold'], greetings: ['विजयादशमी की शुभकामनाएं'], practices: ['Ramlila', 'Ravan dahan', 'New beginnings'] },
    { nameEn: 'Raksha Bandhan', nameNative: 'रक्षाबंधन', months: [8], significance: 0.8, purchaseTriggers: ['Rakhi', 'Gifts', 'Sweets', 'Clothing'], greetings: ['रक्षाबंधन की शुभकामनाएं'], practices: ['Rakhi tying', 'Brother-sister bond'] },
    { nameEn: 'Karwa Chauth', nameNative: 'करवा चौथ', months: [10], significance: 0.7, purchaseTriggers: ['Sarees', 'Jewelry', 'Cosmetics', 'Henna'], greetings: ['करवा चौथ की शुभकामनाएं'], practices: ['Fasting', 'Moon sighting', 'Husband wellness'] },
  ],
  languageMixingPatterns: {
    education: {
      graduate: 0.4,
      postgraduate: 0.5,
      professional: 0.6,
      secondary: 0.2,
      primary: 0.1,
    },
    urban: 0.15, // Additional mixing for urban
  },
};

/**
 * Tamil Nadu Template
 */
const TAMIL_TEMPLATE = {
  regions: ['tamil_nadu', 'chennai', 'coimbatore', 'madurai'],
  culturalValues: [
    'Tamil pride (Tamil Thaai)',
    'Classical heritage',
    'Education importance',
    'Quality consciousness',
    'Brand loyalty',
    'Family values',
    'Respect for elders',
  ],
  defaultMediaDiet: {
    platforms: ['WhatsApp', 'YouTube', 'Instagram', 'Facebook', 'ShareChat'],
    contentTypes: ['Tamil cinema', 'News', 'Comedy', 'Music', 'Cricket'],
    newsSources: ['Sun TV', 'Puthiya Thalaimurai', 'Thanthi TV', 'Dinakaran', 'Dinamalar'],
    entertainment: ['Kollywood movies', 'TV serials', 'Cricket', 'Carnatic music', 'Bharatanatyam'],
    influencerTypes: ['Film personalities', 'Comedy creators', 'Food bloggers', 'Tech reviewers'],
  },
  purchaseTriggers: [
    'Quality assurance',
    'Brand reputation',
    'Tamil endorsement',
    'Festival season',
    'Value for money',
    'Durability promise',
    'Family recommendation',
  ],
  festivalCalendar: [
    { nameEn: 'Pongal', nameNative: 'பொங்கல்', months: [1], significance: 1.0, purchaseTriggers: ['Clothing', 'Home appliances', 'Kitchen items', 'Gold'], greetings: ['பொங்கல் வாழ்த்துக்கள்', 'இனிய பொங்கல்'], practices: ['Kolam', 'Pongal cooking', 'Jallikattu'] },
    { nameEn: 'Deepavali', nameNative: 'தீபாவளி', months: [10, 11], significance: 0.95, purchaseTriggers: ['Clothing', 'Sweets', 'Crackers', 'Electronics'], greetings: ['தீபாவளி வாழ்த்துக்கள்'], practices: ['Oil bath', 'New clothes', 'Crackers'] },
    { nameEn: 'Tamil New Year', nameNative: 'தமிழ் புத்தாண்டு', months: [4], significance: 0.9, purchaseTriggers: ['New items', 'Clothing', 'Gold'], greetings: ['புத்தாண்டு வாழ்த்துக்கள்'], practices: ['Panchanga reading', 'Temple visit'] },
    { nameEn: 'Navaratri', nameNative: 'நவராத்திரி', months: [9, 10], significance: 0.85, purchaseTriggers: ['Dolls', 'Decorations', 'Sweets'], greetings: ['நவராத்திரி வாழ்த்துக்கள்'], practices: ['Golu', 'Sundal distribution'] },
  ],
  languageMixingPatterns: {
    education: {
      graduate: 0.3,
      postgraduate: 0.4,
      professional: 0.5,
      secondary: 0.15,
      primary: 0.05,
    },
    urban: 0.1,
  },
};

/**
 * Telugu Template (AP + Telangana)
 */
const TELUGU_TEMPLATE = {
  regions: ['andhra_pradesh', 'telangana', 'hyderabad', 'visakhapatnam', 'vijayawada'],
  culturalValues: [
    'Education and career',
    'Tech aspirations (Hyderabad IT)',
    'Family prestige',
    'Agricultural roots',
    'Festival celebrations',
    'Hospitality',
    'Status consciousness',
  ],
  defaultMediaDiet: {
    platforms: ['WhatsApp', 'YouTube', 'Instagram', 'Facebook', 'ShareChat'],
    contentTypes: ['Tollywood', 'News', 'Tech content', 'Comedy', 'Music'],
    newsSources: ['TV9', 'ETV', 'ABN', 'Sakshi', 'Eenadu'],
    entertainment: ['Tollywood movies', 'TV serials', 'Cricket', 'Devotional content'],
    influencerTypes: ['Film celebrities', 'Tech reviewers', 'Comedy creators', 'Food vloggers'],
  },
  purchaseTriggers: [
    'Aspirational status',
    'Tech features',
    'Festival occasion',
    'Family milestone',
    'Brand image',
    'EMI options',
    'Celebrity usage',
  ],
  festivalCalendar: [
    { nameEn: 'Ugadi', nameNative: 'ఉగాది', months: [3, 4], significance: 1.0, purchaseTriggers: ['Clothing', 'Gold', 'Vehicles', 'Electronics'], greetings: ['ఉగాది శుభాకాంక్షలు'], practices: ['Pachadi eating', 'Panchanga shravanam', 'New purchases'] },
    { nameEn: 'Sankranti', nameNative: 'సంక్రాంతి', months: [1], significance: 0.95, purchaseTriggers: ['Sarees', 'Home items', 'Kites', 'Sweets'], greetings: ['సంక్రాంతి శుభాకాంక్షలు'], practices: ['Rangoli', 'Bhogi bonfire', 'Kite flying'] },
    { nameEn: 'Bathukamma', nameNative: 'బతుకమ్మ', months: [9, 10], significance: 0.85, purchaseTriggers: ['Flowers', 'Traditional wear', 'Jewelry'], greetings: ['బతుకమ్మ శుభాకాంక్షలు'], practices: ['Flower arrangement', 'Dances'] },
    { nameEn: 'Bonalu', nameNative: 'బోనాలు', months: [7, 8], significance: 0.8, purchaseTriggers: ['Traditional items', 'Puja materials', 'Sarees'], greetings: ['బోనాల శుభాకాంక్షలు'], practices: ['Processions', 'Temple visits'] },
  ],
  languageMixingPatterns: {
    education: {
      graduate: 0.35,
      postgraduate: 0.45,
      professional: 0.55,
      secondary: 0.2,
      primary: 0.1,
    },
    urban: 0.12,
  },
};

/**
 * Kannada Template
 */
const KANNADA_TEMPLATE = {
  regions: ['karnataka', 'bangalore', 'mysore', 'mangalore', 'hubli'],
  culturalValues: [
    'Kannada pride',
    'Tech-forward (Bangalore)',
    'Progressive outlook',
    'Quality focus',
    'Work-life balance',
    'Education emphasis',
    'Cultural heritage',
  ],
  defaultMediaDiet: {
    platforms: ['WhatsApp', 'YouTube', 'Instagram', 'LinkedIn', 'Facebook'],
    contentTypes: ['Sandalwood', 'Tech news', 'Cricket', 'Comedy', 'Music'],
    newsSources: ['TV9 Kannada', 'Public TV', 'Vijay Karnataka', 'Prajavani'],
    entertainment: ['Kannada movies', 'Cricket', 'Western content', 'Tech podcasts'],
    influencerTypes: ['Tech professionals', 'Film personalities', 'Startup founders', 'Lifestyle bloggers'],
  },
  purchaseTriggers: [
    'Quality certification',
    'Tech specifications',
    'Brand reputation',
    'Peer recommendations',
    'Value proposition',
    'Service support',
    'Warranty coverage',
  ],
  festivalCalendar: [
    { nameEn: 'Ugadi', nameNative: 'ಯುಗಾದಿ', months: [3, 4], significance: 1.0, purchaseTriggers: ['Clothing', 'Electronics', 'Gold', 'Vehicles'], greetings: ['ಯುಗಾದಿ ಹಬ್ಬದ ಶುಭಾಶಯಗಳು'], practices: ['Bevu-bella', 'New year rituals'] },
    { nameEn: 'Dasara', nameNative: 'ದಸರಾ', months: [9, 10], significance: 0.95, purchaseTriggers: ['New clothes', 'Gifts', 'Travel', 'Electronics'], greetings: ['ದಸರಾ ಹಬ್ಬದ ಶುಭಾಶಯಗಳು'], practices: ['Mysore Dasara', 'Jambu Savari'] },
    { nameEn: 'Makar Sankranti', nameNative: 'ಮಕರ ಸಂಕ್ರಾಂತಿ', months: [1], significance: 0.85, purchaseTriggers: ['Sesame sweets', 'Traditional items', 'Kites'], greetings: ['ಸಂಕ್ರಾಂತಿ ಹಬ್ಬದ ಶುಭಾಶಯಗಳು'], practices: ['Ellu-bella exchange', 'Kite flying'] },
  ],
  languageMixingPatterns: {
    education: {
      graduate: 0.4,
      postgraduate: 0.5,
      professional: 0.6,
      secondary: 0.2,
      primary: 0.08,
    },
    urban: 0.15,
  },
};

/**
 * Malayalam Template
 */
const MALAYALAM_TEMPLATE = {
  regions: ['kerala', 'kochi', 'thiruvananthapuram', 'kozhikode'],
  culturalValues: [
    'Education priority',
    'Gulf connection',
    'Healthcare awareness',
    'Quality over price',
    'Brand consciousness',
    'Social equality',
    'Religious harmony',
  ],
  defaultMediaDiet: {
    platforms: ['WhatsApp', 'YouTube', 'Instagram', 'Facebook'],
    contentTypes: ['Malayalam cinema', 'News', 'Comedy', 'Documentary', 'Music'],
    newsSources: ['Asianet News', 'Manorama News', 'Mathrubhumi', 'Kerala Kaumudi'],
    entertainment: ['Mollywood', 'Cricket', 'Football', 'Political debates'],
    influencerTypes: ['Film personalities', 'News anchors', 'Political commentators', 'Food bloggers'],
  },
  purchaseTriggers: [
    'Quality assurance',
    'Brand heritage',
    'Gulf comparison',
    'Health benefits',
    'Education value',
    'Family recommendation',
    'Service excellence',
  ],
  festivalCalendar: [
    { nameEn: 'Onam', nameNative: 'ഓണം', months: [8, 9], significance: 1.0, purchaseTriggers: ['Clothing', 'Electronics', 'Gold', 'Home items'], greetings: ['ഓണാശംസകൾ', 'ഹാപ്പി ഓണം'], practices: ['Pookalam', 'Onasadya', 'Vallam Kali'] },
    { nameEn: 'Vishu', nameNative: 'വിഷു', months: [4], significance: 0.95, purchaseTriggers: ['Clothing', 'Gold', 'Electronics'], greetings: ['വിഷു ആശംസകൾ'], practices: ['Vishukkani', 'Vishukkaineettam'] },
    { nameEn: 'Christmas', nameNative: 'ക്രിസ്മസ്', months: [12], significance: 0.8, purchaseTriggers: ['Clothing', 'Gifts', 'Decorations', 'Food'], greetings: ['ക്രിസ്മസ് ആശംസകൾ'], practices: ['Church service', 'Star decoration', 'Plum cake'] },
  ],
  languageMixingPatterns: {
    education: {
      graduate: 0.35,
      postgraduate: 0.45,
      professional: 0.55,
      secondary: 0.2,
      primary: 0.1,
    },
    urban: 0.1,
  },
};

/**
 * Bengali Template
 */
const BENGALI_TEMPLATE = {
  regions: ['west_bengal', 'kolkata'],
  culturalValues: [
    'Intellectual pursuit',
    'Cultural refinement',
    'Food appreciation',
    'Arts and literature',
    'Political awareness',
    'Education focus',
    'Durga Puja devotion',
  ],
  defaultMediaDiet: {
    platforms: ['WhatsApp', 'YouTube', 'Facebook', 'Instagram'],
    contentTypes: ['Bengali cinema', 'News debate', 'Literature', 'Music', 'Football'],
    newsSources: ['ABP Ananda', 'News18 Bangla', 'Anandabazar Patrika', 'Ei Samay'],
    entertainment: ['Tollywood Bengali', 'Rabindra Sangeet', 'Football', 'Political debates'],
    influencerTypes: ['Literary figures', 'Film personalities', 'Political commentators', 'Food bloggers'],
  },
  purchaseTriggers: [
    'Quality and taste',
    'Cultural relevance',
    'Intellectual appeal',
    'Festival season',
    'Brand heritage',
    'Artistic value',
    'Family tradition',
  ],
  festivalCalendar: [
    { nameEn: 'Durga Puja', nameNative: 'দুর্গা পূজা', months: [9, 10], significance: 1.0, purchaseTriggers: ['Clothing', 'Electronics', 'Gold', 'Home decor'], greetings: ['শুভ দুর্গা পূজা', 'শারদীয়া শুভেচ্ছা'], practices: ['Pandal hopping', 'Dhunuchi dance', 'Sindur khela'] },
    { nameEn: 'Poila Boishakh', nameNative: 'পয়লা বৈশাখ', months: [4], significance: 0.9, purchaseTriggers: ['Clothing', 'Sweets', 'Books', 'New items'], greetings: ['শুভ নববর্ষ'], practices: ['Haal khata', 'Panta ilish', 'Cultural programs'] },
    { nameEn: 'Kali Puja', nameNative: 'কালী পূজা', months: [10, 11], significance: 0.85, purchaseTriggers: ['Puja materials', 'Sweets', 'Crackers'], greetings: ['শুভ কালী পূজা'], practices: ['Night worship', 'Pandal visits'] },
  ],
  languageMixingPatterns: {
    education: {
      graduate: 0.35,
      postgraduate: 0.45,
      professional: 0.5,
      secondary: 0.2,
      primary: 0.1,
    },
    urban: 0.12,
  },
};

/**
 * Marathi Template
 */
const MARATHI_TEMPLATE = {
  regions: ['maharashtra', 'mumbai', 'pune', 'nagpur'],
  culturalValues: [
    'Marathi pride',
    'Business acumen',
    'Shivaji legacy',
    'Progressive tradition',
    'Education importance',
    'Family values',
    'Religious devotion',
  ],
  defaultMediaDiet: {
    platforms: ['WhatsApp', 'YouTube', 'Instagram', 'Facebook', 'ShareChat'],
    contentTypes: ['Marathi content', 'Bollywood', 'News', 'Cricket', 'Comedy'],
    newsSources: ['ABP Majha', 'Lokmat', 'Sakal', 'Maharashtra Times'],
    entertainment: ['Marathi movies', 'Bollywood', 'Cricket', 'Lavani', 'Natya sangeet'],
    influencerTypes: ['Film personalities', 'Comedy creators', 'Business leaders', 'Religious leaders'],
  },
  purchaseTriggers: [
    'Value for money',
    'Quality assurance',
    'Brand trust',
    'Festival season',
    'Family recommendation',
    'EMI availability',
    'Local brand preference',
  ],
  festivalCalendar: [
    { nameEn: 'Ganesh Chaturthi', nameNative: 'गणेश चतुर्थी', months: [8, 9], significance: 1.0, purchaseTriggers: ['Idols', 'Decorations', 'Modak', 'Clothing', 'Gold'], greetings: ['गणपती बाप्पा मोरया'], practices: ['Ganpati sthapana', 'Visarjan', 'Aarti'] },
    { nameEn: 'Gudi Padwa', nameNative: 'गुढी पाडवा', months: [3, 4], significance: 0.95, purchaseTriggers: ['Gold', 'Electronics', 'Vehicles', 'Clothing'], greetings: ['गुढी पाडव्याच्या हार्दिक शुभेच्छा'], practices: ['Gudi raising', 'Puran poli', 'New purchases'] },
    { nameEn: 'Diwali', nameNative: 'दिवाळी', months: [10, 11], significance: 0.95, purchaseTriggers: ['Electronics', 'Clothing', 'Sweets', 'Gold', 'Home decor'], greetings: ['दिवाळीच्या हार्दिक शुभेच्छा'], practices: ['Lakshmi puja', 'Faral making', 'Fortification'] },
  ],
  languageMixingPatterns: {
    education: {
      graduate: 0.35,
      postgraduate: 0.45,
      professional: 0.5,
      secondary: 0.2,
      primary: 0.1,
    },
    urban: 0.12,
  },
};

/**
 * Gujarati Template
 */
const GUJARATI_TEMPLATE = {
  regions: ['gujarat', 'ahmedabad', 'surat', 'vadodara', 'rajkot'],
  culturalValues: [
    'Business mindset',
    'Family enterprise',
    'Community (samaj)',
    'Vegetarianism',
    'Savings culture',
    'Religious devotion',
    'NRI connections',
  ],
  defaultMediaDiet: {
    platforms: ['WhatsApp', 'YouTube', 'Instagram', 'Facebook'],
    contentTypes: ['Gujarati content', 'Business news', 'Comedy', 'Devotional', 'Cricket'],
    newsSources: ['Sandesh', 'Divya Bhaskar', 'Gujarat Samachar', 'TV9 Gujarati'],
    entertainment: ['Gujarati movies', 'Garba', 'Cricket', 'Devotional music'],
    influencerTypes: ['Business leaders', 'Religious gurus', 'Comedy creators', 'Food bloggers'],
  },
  purchaseTriggers: [
    'Value and savings',
    'Business utility',
    'Family approval',
    'Festival occasion',
    'Community endorsement',
    'Quality durability',
    'EMI options',
  ],
  festivalCalendar: [
    { nameEn: 'Navratri', nameNative: 'નવરાત્રી', months: [9, 10], significance: 1.0, purchaseTriggers: ['Chaniya choli', 'Jewelry', 'Footwear', 'Accessories'], greetings: ['નવરાત્રીની શુભકામનાઓ'], practices: ['Garba', 'Dandiya', 'Fasting'] },
    { nameEn: 'Diwali', nameNative: 'દિવાળી', months: [10, 11], significance: 0.95, purchaseTriggers: ['Electronics', 'Gold', 'Sweets', 'Business items'], greetings: ['દિવાળીની શુભકામનાઓ', 'સાલ મુબારક'], practices: ['Chopda pujan', 'Lakshmi puja', 'New year'] },
    { nameEn: 'Uttarayan', nameNative: 'ઉત્તરાયણ', months: [1], significance: 0.9, purchaseTriggers: ['Kites', 'Thread', 'Snacks', 'Warm clothing'], greetings: ['ઉત્તરાયણની શુભકામનાઓ'], practices: ['Kite flying', 'Undhiyu eating'] },
  ],
  languageMixingPatterns: {
    education: {
      graduate: 0.3,
      postgraduate: 0.4,
      professional: 0.45,
      secondary: 0.15,
      primary: 0.08,
    },
    urban: 0.1,
  },
};

// ============================================================================
// Language Template Map
// ============================================================================

const LANGUAGE_TEMPLATES: Record<IndianLanguage, typeof HINDI_BELT_TEMPLATE> = {
  hi: HINDI_BELT_TEMPLATE,
  ta: TAMIL_TEMPLATE,
  te: TELUGU_TEMPLATE,
  kn: KANNADA_TEMPLATE,
  ml: MALAYALAM_TEMPLATE,
  bn: BENGALI_TEMPLATE,
  mr: MARATHI_TEMPLATE,
  gu: GUJARATI_TEMPLATE,
};

// ============================================================================
// MultilingualPersonaManager Class
// ============================================================================

/**
 * MultilingualPersonaManager creates Indian language persona panels.
 * Personas think and respond in their native language with culturally appropriate context.
 */
export class MultilingualPersonaManager {
  private readonly includeFestivalCalendar: boolean;
  private readonly includeNativePrompts: boolean;
  private readonly codeSwitchingIntensity: 'none' | 'light' | 'moderate' | 'heavy';

  constructor(options: MultilingualOptions = {}) {
    this.includeFestivalCalendar = options.includeFestivalCalendar ?? true;
    this.includeNativePrompts = options.includeNativePrompts ?? true;
    this.codeSwitchingIntensity = options.codeSwitchingIntensity ?? 'moderate';
  }

  /**
   * Create a language-specific persona
   */
  createLanguagePersona(
    language: IndianLanguage,
    demographics: MultilingualDemographics,
    culturalProfile?: Partial<CulturalProfile>
  ): MultilingualPersona {
    const template = LANGUAGE_TEMPLATES[language];
    const languageProfile = this.buildLanguageProfile(language, demographics);
    const codeSwitchPattern = this.getCodeSwitchingProfile(language, demographics.education, demographics.isUrban);
    const mediaDiet = this.buildMediaDiet(template, demographics);
    const festivalCalendar = this.includeFestivalCalendar
      ? this.buildFestivalCalendar(template, demographics)
      : [];

    const basePersona = this.buildBasePersona(demographics, template);
    const combinedCulturalProfile = this.buildCulturalProfile(template, culturalProfile);

    const nativeSystemPrompt = this.includeNativePrompts
      ? this.generateNativeSystemPrompt(language, demographics, combinedCulturalProfile)
      : '';

    const evaluationPromptTemplate = this.includeNativePrompts
      ? this.generateEvaluationPromptTemplate(language, demographics)
      : '';

    return {
      ...basePersona,
      languageProfile,
      codeSwitchPattern,
      culturalProfile: combinedCulturalProfile,
      mediaDict: mediaDiet,
      festivalCalendar,
      nativeSystemPrompt,
      evaluationPromptTemplate,
    };
  }

  /**
   * Generate a panel of multilingual personas for a category
   */
  generateLanguagePanel(
    category: string,
    geo: string,
    languages: IndianLanguage[]
  ): MultilingualPersona[] {
    const personas: MultilingualPersona[] = [];
    const demographicVariants = this.generateDemographicVariants(geo);

    for (const language of languages) {
      const template = LANGUAGE_TEMPLATES[language];
      if (!template.regions.some((r) => geo.toLowerCase().includes(r))) {
        continue; // Skip languages not relevant to geo
      }

      for (const demographics of demographicVariants) {
        const persona = this.createLanguagePersona(language, demographics);
        personas.push(persona);
      }
    }

    return personas;
  }

  /**
   * Translate an evaluation to target language
   */
  translateEvaluation(
    evaluation: { text: string; sentiment: string; keyPoints: string[] },
    targetLanguage: IndianLanguage
  ): TranslatedEvaluation {
    // In production, this would call a translation API
    // For now, we return a structured template

    const languageName = LANGUAGE_NAMES[targetLanguage];

    return {
      originalText: evaluation.text,
      translatedText: `[${languageName} translation of: ${evaluation.text}]`,
      targetLanguage,
      preservedSentiments: [evaluation.sentiment],
      culturalAdaptations: this.getCulturalAdaptations(targetLanguage, evaluation.keyPoints),
    };
  }

  /**
   * Get code-switching profile for a language
   */
  getCodeSwitchingProfile(
    language: IndianLanguage,
    education: MultilingualDemographics['education'],
    isUrban: boolean
  ): CodeSwitchPattern {
    const template = LANGUAGE_TEMPLATES[language];
    const baseRatio = template.languageMixingPatterns.education[education] ?? 0.2;
    const urbanBonus = isUrban ? template.languageMixingPatterns.urban : 0;
    const mixRatio = this.adjustMixRatioByIntensity(baseRatio + urbanBonus);

    const languagePair = `${language}-en`;
    const patterns = this.getLanguageSpecificPatterns(language, mixRatio);

    return {
      languagePair,
      englishMixRatio: mixRatio,
      englishPreferredTopics: patterns.englishTopics,
      commonBorrowedTerms: patterns.borrowedTerms,
      sentencePatterns: patterns.sentencePatterns,
      socialMediaPatterns: patterns.socialMediaPatterns,
    };
  }

  /**
   * Get cultural calendar for a language and geo
   */
  getCulturalCalendar(language: IndianLanguage, geo: string): CulturalEvent[] {
    const template = LANGUAGE_TEMPLATES[language];
    return template.festivalCalendar.map((festival) => ({
      ...festival,
      significance: this.adjustSignificanceByGeo(festival, geo),
    }));
  }

  // ============================================================================
  // Private Helper Methods
  // ============================================================================

  private buildLanguageProfile(
    language: IndianLanguage,
    demographics: MultilingualDemographics
  ): LanguageProfile {
    const scripts: Record<IndianLanguage, string> = {
      hi: 'Devanagari',
      ta: 'Tamil',
      te: 'Telugu',
      kn: 'Kannada',
      ml: 'Malayalam',
      bn: 'Bengali',
      mr: 'Devanagari',
      gu: 'Gujarati',
    };

    const englishProficiency = this.determineEnglishProficiency(demographics);
    const codeSwitchingTendency = this.calculateCodeSwitchingTendency(demographics);
    const formalityLevel = this.determineFormalityLevel(demographics);

    return {
      primaryLanguage: language,
      secondaryLanguages: this.determineSecondaryLanguages(language, demographics),
      script: scripts[language],
      englishProficiency,
      codeSwitchingTendency,
      formalityLevel,
    };
  }

  private determineEnglishProficiency(
    demographics: MultilingualDemographics
  ): LanguageProfile['englishProficiency'] {
    const { education, cityTier, nccs } = demographics;

    if (nccs === 'A1' || nccs === 'A2') return 'fluent';
    if (education === 'professional' || education === 'postgraduate') return 'fluent';
    if (education === 'graduate' && cityTier === 'metro') return 'moderate';
    if (education === 'graduate') return 'moderate';
    if (education === 'secondary' && cityTier !== 'rural') return 'basic';
    return 'none';
  }

  private calculateCodeSwitchingTendency(demographics: MultilingualDemographics): number {
    let tendency = 0.1;

    if (demographics.education === 'professional') tendency += 0.3;
    else if (demographics.education === 'postgraduate') tendency += 0.25;
    else if (demographics.education === 'graduate') tendency += 0.2;
    else if (demographics.education === 'secondary') tendency += 0.1;

    if (demographics.cityTier === 'metro') tendency += 0.15;
    else if (demographics.cityTier === 'tier2') tendency += 0.08;

    if (demographics.isUrban) tendency += 0.05;

    if (demographics.age < 35) tendency += 0.1;
    else if (demographics.age > 50) tendency -= 0.1;

    return Math.max(0, Math.min(1, tendency));
  }

  private determineFormalityLevel(
    demographics: MultilingualDemographics
  ): LanguageProfile['formalityLevel'] {
    if (demographics.age > 50) return 'formal';
    if (demographics.nccs === 'A1' || demographics.nccs === 'A2') return 'standard';
    if (demographics.cityTier === 'rural') return 'colloquial';
    if (demographics.age < 25) return 'colloquial';
    return 'standard';
  }

  private determineSecondaryLanguages(
    primary: IndianLanguage,
    demographics: MultilingualDemographics
  ): IndianLanguage[] {
    const secondary: IndianLanguage[] = [];

    // Hindi as lingua franca for non-Hindi speakers in metro
    if (primary !== 'hi' && demographics.cityTier === 'metro') {
      secondary.push('hi');
    }

    return secondary;
  }

  private adjustMixRatioByIntensity(baseRatio: number): number {
    switch (this.codeSwitchingIntensity) {
      case 'none':
        return 0;
      case 'light':
        return baseRatio * 0.5;
      case 'moderate':
        return baseRatio;
      case 'heavy':
        return Math.min(1, baseRatio * 1.5);
      default:
        return baseRatio;
    }
  }

  private getLanguageSpecificPatterns(
    language: IndianLanguage,
    mixRatio: number
  ): {
    englishTopics: string[];
    borrowedTerms: string[];
    sentencePatterns: string[];
    socialMediaPatterns: string[];
  } {
    const commonEnglishTopics = ['Technology', 'Business', 'Education', 'Career', 'Social media'];
    const commonBorrowedTerms = ['Phone', 'Email', 'Office', 'Meeting', 'Online', 'Shopping', 'Deal', 'Offer'];

    const languagePatterns: Record<IndianLanguage, { patterns: string[]; social: string[] }> = {
      hi: {
        patterns: [
          'Main actually soch raha tha ki...',
          'Ye product mujhe useful lagta hai',
          'Price reasonable hai but quality check karna padega',
        ],
        social: ['Check karo guys', 'Amazing deal mil gayi', 'Subscribe karna mat bhulna'],
      },
      ta: {
        patterns: [
          'Actually ippo use pannirkken...',
          'Quality-a paatha worth it',
          'Budget-la fit aagum',
        ],
        social: ['Guys itha try pannunga', 'Link in bio', 'Share pannunga'],
      },
      te: {
        patterns: [
          'Actually nenu try chesanu...',
          'Quality bagundi but price ekkuva',
          'Value for money anipinchindi',
        ],
        social: ['Check cheyyandi', 'Link description lo undi', 'Share cheyyandi'],
      },
      kn: {
        patterns: [
          'Actually naanu try maadide...',
          'Quality chennaagide but price high',
          'Worth it antha ansutte',
        ],
        social: ['Check maadi', 'Link bio nalli ide', 'Share maadi'],
      },
      ml: {
        patterns: [
          'Actually njaan try cheythu...',
          'Quality kollaam but price kooduthal',
          'Worth it aanu enn thonnunnu',
        ],
        social: ['Check cheyyoo', 'Link bio il und', 'Share cheyyoo'],
      },
      bn: {
        patterns: [
          'Actually ami try korechi...',
          'Quality bhalo but price beshi',
          'Worth it mone hochhe',
        ],
        social: ['Check koro', 'Link bio te achhe', 'Share koro'],
      },
      mr: {
        patterns: [
          'Actually mi try kela...',
          'Quality changli aahe but price jast',
          'Worth it vatla mala',
        ],
        social: ['Check kara', 'Link bio madhe aahe', 'Share kara'],
      },
      gu: {
        patterns: [
          'Actually me try karyu...',
          'Quality saru chhe but price vadhu',
          'Worth it lage chhe',
        ],
        social: ['Check karo', 'Link bio ma chhe', 'Share karo'],
      },
    };

    const patterns = languagePatterns[language];

    return {
      englishTopics: commonEnglishTopics,
      borrowedTerms: mixRatio > 0.3 ? commonBorrowedTerms : commonBorrowedTerms.slice(0, 4),
      sentencePatterns: patterns.patterns,
      socialMediaPatterns: patterns.social,
    };
  }

  private buildMediaDiet(
    template: typeof HINDI_BELT_TEMPLATE,
    demographics: MultilingualDemographics
  ): MediaDiet {
    const baseDiet = { ...template.defaultMediaDiet };

    // Adjust based on demographics
    if (demographics.age < 25) {
      baseDiet.platforms = ['Instagram', 'YouTube', 'WhatsApp', 'Snapchat'];
      baseDiet.contentTypes = [...baseDiet.contentTypes, 'Reels', 'Shorts'];
    } else if (demographics.age > 45) {
      baseDiet.platforms = ['WhatsApp', 'YouTube', 'Facebook'];
    }

    if (demographics.nccs === 'A1' || demographics.nccs === 'A2') {
      baseDiet.platforms = ['LinkedIn', 'Instagram', 'YouTube', 'WhatsApp'];
      baseDiet.contentTypes = [...baseDiet.contentTypes, 'Business news', 'Premium content'];
    }

    return baseDiet;
  }

  private buildFestivalCalendar(
    template: typeof HINDI_BELT_TEMPLATE,
    demographics: MultilingualDemographics
  ): CulturalEvent[] {
    return template.festivalCalendar.map((festival) => ({
      ...festival,
      // Adjust purchase triggers based on NCCS
      purchaseTriggers: this.filterPurchaseTriggersByNCCS(festival.purchaseTriggers, demographics.nccs),
    }));
  }

  private filterPurchaseTriggersByNCCS(triggers: string[], nccs: NCCSClass): string[] {
    const premiumItems = ['Gold', 'Electronics', 'Vehicles'];
    const budgetItems = ['Sweets', 'Colors', 'Kites', 'Decorations'];

    if (nccs === 'A1' || nccs === 'A2' || nccs === 'A3') {
      return triggers; // All items accessible
    }

    if (nccs === 'D' || nccs === 'E1' || nccs === 'E2') {
      return triggers.filter((t) => !premiumItems.includes(t));
    }

    return triggers.filter((t) => !premiumItems.includes(t) || budgetItems.includes(t));
  }

  private buildBasePersona(
    demographics: MultilingualDemographics,
    template: typeof HINDI_BELT_TEMPLATE
  ): PersonaDefinition {
    return {
      name: this.generateName(demographics),
      age: demographics.age,
      gender: demographics.gender,
      location: this.determineLocation(template.regions, demographics.cityTier),
      occupation: demographics.occupation,
      income: this.getIncomeRange(demographics.nccs),
      nccs: demographics.nccs,
      psychographics: {
        values: template.culturalValues.slice(0, 5),
        interests: this.generateInterests(demographics),
        painPoints: ['Value for money', 'Quality assurance', 'Trust in brand'],
        mediaConsumption: template.defaultMediaDiet.contentTypes.slice(0, 4),
      },
      buyingBehavior: {
        triggers: template.purchaseTriggers.slice(0, 4),
        barriers: ['Price too high', 'Quality concerns', 'Trust issues'],
        decisionFactors: ['Price', 'Quality', 'Brand', 'Recommendation'],
        preferredChannels: this.getPreferredChannels(demographics),
      },
    };
  }

  private buildCulturalProfile(
    template: typeof HINDI_BELT_TEMPLATE,
    override?: Partial<CulturalProfile>
  ): CulturalProfile {
    const base: CulturalProfile = {
      coreValues: template.culturalValues,
      familyDynamics: ['Joint family consideration', 'Elder consultation', 'Family budget'],
      decisionPatterns: ['Research online', 'Consult family', 'Compare prices', 'Check reviews'],
      trustSignals: ['Brand reputation', 'Celebrity endorsement', 'Word of mouth', 'Quality certification'],
      aspirationalTriggers: template.purchaseTriggers.filter((t) =>
        ['Status', 'Aspiration', 'Quality', 'Brand'].some((kw) => t.includes(kw))
      ),
    };

    return { ...base, ...override };
  }

  private generateNativeSystemPrompt(
    language: IndianLanguage,
    demographics: MultilingualDemographics,
    culturalProfile: CulturalProfile
  ): string {
    const languageName = LANGUAGE_NAMES[language];
    const template = LANGUAGE_TEMPLATES[language];

    // Generate system prompt with native language instructions
    return `You are a ${demographics.age}-year-old ${demographics.gender.toLowerCase()} consumer from ${template.regions[0]}.
You primarily think and respond in ${languageName}.
Your core values include: ${culturalProfile.coreValues.slice(0, 3).join(', ')}.
When evaluating products and ads, you consider: ${template.purchaseTriggers.slice(0, 3).join(', ')}.

Important:
- Respond naturally in ${languageName} with appropriate code-switching if you would normally mix English.
- Keep brand names and product names in English.
- Express emotions and reactions authentically to your cultural background.
- Reference relevant festivals and cultural events when appropriate.`;
  }

  private generateEvaluationPromptTemplate(
    language: IndianLanguage,
    demographics: MultilingualDemographics
  ): string {
    const languageName = LANGUAGE_NAMES[language];

    return `Evaluate the following ad as a ${demographics.age}-year-old ${languageName}-speaking consumer:

[AD_CONTENT]

Respond in ${languageName} with your:
1. Initial reaction (first impression)
2. Key likes and dislikes
3. Purchase likelihood (1-10)
4. Suggestions for improvement
5. Cultural relevance assessment

Remember to express yourself naturally as someone from your background would.`;
  }

  private getCulturalAdaptations(language: IndianLanguage, keyPoints: string[]): string[] {
    const adaptations: string[] = [];
    const template = LANGUAGE_TEMPLATES[language];

    // Check for festival mentions
    for (const festival of template.festivalCalendar) {
      if (keyPoints.some((kp) => kp.toLowerCase().includes(festival.nameEn.toLowerCase()))) {
        adaptations.push(`Festival reference (${festival.nameNative}) adapted`);
      }
    }

    // Add cultural sensitivity notes
    adaptations.push('Formality level adjusted for target audience');
    adaptations.push('Local idioms and expressions used');

    return adaptations;
  }

  private adjustSignificanceByGeo(festival: CulturalEvent, geo: string): number {
    // Adjust festival significance based on specific geography
    // For now, return base significance
    return festival.significance;
  }

  private generateDemographicVariants(geo: string): MultilingualDemographics[] {
    // Generate diverse demographic variants for panel
    const variants: MultilingualDemographics[] = [];

    const ageGroups = [25, 35, 45, 55];
    const genders: Array<'Male' | 'Female'> = ['Male', 'Female'];
    const nccsClasses: NCCSClass[] = ['A2', 'B1', 'B2', 'C1'];

    for (const age of ageGroups.slice(0, 2)) {
      for (const gender of genders) {
        for (const nccs of nccsClasses.slice(0, 2)) {
          variants.push({
            age,
            gender,
            nccs,
            cityTier: this.determineCityTierFromGeo(geo),
            education: this.determineEducationFromNCCS(nccs),
            isUrban: !geo.toLowerCase().includes('rural'),
            occupation: this.getOccupationForNCCS(nccs),
          });
        }
      }
    }

    return variants;
  }

  private determineCityTierFromGeo(geo: string): 'metro' | 'tier2' | 'tier3' | 'rural' {
    const metros = ['mumbai', 'delhi', 'bangalore', 'hyderabad', 'chennai', 'kolkata'];
    const tier2 = ['pune', 'ahmedabad', 'jaipur', 'lucknow', 'kochi', 'chandigarh'];

    const normalizedGeo = geo.toLowerCase();
    if (metros.some((m) => normalizedGeo.includes(m))) return 'metro';
    if (tier2.some((t) => normalizedGeo.includes(t))) return 'tier2';
    if (normalizedGeo.includes('rural')) return 'rural';
    return 'tier3';
  }

  private determineEducationFromNCCS(nccs: NCCSClass): MultilingualDemographics['education'] {
    if (nccs === 'A1' || nccs === 'A2') return 'professional';
    if (nccs === 'A3' || nccs === 'B1') return 'graduate';
    if (nccs === 'B2' || nccs === 'C1') return 'secondary';
    return 'primary';
  }

  private getOccupationForNCCS(nccs: NCCSClass): string {
    const occupations: Record<NCCSClass, string> = {
      A1: 'Business Owner',
      A2: 'Senior Manager',
      A3: 'Manager',
      B1: 'Engineer',
      B2: 'Shop Owner',
      C1: 'Skilled Worker',
      C2: 'Factory Worker',
      D: 'Daily Wage Worker',
      E1: 'Farmer',
      E2: 'Agricultural Laborer',
    };
    return occupations[nccs];
  }

  private generateName(demographics: MultilingualDemographics): string {
    // Simplified name generation
    const names = {
      Male: ['Rahul', 'Amit', 'Karthik', 'Suresh', 'Deepak'],
      Female: ['Priya', 'Neha', 'Divya', 'Sunita', 'Kavita'],
      Other: ['Arya', 'Kiran', 'Jyoti', 'Rohan'],
    };
    const pool = names[demographics.gender] || names['Other'];
    return pool[Math.floor(Math.random() * pool.length)]!;
  }

  private determineLocation(regions: string[], cityTier: string): string {
    const locations: Record<string, string[]> = {
      metro: ['Mumbai', 'Delhi', 'Bangalore', 'Hyderabad', 'Chennai', 'Kolkata'],
      tier2: ['Pune', 'Ahmedabad', 'Jaipur', 'Lucknow', 'Kochi'],
      tier3: ['Mysore', 'Udaipur', 'Varanasi', 'Madurai'],
      rural: ['Rural District'],
    };
    const defaultPool = ['Mysore', 'Udaipur', 'Varanasi', 'Madurai'];
    const pool = locations[cityTier] ?? defaultPool;
    return pool[Math.floor(Math.random() * pool.length)] ?? 'Mysore';
  }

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

  private generateInterests(demographics: MultilingualDemographics): string[] {
    const baseInterests = ['Family', 'Shopping'];

    if (demographics.age < 35) {
      return [...baseInterests, 'Social media', 'Entertainment', 'Fitness'];
    }
    if (demographics.nccs.startsWith('A')) {
      return [...baseInterests, 'Travel', 'Investment', 'Premium brands'];
    }
    return [...baseInterests, 'Savings', 'Local events', 'Religious activities'];
  }

  private getPreferredChannels(demographics: MultilingualDemographics): string[] {
    if (demographics.cityTier === 'metro' && demographics.nccs.startsWith('A')) {
      return ['Amazon', 'Flipkart', 'Brand stores', 'Malls'];
    }
    if (demographics.cityTier === 'rural') {
      return ['Local shops', 'Weekly markets', 'Mobile van'];
    }
    return ['Flipkart', 'Local markets', 'Multi-brand stores'];
  }
}
