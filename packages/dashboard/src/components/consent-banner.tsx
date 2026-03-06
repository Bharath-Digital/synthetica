'use client';

import { useState, useEffect } from 'react';
import { logger } from '@/lib/logger';

interface ConsentPreferences {
  essential: boolean;
  analytics: boolean;
  marketing: boolean;
  dataProcessing: boolean;
}

interface ConsentBannerProps {
  position?: 'top' | 'bottom';
  onConsentChange?: (preferences: ConsentPreferences) => void;
}

const CONSENT_STORAGE_KEY = 'synthetica_consent';
const CONSENT_API_ENDPOINT = '/api/v1/consent';

export function ConsentBanner({ position = 'bottom', onConsentChange }: ConsentBannerProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  const [preferences, setPreferences] = useState<ConsentPreferences>({
    essential: true, // Always required
    analytics: false,
    marketing: false,
    dataProcessing: false,
  });

  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    // Check if consent was already given
    try {
      const storedConsent = localStorage.getItem(CONSENT_STORAGE_KEY);
      if (!storedConsent) {
        setIsVisible(true);
      } else {
        try {
          const parsed = JSON.parse(storedConsent);
          setPreferences(parsed);
        } catch {
          setIsVisible(true);
        }
      }
    } catch {
      // localStorage not available (private browsing, quota exceeded, etc.)
      setIsVisible(true);
    }
  }, []);

  const saveConsent = async (newPreferences: ConsentPreferences) => {
    setSaveError(null);

    // Save to localStorage
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(newPreferences));
    } catch {
      // localStorage not available - continue with API sync
    }

    // Send to API
    try {
      const response = await fetch(CONSENT_API_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          preferences: newPreferences,
          timestamp: new Date().toISOString(),
          userAgent: navigator.userAgent,
        }),
      });
      if (!response.ok) {
        throw new Error('Server returned an error');
      }
    } catch {
      // Show error to user but don't block - consent is still stored locally
      setSaveError('Failed to sync preferences to server. Your choices are saved locally.');
      logger.warn('Failed to sync consent to server');
    }

    onConsentChange?.(newPreferences);
    setIsVisible(false);
  };

  const handleAcceptAll = () => {
    const allAccepted: ConsentPreferences = {
      essential: true,
      analytics: true,
      marketing: true,
      dataProcessing: true,
    };
    setPreferences(allAccepted);
    saveConsent(allAccepted);
  };

  const handleRejectNonEssential = () => {
    const essentialOnly: ConsentPreferences = {
      essential: true,
      analytics: false,
      marketing: false,
      dataProcessing: false,
    };
    setPreferences(essentialOnly);
    saveConsent(essentialOnly);
  };

  const handleSavePreferences = () => {
    saveConsent(preferences);
    setShowPreferences(false);
  };

  const text = {
    en: {
      title: 'We Value Your Privacy',
      description: 'We use cookies and process your data to improve your experience, analyze site usage, and assist in our marketing efforts. Under the Digital Personal Data Protection Act 2023, we are committed to protecting your personal data.',
      acceptAll: 'Accept All',
      rejectNonEssential: 'Reject Non-Essential',
      managePreferences: 'Manage Preferences',
      savePreferences: 'Save Preferences',
      essential: 'Essential Cookies',
      essentialDesc: 'Required for the website to function. Cannot be disabled.',
      analytics: 'Analytics Cookies',
      analyticsDesc: 'Help us understand how visitors interact with our website.',
      marketing: 'Marketing Cookies',
      marketingDesc: 'Used to deliver relevant advertisements.',
      dataProcessing: 'Data Processing Consent',
      dataProcessingDesc: 'Allow processing of personal data for personalized services.',
      switchLang: 'हिंदी',
    },
    hi: {
      title: 'हम आपकी गोपनीयता को महत्व देते हैं',
      description: 'हम आपके अनुभव को बेहतर बनाने, साइट उपयोग का विश्लेषण करने और हमारे मार्केटिंग प्रयासों में सहायता के लिए कुकीज़ का उपयोग करते हैं। डिजिटल व्यक्तिगत डेटा संरक्षण अधिनियम 2023 के तहत, हम आपके व्यक्तिगत डेटा की सुरक्षा के लिए प्रतिबद्ध हैं।',
      acceptAll: 'सभी स्वीकार करें',
      rejectNonEssential: 'गैर-आवश्यक अस्वीकार करें',
      managePreferences: 'प्राथमिकताएं प्रबंधित करें',
      savePreferences: 'प्राथमिकताएं सहेजें',
      essential: 'आवश्यक कुकीज़',
      essentialDesc: 'वेबसाइट के कार्य करने के लिए आवश्यक। अक्षम नहीं किया जा सकता।',
      analytics: 'एनालिटिक्स कुकीज़',
      analyticsDesc: 'आगंतुक हमारी वेबसाइट के साथ कैसे इंटरैक्ट करते हैं, यह समझने में मदद करें।',
      marketing: 'मार्केटिंग कुकीज़',
      marketingDesc: 'प्रासंगिक विज्ञापन देने के लिए उपयोग किया जाता है।',
      dataProcessing: 'डेटा प्रोसेसिंग सहमति',
      dataProcessingDesc: 'व्यक्तिगत सेवाओं के लिए व्यक्तिगत डेटा की प्रोसेसिंग की अनुमति दें।',
      switchLang: 'English',
    },
  };

  const t = text[language];

  if (!isVisible) return null;

  return (
    <div
      className={`fixed left-0 right-0 z-50 ${position === 'top' ? 'top-0' : 'bottom-0'}`}
      role="dialog"
      aria-labelledby="consent-title"
      aria-modal="true"
    >
      <div className="bg-card border-t border-border shadow-2xl backdrop-blur-sm">
        <div className="max-w-7xl mx-auto p-4 md:p-6">
          {/* Main Banner */}
          {!showPreferences && (
            <div className="flex flex-col lg:flex-row items-start lg:items-center gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-4 mb-2">
                  <h2 id="consent-title" className="text-lg font-semibold text-text-primary">
                    {t.title}
                  </h2>
                  <button
                    onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
                    className="text-sm text-primary hover:text-primary-hover transition-colors"
                  >
                    {t.switchLang}
                  </button>
                </div>
                <p className="text-text-secondary text-sm leading-relaxed">
                  {t.description}
                </p>
              </div>
              <div className="flex flex-wrap gap-3 flex-shrink-0">
                <button
                  onClick={handleRejectNonEssential}
                  className="px-4 py-2 border border-border text-text-secondary rounded-lg hover:bg-card-hover transition-colors text-sm font-medium"
                >
                  {t.rejectNonEssential}
                </button>
                <button
                  onClick={() => setShowPreferences(true)}
                  className="px-4 py-2 border border-primary text-primary rounded-lg hover:bg-primary/10 transition-colors text-sm font-medium"
                >
                  {t.managePreferences}
                </button>
                <button
                  onClick={handleAcceptAll}
                  className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors text-sm font-medium"
                >
                  {t.acceptAll}
                </button>
              </div>
            </div>
          )}

          {/* Preferences Panel */}
          {showPreferences && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-text-primary">
                  {t.managePreferences}
                </h2>
                <button
                  onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
                  className="text-sm text-primary hover:text-primary-hover transition-colors"
                >
                  {t.switchLang}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Essential - Always On */}
                <div className="p-4 bg-background rounded-lg border border-border">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-text-primary">{t.essential}</span>
                    <span className="px-2 py-1 bg-emerald-500/10 text-emerald-400 rounded text-xs">
                      {language === 'en' ? 'Required' : 'आवश्यक'}
                    </span>
                  </div>
                  <p className="text-text-secondary text-sm">{t.essentialDesc}</p>
                </div>

                {/* Analytics */}
                <div className="p-4 bg-background rounded-lg border border-border">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-text-primary">{t.analytics}</span>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={preferences.analytics}
                        onChange={e => setPreferences(prev => ({ ...prev, analytics: e.target.checked }))}
                        className="sr-only peer"
                        aria-label="Toggle analytics cookies"
                      />
                      <div className="w-11 h-6 bg-border rounded-full peer peer-checked:bg-primary peer-focus:ring-2 peer-focus:ring-primary/50 transition-colors">
                        <div className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${preferences.analytics ? 'translate-x-5' : ''}`} />
                      </div>
                    </label>
                  </div>
                  <p className="text-text-secondary text-sm">{t.analyticsDesc}</p>
                </div>

                {/* Marketing */}
                <div className="p-4 bg-background rounded-lg border border-border">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-text-primary">{t.marketing}</span>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={preferences.marketing}
                        onChange={e => setPreferences(prev => ({ ...prev, marketing: e.target.checked }))}
                        className="sr-only peer"
                        aria-label="Toggle marketing cookies"
                      />
                      <div className="w-11 h-6 bg-border rounded-full peer peer-checked:bg-primary peer-focus:ring-2 peer-focus:ring-primary/50 transition-colors">
                        <div className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${preferences.marketing ? 'translate-x-5' : ''}`} />
                      </div>
                    </label>
                  </div>
                  <p className="text-text-secondary text-sm">{t.marketingDesc}</p>
                </div>

                {/* Data Processing */}
                <div className="p-4 bg-background rounded-lg border border-border">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-text-primary">{t.dataProcessing}</span>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={preferences.dataProcessing}
                        onChange={e => setPreferences(prev => ({ ...prev, dataProcessing: e.target.checked }))}
                        className="sr-only peer"
                        aria-label="Toggle data processing consent"
                      />
                      <div className="w-11 h-6 bg-border rounded-full peer peer-checked:bg-primary peer-focus:ring-2 peer-focus:ring-primary/50 transition-colors">
                        <div className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${preferences.dataProcessing ? 'translate-x-5' : ''}`} />
                      </div>
                    </label>
                  </div>
                  <p className="text-text-secondary text-sm">{t.dataProcessingDesc}</p>
                </div>
              </div>

              <div className="flex gap-3 justify-end">
                <button
                  onClick={() => setShowPreferences(false)}
                  className="px-4 py-2 border border-border text-text-secondary rounded-lg hover:bg-card-hover transition-colors text-sm font-medium"
                >
                  {language === 'en' ? 'Back' : 'वापस'}
                </button>
                <button
                  onClick={handleSavePreferences}
                  className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors text-sm font-medium"
                >
                  {t.savePreferences}
                </button>
              </div>

              {saveError && (
                <div className="mt-3 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
                  {saveError}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
