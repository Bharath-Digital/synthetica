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
    if (dpaForm.contactEmail && !isValidEmail(dpaForm.contactEmail)) {
      alert('Please enter a valid contact email address');
      return;
    }
    if (dpaForm.dpoEmail && !isValidEmail(dpaForm.dpoEmail)) {
      alert('Please enter a valid DPO email address');
      return;
    }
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
        <h1 className="text-3xl font-display font-semibold text-gradient">Consent Management</h1>
        <p className="text-[color:var(--color-text-secondary)] mt-2">
          DPDP Act compliant consent tracking and data management
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-[color:var(--color-border)] pb-0">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-5 py-3 font-medium text-sm transition-all duration-200 border-b-2 -mb-px ${
              activeTab === tab.id
                ? 'border-[color:var(--color-primary)] text-[color:var(--color-primary)] bg-[color:var(--color-primary-subtle)]/50'
                : 'border-transparent text-[color:var(--color-text-secondary)] hover:text-[color:var(--color-text-primary)] hover:bg-[color:var(--color-surface-hover)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Banner Settings Tab */}
      {activeTab === 'banner' && (
        <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-6 space-y-6">
          <h2 className="text-xl font-display font-semibold text-[color:var(--color-text-primary)]">Consent Banner Configuration</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-[color:var(--color-text-secondary)] mb-2">
                Banner Text (English)
              </label>
              <textarea
                value={bannerSettings.text}
                onChange={e => setBannerSettings(prev => ({ ...prev, text: e.target.value }))}
                className="input"
                rows={3}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[color:var(--color-text-secondary)] mb-2">
                Banner Text (Hindi / हिंदी)
              </label>
              <textarea
                value={bannerSettings.textHindi}
                onChange={e => setBannerSettings(prev => ({ ...prev, textHindi: e.target.value }))}
                className="input"
                rows={3}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[color:var(--color-text-secondary)] mb-2">
                Position
              </label>
              <select
                value={bannerSettings.position}
                onChange={e => setBannerSettings(prev => ({ ...prev, position: e.target.value as 'top' | 'bottom' }))}
                className="input"
              >
                <option value="bottom">Bottom</option>
                <option value="top">Top</option>
              </select>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-[color:var(--color-text-secondary)] mb-2">
                  Background
                </label>
                <input
                  type="color"
                  value={bannerSettings.bgColor}
                  onChange={e => setBannerSettings(prev => ({ ...prev, bgColor: e.target.value }))}
                  className="w-full h-12 rounded-lg cursor-pointer border border-[color:var(--color-border)]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[color:var(--color-text-secondary)] mb-2">
                  Text Color
                </label>
                <input
                  type="color"
                  value={bannerSettings.textColor}
                  onChange={e => setBannerSettings(prev => ({ ...prev, textColor: e.target.value }))}
                  className="w-full h-12 rounded-lg cursor-pointer border border-[color:var(--color-border)]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[color:var(--color-text-secondary)] mb-2">
                  Accent Color
                </label>
                <input
                  type="color"
                  value={bannerSettings.accentColor}
                  onChange={e => setBannerSettings(prev => ({ ...prev, accentColor: e.target.value }))}
                  className="w-full h-12 rounded-lg cursor-pointer border border-[color:var(--color-border)]"
                />
              </div>
            </div>
          </div>

          {/* Preview */}
          <div>
            <h3 className="text-lg font-display font-medium text-[color:var(--color-text-primary)] mb-4">Preview</h3>
            <div
              className="rounded-xl p-5 flex flex-col md:flex-row items-center justify-between gap-4"
              style={{ backgroundColor: bannerSettings.bgColor, color: bannerSettings.textColor }}
            >
              <div className="text-sm">
                <p>{bannerSettings.text}</p>
                <p className="mt-1 opacity-80">{bannerSettings.textHindi}</p>
              </div>
              <div className="flex gap-3 flex-shrink-0">
                <button
                  className="px-4 py-2 rounded-lg text-sm font-medium border transition-opacity hover:opacity-80"
                  style={{ borderColor: bannerSettings.accentColor, color: bannerSettings.accentColor }}
                >
                  Manage Preferences
                </button>
                <button
                  className="px-4 py-2 rounded-lg text-sm font-medium transition-opacity hover:opacity-90"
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
        <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-6">
          <h2 className="text-xl font-display font-semibold text-[color:var(--color-text-primary)] mb-6">Consent Audit Log</h2>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-[color:var(--color-border)]">
                  <th className="text-left py-3 px-4 text-[color:var(--color-text-secondary)] font-medium text-sm">User ID</th>
                  <th className="text-left py-3 px-4 text-[color:var(--color-text-secondary)] font-medium text-sm">Consent Type</th>
                  <th className="text-left py-3 px-4 text-[color:var(--color-text-secondary)] font-medium text-sm">Granted At</th>
                  <th className="text-left py-3 px-4 text-[color:var(--color-text-secondary)] font-medium text-sm">Withdrawn At</th>
                  <th className="text-left py-3 px-4 text-[color:var(--color-text-secondary)] font-medium text-sm">IP Country</th>
                  <th className="text-left py-3 px-4 text-[color:var(--color-text-secondary)] font-medium text-sm">Status</th>
                </tr>
              </thead>
              <tbody>
                {consentLogs.map(log => (
                  <tr key={log.id} className="border-b border-[color:var(--color-border-subtle)] hover:bg-[color:var(--color-surface-hover)] transition-colors duration-150">
                    <td className="py-3 px-4 font-mono text-sm text-[color:var(--color-text-primary)]">{log.userId}</td>
                    <td className="py-3 px-4">
                      <span className="badge badge-primary">
                        {log.consentType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[color:var(--color-text-secondary)] text-sm">{formatDate(log.grantedAt)}</td>
                    <td className="py-3 px-4 text-[color:var(--color-text-secondary)] text-sm">
                      {log.withdrawnAt ? formatDate(log.withdrawnAt) : '-'}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-1 bg-[color:var(--color-accent-subtle)] text-[color:var(--color-accent)] rounded text-xs font-medium">
                        {log.ipCountry}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {log.withdrawnAt ? (
                        <span className="badge badge-error">Withdrawn</span>
                      ) : (
                        <span className="badge badge-success">Active</span>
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
        <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-6 space-y-6">
          <div>
            <h2 className="text-xl font-display font-semibold text-[color:var(--color-text-primary)]">Data Processing Agreement Generator</h2>
            <p className="text-[color:var(--color-text-secondary)] mt-1">
              Generate a DPDP Act compliant Data Processing Agreement document.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-[color:var(--color-text-secondary)] mb-2">
                Organization Name *
              </label>
              <input
                type="text"
                value={dpaForm.organizationName}
                onChange={e => setDpaForm(prev => ({ ...prev, organizationName: e.target.value }))}
                className="input"
                placeholder="Acme India Pvt. Ltd."
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[color:var(--color-text-secondary)] mb-2">
                Registered Address *
              </label>
              <input
                type="text"
                value={dpaForm.registeredAddress}
                onChange={e => setDpaForm(prev => ({ ...prev, registeredAddress: e.target.value }))}
                className="input"
                placeholder="123 Tech Park, Bengaluru, Karnataka 560001"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[color:var(--color-text-secondary)] mb-2">
                Contact Email *
              </label>
              <input
                type="email"
                value={dpaForm.contactEmail}
                onChange={e => setDpaForm(prev => ({ ...prev, contactEmail: e.target.value }))}
                className="input"
                placeholder="legal@company.com"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[color:var(--color-text-secondary)] mb-2">
                Data Protection Officer Name
              </label>
              <input
                type="text"
                value={dpaForm.dpoName}
                onChange={e => setDpaForm(prev => ({ ...prev, dpoName: e.target.value }))}
                className="input"
                placeholder="Priya Sharma"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[color:var(--color-text-secondary)] mb-2">
                DPO Email
              </label>
              <input
                type="email"
                value={dpaForm.dpoEmail}
                onChange={e => setDpaForm(prev => ({ ...prev, dpoEmail: e.target.value }))}
                className="input"
                placeholder="dpo@company.com"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[color:var(--color-text-secondary)] mb-2">
                Data Retention Period (months)
              </label>
              <select
                value={dpaForm.retentionPeriod}
                onChange={e => setDpaForm(prev => ({ ...prev, retentionPeriod: e.target.value }))}
                className="input"
              >
                <option value="6">6 months</option>
                <option value="12">12 months</option>
                <option value="24">24 months</option>
                <option value="36">36 months</option>
                <option value="60">60 months</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-[color:var(--color-text-secondary)] mb-2">
                Categories of Personal Data Processed
              </label>
              <textarea
                value={dpaForm.dataCategories}
                onChange={e => setDpaForm(prev => ({ ...prev, dataCategories: e.target.value }))}
                className="input"
                rows={3}
                placeholder="Name, email, phone number, demographic information, purchase history..."
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-[color:var(--color-text-secondary)] mb-2">
                Third-Party Data Processors
              </label>
              <textarea
                value={dpaForm.thirdParties}
                onChange={e => setDpaForm(prev => ({ ...prev, thirdParties: e.target.value }))}
                className="input"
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
        <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-6">
          <div className="mb-6">
            <h2 className="text-xl font-display font-semibold text-[color:var(--color-text-primary)]">Data Deletion Requests</h2>
            <p className="text-[color:var(--color-text-secondary)] mt-1">
              Manage user requests for data erasure under the Right to Erasure provision.
            </p>
          </div>

          <div className="space-y-4">
            {deletionRequests.map(req => (
              <div
                key={req.id}
                className="p-5 bg-[color:var(--color-surface-2)] rounded-xl border border-[color:var(--color-border-subtle)] flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-[color:var(--color-border)] transition-colors duration-200"
              >
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <span className="font-mono text-sm text-[color:var(--color-text-primary)]">{req.userId}</span>
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                        req.status === 'pending' ? 'bg-[color:var(--color-warning-subtle)] text-[color:var(--color-warning)]' :
                        req.status === 'approved' ? 'bg-[color:var(--color-secondary)]/10 text-[color:var(--color-secondary)]' :
                        req.status === 'executed' ? 'bg-[color:var(--color-success-subtle)] text-[color:var(--color-success)]' :
                        'bg-[color:var(--color-error-subtle)] text-[color:var(--color-error)]'
                      }`}
                    >
                      {req.status.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-[color:var(--color-text-secondary)] text-sm">
                    <span ref={(el) => { if (el) el.textContent = req.email; }} />
                  </p>
                  <p className="text-[color:var(--color-text-muted)] text-xs mt-1">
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
                        className="px-4 py-2 bg-[color:var(--color-secondary)]/10 text-[color:var(--color-secondary)] rounded-lg hover:bg-[color:var(--color-secondary)]/20 transition-colors duration-200 text-sm font-medium"
                      >
                        Approve
                      </button>
                      <button className="px-4 py-2 bg-[color:var(--color-error-subtle)] text-[color:var(--color-error)] rounded-lg hover:bg-[color:var(--color-error-subtle)]/80 transition-colors duration-200 text-sm font-medium">
                        Reject
                      </button>
                    </>
                  )}
                  {req.status === 'approved' && (
                    <button
                      onClick={() => handleExecuteDeletion(req.id)}
                      className="px-4 py-2 bg-[color:var(--color-success-subtle)] text-[color:var(--color-success)] rounded-lg hover:bg-[color:var(--color-success-subtle)]/80 transition-colors duration-200 text-sm font-medium"
                    >
                      Execute Deletion
                    </button>
                  )}
                  {req.status === 'executed' && (
                    <button className="px-4 py-2 bg-[color:var(--color-surface-hover)] text-[color:var(--color-text-secondary)] rounded-lg hover:bg-[color:var(--color-surface-3)] transition-colors duration-200 text-sm font-medium">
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
        <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-display font-semibold text-[color:var(--color-text-primary)]">DPDP Compliance Score</h2>
              <p className="text-[color:var(--color-text-secondary)] mt-1">
                Digital Personal Data Protection Act 2023 compliance checklist
              </p>
            </div>
            <div className="text-center">
              <div
                className={`text-4xl font-display font-bold ${
                  complianceScore >= 80 ? 'text-[color:var(--color-success)]' :
                  complianceScore >= 50 ? 'text-[color:var(--color-warning)]' : 'text-[color:var(--color-error)]'
                }`}
              >
                {complianceScore}%
              </div>
              <p className="text-[color:var(--color-text-muted)] text-sm">Compliance</p>
            </div>
          </div>

          <div className="space-y-3">
            {dpdpRequirements.map(req => (
              <div
                key={req.id}
                className="p-4 bg-[color:var(--color-surface-2)] rounded-xl border border-[color:var(--color-border-subtle)] flex items-center justify-between hover:border-[color:var(--color-border)] transition-colors duration-200"
              >
                <div className="flex-1">
                  <h3 className="font-medium text-[color:var(--color-text-primary)]">{req.requirement}</h3>
                  <p className="text-[color:var(--color-text-secondary)] text-sm mt-1">{req.description}</p>
                </div>
                <div className="ml-4">
                  {req.status === 'pass' && (
                    <span className="flex items-center gap-2 px-3 py-1.5 bg-[color:var(--color-success-subtle)] text-[color:var(--color-success)] rounded-full text-sm font-medium">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      Pass
                    </span>
                  )}
                  {req.status === 'partial' && (
                    <span className="flex items-center gap-2 px-3 py-1.5 bg-[color:var(--color-warning-subtle)] text-[color:var(--color-warning)] rounded-full text-sm font-medium">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                      Partial
                    </span>
                  )}
                  {req.status === 'fail' && (
                    <span className="flex items-center gap-2 px-3 py-1.5 bg-[color:var(--color-error-subtle)] text-[color:var(--color-error)] rounded-full text-sm font-medium">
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

          <div className="p-5 bg-[color:var(--color-primary-subtle)] border border-[color:var(--color-primary)]/20 rounded-xl">
            <h3 className="font-display font-medium text-[color:var(--color-primary)] mb-3">Recommended Actions</h3>
            <ul className="text-[color:var(--color-text-secondary)] text-sm space-y-2">
              {dpdpRequirements.filter(r => r.status !== 'pass').map(req => (
                <li key={req.id} className="flex items-start gap-2">
                  <span className="text-[color:var(--color-primary)] mt-0.5">•</span>
                  <span><strong className="text-[color:var(--color-text-primary)]">{req.requirement}:</strong> {req.description}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
