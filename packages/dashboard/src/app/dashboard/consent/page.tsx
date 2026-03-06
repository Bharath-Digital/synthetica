'use client';

import { useState } from 'react';

// Types
interface ConsentLog {
  id: string;
  userId: string;
  consentType: 'cookie' | 'analytics' | 'marketing' | 'data_processing';
  grantedAt: string;
  withdrawnAt: string | null;
  ipCountry: string;
}

interface DeletionRequest {
  id: string;
  userId: string;
  email: string;
  requestedAt: string;
  status: 'pending' | 'approved' | 'executed' | 'rejected';
  executedAt: string | null;
  executedBy: string | null;
}

interface DPDPRequirement {
  id: string;
  requirement: string;
  description: string;
  status: 'pass' | 'fail' | 'partial';
}

// Mock data
const mockConsentLogs: ConsentLog[] = [
  { id: '1', userId: 'usr_001', consentType: 'cookie', grantedAt: '2024-03-01T10:30:00Z', withdrawnAt: null, ipCountry: 'IN' },
  { id: '2', userId: 'usr_002', consentType: 'analytics', grantedAt: '2024-03-02T14:15:00Z', withdrawnAt: '2024-03-05T09:00:00Z', ipCountry: 'IN' },
  { id: '3', userId: 'usr_003', consentType: 'marketing', grantedAt: '2024-03-03T08:45:00Z', withdrawnAt: null, ipCountry: 'US' },
  { id: '4', userId: 'usr_004', consentType: 'data_processing', grantedAt: '2024-03-04T16:20:00Z', withdrawnAt: null, ipCountry: 'IN' },
  { id: '5', userId: 'usr_005', consentType: 'cookie', grantedAt: '2024-03-05T11:00:00Z', withdrawnAt: null, ipCountry: 'GB' },
];

const mockDeletionRequests: DeletionRequest[] = [
  { id: '1', userId: 'usr_010', email: 'user10@example.com', requestedAt: '2024-03-01T10:00:00Z', status: 'pending', executedAt: null, executedBy: null },
  { id: '2', userId: 'usr_011', email: 'user11@example.com', requestedAt: '2024-02-28T15:30:00Z', status: 'approved', executedAt: null, executedBy: null },
  { id: '3', userId: 'usr_012', email: 'user12@example.com', requestedAt: '2024-02-25T09:00:00Z', status: 'executed', executedAt: '2024-02-27T14:00:00Z', executedBy: 'admin@synthetica.ai' },
];

const dpdpRequirements: DPDPRequirement[] = [
  { id: '1', requirement: 'Consent Collection', description: 'Collect explicit consent before processing personal data', status: 'pass' },
  { id: '2', requirement: 'Purpose Limitation', description: 'Process data only for stated purposes', status: 'pass' },
  { id: '3', requirement: 'Data Minimization', description: 'Collect only necessary personal data', status: 'partial' },
  { id: '4', requirement: 'Right to Erasure', description: 'Allow users to request data deletion', status: 'pass' },
  { id: '5', requirement: 'Right to Access', description: 'Provide users access to their data', status: 'pass' },
  { id: '6', requirement: 'Data Breach Notification', description: 'Notify DPBI within 72 hours of breach', status: 'fail' },
  { id: '7', requirement: 'Data Localization', description: 'Store sensitive data within India', status: 'partial' },
  { id: '8', requirement: 'Consent Withdrawal', description: 'Allow easy withdrawal of consent', status: 'pass' },
  { id: '9', requirement: 'Grievance Redressal', description: 'Establish grievance redressal mechanism', status: 'pass' },
  { id: '10', requirement: 'Data Fiduciary Registration', description: 'Register as significant data fiduciary if applicable', status: 'fail' },
];

type TabType = 'banner' | 'logs' | 'dpa' | 'deletion' | 'compliance';

export default function ConsentPage() {
  const [activeTab, setActiveTab] = useState<TabType>('banner');
  const [consentLogs] = useState<ConsentLog[]>(mockConsentLogs);
  const [deletionRequests, setDeletionRequests] = useState<DeletionRequest[]>(mockDeletionRequests);

  // Banner settings state
  const [bannerSettings, setBannerSettings] = useState({
    text: 'We use cookies to enhance your experience. By continuing, you agree to our use of cookies.',
    textHindi: 'हम आपके अनुभव को बेहतर बनाने के लिए कुकीज़ का उपयोग करते हैं।',
    position: 'bottom' as 'top' | 'bottom',
    bgColor: '#1a1a2e',
    textColor: '#ffffff',
    accentColor: '#a855f7',
  });

  // DPA Generator state
  const [dpaForm, setDpaForm] = useState({
    organizationName: '',
    registeredAddress: '',
    contactEmail: '',
    dpoName: '',
    dpoEmail: '',
    dataCategories: '',
    retentionPeriod: '24',
    thirdParties: '',
  });

  const tabs: { id: TabType; label: string }[] = [
    { id: 'banner', label: 'Banner Settings' },
    { id: 'logs', label: 'Consent Log' },
    { id: 'dpa', label: 'DPA Generator' },
    { id: 'deletion', label: 'Deletion Requests' },
    { id: 'compliance', label: 'Compliance Score' },
  ];

  const handleApproveDeletion = (id: string) => {
    setDeletionRequests(prev =>
      prev.map(req => req.id === id && req.status === 'pending' ? { ...req, status: 'approved' as const } : req)
    );
  };

  const handleExecuteDeletion = (id: string) => {
    setDeletionRequests(prev =>
      prev.map(req => req.id === id && req.status === 'approved' ? {
        ...req,
        status: 'executed' as const,
        executedAt: new Date().toISOString(),
        executedBy: 'current-admin@synthetica.ai',
      } : req)
    );
  };

  const isValidEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const handleGenerateDPA = () => {
    // Validate email fields
    if (dpaForm.contactEmail && !isValidEmail(dpaForm.contactEmail)) {
      alert('Please enter a valid contact email address');
      return;
    }
    if (dpaForm.dpoEmail && !isValidEmail(dpaForm.dpoEmail)) {
      alert('Please enter a valid DPO email address');
      return;
    }
    // In production, this would generate a PDF
    alert('DPA document generated! (Mock - would download PDF in production)');
  };

  const complianceScore = Math.round(
    (dpdpRequirements.filter(r => r.status === 'pass').length / dpdpRequirements.length) * 100
  );

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold gradient-text">Consent Management</h1>
        <p className="text-text-secondary mt-2">
          DPDP Act compliant consent tracking and data management
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-border pb-2">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-t-lg font-medium transition-colors ${
              activeTab === tab.id
                ? 'bg-primary/10 text-primary border-b-2 border-primary'
                : 'text-text-secondary hover:text-text-primary hover:bg-card-hover'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Banner Settings Tab */}
      {activeTab === 'banner' && (
        <div className="card space-y-6">
          <h2 className="text-xl font-semibold">Consent Banner Configuration</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-2">
                Banner Text (English)
              </label>
              <textarea
                value={bannerSettings.text}
                onChange={e => setBannerSettings(prev => ({ ...prev, text: e.target.value }))}
                className="w-full px-4 py-3 bg-background border border-border rounded-lg focus:border-primary focus:ring-1 focus:ring-primary text-text-primary"
                rows={3}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-text-secondary mb-2">
                Banner Text (Hindi / हिंदी)
              </label>
              <textarea
                value={bannerSettings.textHindi}
                onChange={e => setBannerSettings(prev => ({ ...prev, textHindi: e.target.value }))}
                className="w-full px-4 py-3 bg-background border border-border rounded-lg focus:border-primary focus:ring-1 focus:ring-primary text-text-primary"
                rows={3}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-text-secondary mb-2">
                Position
              </label>
              <select
                value={bannerSettings.position}
                onChange={e => setBannerSettings(prev => ({ ...prev, position: e.target.value as 'top' | 'bottom' }))}
                className="w-full px-4 py-3 bg-background border border-border rounded-lg focus:border-primary focus:ring-1 focus:ring-primary text-text-primary"
              >
                <option value="bottom">Bottom</option>
                <option value="top">Top</option>
              </select>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-2">
                  Background
                </label>
                <input
                  type="color"
                  value={bannerSettings.bgColor}
                  onChange={e => setBannerSettings(prev => ({ ...prev, bgColor: e.target.value }))}
                  className="w-full h-12 rounded-lg cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-2">
                  Text Color
                </label>
                <input
                  type="color"
                  value={bannerSettings.textColor}
                  onChange={e => setBannerSettings(prev => ({ ...prev, textColor: e.target.value }))}
                  className="w-full h-12 rounded-lg cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-2">
                  Accent Color
                </label>
                <input
                  type="color"
                  value={bannerSettings.accentColor}
                  onChange={e => setBannerSettings(prev => ({ ...prev, accentColor: e.target.value }))}
                  className="w-full h-12 rounded-lg cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* Preview */}
          <div>
            <h3 className="text-lg font-medium mb-4">Preview</h3>
            <div
              className="rounded-lg p-4 flex flex-col md:flex-row items-center justify-between gap-4"
              style={{ backgroundColor: bannerSettings.bgColor, color: bannerSettings.textColor }}
            >
              <div className="text-sm">
                <p>{bannerSettings.text}</p>
                <p className="mt-1 opacity-80">{bannerSettings.textHindi}</p>
              </div>
              <div className="flex gap-2 flex-shrink-0">
                <button
                  className="px-4 py-2 rounded-lg text-sm font-medium border"
                  style={{ borderColor: bannerSettings.accentColor, color: bannerSettings.accentColor }}
                >
                  Manage Preferences
                </button>
                <button
                  className="px-4 py-2 rounded-lg text-sm font-medium"
                  style={{ backgroundColor: bannerSettings.accentColor, color: '#ffffff' }}
                >
                  Accept All
                </button>
              </div>
            </div>
          </div>

          <button className="btn btn-primary">Save Banner Settings</button>
        </div>
      )}

      {/* Consent Log Tab */}
      {activeTab === 'logs' && (
        <div className="card">
          <h2 className="text-xl font-semibold mb-4">Consent Audit Log</h2>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-3 px-4 text-text-secondary font-medium">User ID</th>
                  <th className="text-left py-3 px-4 text-text-secondary font-medium">Consent Type</th>
                  <th className="text-left py-3 px-4 text-text-secondary font-medium">Granted At</th>
                  <th className="text-left py-3 px-4 text-text-secondary font-medium">Withdrawn At</th>
                  <th className="text-left py-3 px-4 text-text-secondary font-medium">IP Country</th>
                  <th className="text-left py-3 px-4 text-text-secondary font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {consentLogs.map(log => (
                  <tr key={log.id} className="border-b border-border/50 hover:bg-card-hover">
                    <td className="py-3 px-4 font-mono text-sm">{log.userId}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-1 bg-primary/10 text-primary rounded text-sm">
                        {log.consentType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-text-secondary text-sm">{formatDate(log.grantedAt)}</td>
                    <td className="py-3 px-4 text-text-secondary text-sm">
                      {log.withdrawnAt ? formatDate(log.withdrawnAt) : '-'}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-1 bg-accent/10 text-accent rounded text-sm">
                        {log.ipCountry}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {log.withdrawnAt ? (
                        <span className="px-2 py-1 bg-red-500/10 text-red-400 rounded text-sm">Withdrawn</span>
                      ) : (
                        <span className="px-2 py-1 bg-emerald-500/10 text-emerald-400 rounded text-sm">Active</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DPA Generator Tab */}
      {activeTab === 'dpa' && (
        <div className="card space-y-6">
          <h2 className="text-xl font-semibold">Data Processing Agreement Generator</h2>
          <p className="text-text-secondary">
            Generate a DPDP Act compliant Data Processing Agreement document.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-2">
                Organization Name *
              </label>
              <input
                type="text"
                value={dpaForm.organizationName}
                onChange={e => setDpaForm(prev => ({ ...prev, organizationName: e.target.value }))}
                className="w-full px-4 py-3 bg-background border border-border rounded-lg focus:border-primary focus:ring-1 focus:ring-primary text-text-primary"
                placeholder="Acme India Pvt. Ltd."
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-text-secondary mb-2">
                Registered Address *
              </label>
              <input
                type="text"
                value={dpaForm.registeredAddress}
                onChange={e => setDpaForm(prev => ({ ...prev, registeredAddress: e.target.value }))}
                className="w-full px-4 py-3 bg-background border border-border rounded-lg focus:border-primary focus:ring-1 focus:ring-primary text-text-primary"
                placeholder="123 Tech Park, Bengaluru, Karnataka 560001"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-text-secondary mb-2">
                Contact Email *
              </label>
              <input
                type="email"
                value={dpaForm.contactEmail}
                onChange={e => setDpaForm(prev => ({ ...prev, contactEmail: e.target.value }))}
                className="w-full px-4 py-3 bg-background border border-border rounded-lg focus:border-primary focus:ring-1 focus:ring-primary text-text-primary"
                placeholder="legal@company.com"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-text-secondary mb-2">
                Data Protection Officer Name
              </label>
              <input
                type="text"
                value={dpaForm.dpoName}
                onChange={e => setDpaForm(prev => ({ ...prev, dpoName: e.target.value }))}
                className="w-full px-4 py-3 bg-background border border-border rounded-lg focus:border-primary focus:ring-1 focus:ring-primary text-text-primary"
                placeholder="Priya Sharma"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-text-secondary mb-2">
                DPO Email
              </label>
              <input
                type="email"
                value={dpaForm.dpoEmail}
                onChange={e => setDpaForm(prev => ({ ...prev, dpoEmail: e.target.value }))}
                className="w-full px-4 py-3 bg-background border border-border rounded-lg focus:border-primary focus:ring-1 focus:ring-primary text-text-primary"
                placeholder="dpo@company.com"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-text-secondary mb-2">
                Data Retention Period (months)
              </label>
              <select
                value={dpaForm.retentionPeriod}
                onChange={e => setDpaForm(prev => ({ ...prev, retentionPeriod: e.target.value }))}
                className="w-full px-4 py-3 bg-background border border-border rounded-lg focus:border-primary focus:ring-1 focus:ring-primary text-text-primary"
              >
                <option value="6">6 months</option>
                <option value="12">12 months</option>
                <option value="24">24 months</option>
                <option value="36">36 months</option>
                <option value="60">60 months</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-text-secondary mb-2">
                Categories of Personal Data Processed
              </label>
              <textarea
                value={dpaForm.dataCategories}
                onChange={e => setDpaForm(prev => ({ ...prev, dataCategories: e.target.value }))}
                className="w-full px-4 py-3 bg-background border border-border rounded-lg focus:border-primary focus:ring-1 focus:ring-primary text-text-primary"
                rows={3}
                placeholder="Name, email, phone number, demographic information, purchase history..."
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-text-secondary mb-2">
                Third-Party Data Processors
              </label>
              <textarea
                value={dpaForm.thirdParties}
                onChange={e => setDpaForm(prev => ({ ...prev, thirdParties: e.target.value }))}
                className="w-full px-4 py-3 bg-background border border-border rounded-lg focus:border-primary focus:ring-1 focus:ring-primary text-text-primary"
                rows={3}
                placeholder="List any third-party services that process user data (e.g., Stripe, AWS, Google Analytics)..."
              />
            </div>
          </div>

          <div className="flex gap-4">
            <button onClick={handleGenerateDPA} className="btn btn-primary">
              Generate DPA Document
            </button>
            <button className="btn btn-secondary">
              Preview Document
            </button>
          </div>
        </div>
      )}

      {/* Deletion Requests Tab */}
      {activeTab === 'deletion' && (
        <div className="card">
          <h2 className="text-xl font-semibold mb-4">Data Deletion Requests</h2>
          <p className="text-text-secondary mb-6">
            Manage user requests for data erasure under the Right to Erasure provision.
          </p>

          <div className="space-y-4">
            {deletionRequests.map(req => (
              <div
                key={req.id}
                className="p-4 bg-background rounded-lg border border-border flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <span className="font-mono text-sm">{req.userId}</span>
                    <span
                      className={`px-2 py-1 rounded text-xs font-medium ${
                        req.status === 'pending' ? 'bg-amber-500/10 text-amber-400' :
                        req.status === 'approved' ? 'bg-blue-500/10 text-blue-400' :
                        req.status === 'executed' ? 'bg-emerald-500/10 text-emerald-400' :
                        'bg-red-500/10 text-red-400'
                      }`}
                    >
                      {req.status.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-text-secondary text-sm">
                    <span ref={(el) => { if (el) el.textContent = req.email; }} />
                  </p>
                  <p className="text-text-muted text-xs mt-1">
                    Requested: {formatDate(req.requestedAt)}
                    {req.executedAt && ` • Executed: ${formatDate(req.executedAt)}`}
                    {req.executedBy && ` by ${req.executedBy}`}
                  </p>
                </div>
                <div className="flex gap-2">
                  {req.status === 'pending' && (
                    <>
                      <button
                        onClick={() => handleApproveDeletion(req.id)}
                        className="px-4 py-2 bg-blue-500/10 text-blue-400 rounded-lg hover:bg-blue-500/20 transition-colors text-sm font-medium"
                      >
                        Approve
                      </button>
                      <button className="px-4 py-2 bg-red-500/10 text-red-400 rounded-lg hover:bg-red-500/20 transition-colors text-sm font-medium">
                        Reject
                      </button>
                    </>
                  )}
                  {req.status === 'approved' && (
                    <button
                      onClick={() => handleExecuteDeletion(req.id)}
                      className="px-4 py-2 bg-emerald-500/10 text-emerald-400 rounded-lg hover:bg-emerald-500/20 transition-colors text-sm font-medium"
                    >
                      Execute Deletion
                    </button>
                  )}
                  {req.status === 'executed' && (
                    <button className="px-4 py-2 bg-card-hover text-text-secondary rounded-lg text-sm font-medium">
                      View Audit Log
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Compliance Score Tab */}
      {activeTab === 'compliance' && (
        <div className="card space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold">DPDP Compliance Score</h2>
              <p className="text-text-secondary mt-1">
                Digital Personal Data Protection Act 2023 compliance checklist
              </p>
            </div>
            <div className="text-center">
              <div
                className={`text-4xl font-bold ${
                  complianceScore >= 80 ? 'text-emerald-400' :
                  complianceScore >= 50 ? 'text-amber-400' : 'text-red-400'
                }`}
              >
                {complianceScore}%
              </div>
              <p className="text-text-muted text-sm">Compliance</p>
            </div>
          </div>

          <div className="space-y-3">
            {dpdpRequirements.map(req => (
              <div
                key={req.id}
                className="p-4 bg-background rounded-lg border border-border flex items-center justify-between"
              >
                <div className="flex-1">
                  <h3 className="font-medium">{req.requirement}</h3>
                  <p className="text-text-secondary text-sm mt-1">{req.description}</p>
                </div>
                <div className="ml-4">
                  {req.status === 'pass' && (
                    <span className="flex items-center gap-2 px-3 py-1 bg-emerald-500/10 text-emerald-400 rounded-full text-sm">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      Pass
                    </span>
                  )}
                  {req.status === 'partial' && (
                    <span className="flex items-center gap-2 px-3 py-1 bg-amber-500/10 text-amber-400 rounded-full text-sm">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                      Partial
                    </span>
                  )}
                  {req.status === 'fail' && (
                    <span className="flex items-center gap-2 px-3 py-1 bg-red-500/10 text-red-400 rounded-full text-sm">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                      Fail
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="p-4 bg-primary/5 border border-primary/20 rounded-lg">
            <h3 className="font-medium text-primary mb-2">Recommended Actions</h3>
            <ul className="text-text-secondary text-sm space-y-2">
              {dpdpRequirements.filter(r => r.status !== 'pass').map(req => (
                <li key={req.id} className="flex items-start gap-2">
                  <span className="text-primary">•</span>
                  <span>{req.requirement}: {req.description}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
