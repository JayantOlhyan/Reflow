'use client';

import React, { useState, useEffect } from 'react';
import {
  Key,
  Webhook,
  Code,
  Plus,
  Trash2,
  Copy,
  Check,
  Shield,
  Send,
  ExternalLink,
  BookOpen,
  Terminal,
  AlertCircle
} from 'lucide-react';
import { api } from '@/lib/api';

const ALL_SCOPES = [
  'CONTENT_READ', 'CONTENT_WRITE',
  'CLIP_READ', 'CLIP_WRITE',
  'CAROUSEL_READ', 'CAROUSEL_WRITE',
  'PUBLISH',
  'ANALYTICS_READ',
  'EXPERIMENT_READ', 'EXPERIMENT_WRITE',
  'AUTOMATION_READ', 'AUTOMATION_WRITE',
  'GOVERNANCE_READ', 'GOVERNANCE_WRITE',
  'WEBHOOK_READ', 'WEBHOOK_WRITE'
];

export default function DeveloperPortalPage() {
  const [activeTab, setActiveTab] = useState<'keys' | 'webhooks' | 'sdks'>('keys');
  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Key creation modal state
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [keyName, setKeyName] = useState('');
  const [selectedScopes, setSelectedScopes] = useState<string[]>(['CONTENT_READ', 'CONTENT_WRITE', 'PUBLISH']);
  const [rawKeyRevealed, setRawKeyRevealed] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  // Webhook creation state
  const [showWebhookModal, setShowWebhookModal] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [selectedWebhookEvents, setSelectedWebhookEvents] = useState<string[]>(['content.created', 'publication.succeeded']);
  const [webhookCreatedSecret, setWebhookCreatedSecret] = useState<string | null>(null);

  useEffect(() => {
    loadDeveloperData();
  }, []);

  async function loadDeveloperData() {
    setLoading(true);
    try {
      const keysRes = await api.getApiKeys();
      setApiKeys(keysRes || []);
      const webhooksRes = await api.getWebhooks();
      setWebhooks(webhooksRes || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateKey(e: React.FormEvent) {
    e.preventDefault();
    if (!keyName.trim()) return;
    try {
      const res = await api.createApiKey(keyName, selectedScopes);
      setRawKeyRevealed(res.raw_key);
      setShowKeyModal(false);
      setKeyName('');
      loadDeveloperData();
    } catch (err: any) {
      alert(err.message || 'Failed to create API key');
    }
  }

  async function handleRevokeKey(id: string) {
    if (!confirm('Are you sure you want to revoke this API key? Applications using it will immediately lose access.')) return;
    try {
      await api.revokeApiKey(id);
      loadDeveloperData();
    } catch (err: any) {
      alert(err.message || 'Failed to revoke API key');
    }
  }

  async function handleCreateWebhook(e: React.FormEvent) {
    e.preventDefault();
    if (!webhookUrl.trim()) return;
    try {
      const res = await api.createWebhook(webhookUrl, selectedWebhookEvents);
      setWebhookCreatedSecret(res.secret || null);
      setShowWebhookModal(false);
      setWebhookUrl('');
      loadDeveloperData();
    } catch (err: any) {
      alert(err.message || 'Failed to create webhook endpoint');
    }
  }

  async function handleTestWebhook(id: string) {
    try {
      const res = await api.testWebhook(id);
      alert(`Webhook ping delivered! HTTP Status: ${res.status_code || 200}`);
    } catch (err: any) {
      alert(`Webhook test failed: ${err.message}`);
    }
  }

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-paper p-6 rounded-panel border border-rule">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-ink tracking-tight">Developer Portal & Public API v1</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent-soft text-accent-ink border border-accent-border tabular-nums">
              REST v1.0
            </span>
          </div>
          <p className="text-sm text-muted mt-1">
            Programmatically integrate Reflow into your workflows, webhooks, and custom SaaS platforms.
          </p>
        </div>
      </div>

      <div className="space-y-6">

        {/* Top Banner */}
        <div className="bg-paper border border-rule rounded-panel p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-accent-soft text-accent-ink border border-accent-border tabular-nums">
                Public API v1.0.0
              </span>
              <span className="text-xs text-muted">OpenAPI Spec & Client SDKs Ready</span>
            </div>
            <h2 className="text-2xl font-bold text-ink mt-1">Reflow Developer Hub</h2>
            <p className="text-sm text-muted mt-1">
              Build custom integrations, automate content workflows with n8n, or manage publications programmatically using scoped API keys and webhooks.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <a
              href="/docs"
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2 bg-paper-2 hover:bg-paper-3 text-ink-2 rounded-control text-sm font-medium transition-colors duration-150 flex items-center gap-2 border border-rule"
            >
              <BookOpen className="w-4 h-4 text-accent" />
              OpenAPI Docs
              <ExternalLink className="w-3.5 h-3.5 text-muted" />
            </a>
          </div>
        </div>

        {/* Revealed Key Alert Banner */}
        {rawKeyRevealed && (
          <div className="bg-success-soft border border-success-border rounded-panel p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-success font-semibold text-sm">
                <Shield className="w-5 h-5" />
                API Key Generated — Copy Immediately!
              </div>
              <button type="button" onClick={() => setRawKeyRevealed(null)} className="text-xs text-muted hover:text-ink transition-colors duration-150">
                Dismiss
              </button>
            </div>
            <p className="text-xs text-ink-2">
              For security, this secret key will never be shown again. Store it securely in your application environment.
            </p>
            <div className="flex items-center gap-2 bg-paper border border-rule rounded-control p-3">
              <code className="text-sm font-mono text-success flex-1 break-all">{rawKeyRevealed}</code>
              <button
                type="button"
                onClick={() => copyToClipboard(rawKeyRevealed)}
                className="px-3 py-1.5 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink rounded-control text-xs font-semibold flex items-center gap-1.5 transition-colors duration-150"
              >
                {copiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey ? 'Copied' : 'Copy Key'}
              </button>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex border-b border-rule gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('keys')}
            className={`pb-3 text-sm font-medium flex items-center gap-2 border-b-2 transition-colors duration-150 tabular-nums ${
              activeTab === 'keys'
                ? 'border-accent text-accent'
                : 'border-transparent text-muted hover:text-ink-2'
            }`}
          >
            <Key className="w-4 h-4" />
            API Keys ({apiKeys.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('webhooks')}
            className={`pb-3 text-sm font-medium flex items-center gap-2 border-b-2 transition-colors duration-150 tabular-nums ${
              activeTab === 'webhooks'
                ? 'border-accent text-accent'
                : 'border-transparent text-muted hover:text-ink-2'
            }`}
          >
            <Webhook className="w-4 h-4" />
            Webhook Subscriptions ({webhooks.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sdks')}
            className={`pb-3 text-sm font-medium flex items-center gap-2 border-b-2 transition-colors duration-150 ${
              activeTab === 'sdks'
                ? 'border-accent text-accent'
                : 'border-transparent text-muted hover:text-ink-2'
            }`}
          >
            <Code className="w-4 h-4" />
            SDKs & Code Examples
          </button>
        </div>

        {/* Tab 1: API Keys */}
        {activeTab === 'keys' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-ink">Scoped API Keys</h2>
                <p className="text-xs text-muted">Generate Bearer tokens for external scripts, AI agents, or n8n nodes with precise scope permissions.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowKeyModal(true)}
                className="px-4 py-2 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink rounded-control text-sm font-semibold flex items-center gap-2 transition-colors duration-150"
              >
                <Plus className="w-4 h-4" />
                Create New API Key
              </button>
            </div>

            <div className="bg-paper border border-rule rounded-panel overflow-hidden">
              <table className="w-full text-left text-sm text-ink-2">
                <thead className="bg-paper-2 text-xs font-medium text-muted border-b border-rule">
                  <tr>
                    <th className="p-4">Key name</th>
                    <th className="p-4">Prefix</th>
                    <th className="p-4">Assigned scopes</th>
                    <th className="p-4">Last used</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {apiKeys.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-muted">
                        No API keys generated yet. Click &quot;Create New API Key&quot; to get started.
                      </td>
                    </tr>
                  ) : (
                    apiKeys.map((key) => {
                      let scopes: string[] = [];
                      try { scopes = JSON.parse(key.permissions_json || '[]'); } catch {}
                      return (
                        <tr key={key.id} className="hover:bg-paper-2 transition-colors duration-150">
                          <td className="p-4 font-medium text-ink flex items-center gap-2">
                            <Key className="w-4 h-4 text-accent" />
                            {key.name}
                          </td>
                          <td className="p-4">
                            <code className="px-2 py-0.5 bg-paper-2 text-accent-ink rounded-keycap font-mono text-xs border border-rule">
                              {key.prefix}...
                            </code>
                          </td>
                          <td className="p-4">
                            <div className="flex flex-wrap gap-1">
                              {scopes.slice(0, 4).map((s) => (
                                <span key={s} className="px-2 py-0.5 bg-paper-2 text-ink-2 text-[10px] font-mono rounded-keycap border border-rule">
                                  {s}
                                </span>
                              ))}
                              {scopes.length > 4 && (
                                <span className="px-1.5 py-0.5 bg-paper-2 text-muted text-[10px] rounded-keycap tabular-nums">
                                  +{scopes.length - 4} more
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-4 text-xs text-muted tabular-nums">
                            {key.last_used_at ? new Date(key.last_used_at).toLocaleDateString() : 'Never'}
                          </td>
                          <td className="p-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleRevokeKey(key.id)}
                              className="px-2.5 py-1 text-error hover:bg-error-soft border border-error-border rounded-control text-xs transition-colors duration-150 inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Revoke
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: Webhooks */}
        {activeTab === 'webhooks' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-ink">Outbound Webhooks</h2>
                <p className="text-xs text-muted">Receive real-time HTTPS callbacks with HMAC-SHA256 signatures when publications finish or jobs complete.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowWebhookModal(true)}
                className="px-4 py-2 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink rounded-control text-sm font-semibold flex items-center gap-2 transition-colors duration-150"
              >
                <Plus className="w-4 h-4" />
                Add Webhook Endpoint
              </button>
            </div>

            {webhookCreatedSecret && (
              <div className="bg-accent-soft border border-accent-border rounded-panel p-4 space-y-2">
                <div className="flex items-center justify-between text-accent-ink font-semibold text-sm">
                  <span>Webhook Signing Secret Created</span>
                  <button type="button" onClick={() => setWebhookCreatedSecret(null)} className="text-xs text-muted hover:text-ink transition-colors duration-150">Dismiss</button>
                </div>
                <p className="text-xs text-ink-2">Use this HMAC secret to verify signature headers (<code className="text-accent-ink">X-Reflow-Signature</code>):</p>
                <code className="block p-2 bg-paper font-mono text-xs text-accent rounded-control border border-rule">{webhookCreatedSecret}</code>
              </div>
            )}

            <div className="bg-paper border border-rule rounded-panel overflow-hidden">
              <table className="w-full text-left text-sm text-ink-2">
                <thead className="bg-paper-2 text-xs font-medium text-muted border-b border-rule">
                  <tr>
                    <th className="p-4">Endpoint URL</th>
                    <th className="p-4">Subscribed events</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {webhooks.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-8 text-center text-muted">
                        No webhook endpoints configured. Click &quot;Add Webhook Endpoint&quot; to subscribe to events.
                      </td>
                    </tr>
                  ) : (
                    webhooks.map((wh) => {
                      let events: string[] = [];
                      try { events = JSON.parse(wh.events_json || '[]'); } catch {}
                      return (
                        <tr key={wh.id} className="hover:bg-paper-2 transition-colors duration-150">
                          <td className="p-4 font-mono text-xs text-accent-ink flex items-center gap-2">
                            <Webhook className="w-4 h-4 text-muted" />
                            {wh.url}
                          </td>
                          <td className="p-4">
                            <div className="flex flex-wrap gap-1">
                              {events.map((e) => (
                                <span key={e} className="px-2 py-0.5 bg-paper-2 text-ink-2 text-[10px] font-mono rounded-keycap border border-rule">
                                  {e}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="p-4">
                            <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${
                              wh.enabled ? 'bg-success-soft text-success border-success-border' : 'bg-paper-2 text-muted border-rule'
                            }`}>
                              {wh.enabled ? 'Active' : 'Disabled'}
                            </span>
                          </td>
                          <td className="p-4 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => handleTestWebhook(wh.id)}
                              className="px-2.5 py-1 text-accent hover:bg-accent-soft border border-accent-border rounded-control text-xs transition-colors duration-150 inline-flex items-center gap-1"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Test Ping
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 3: SDKs & Code Snippets */}
        {activeTab === 'sdks' && (
          <div className="space-y-6">
            <h2 className="text-lg font-semibold text-ink">SDK Quickstarts & Code Examples</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Python SDK Box */}
              <div className="bg-paper border border-rule rounded-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-ink flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-accent" />
                    Python SDK (reflow-sdk)
                  </h3>
                  <span className="px-2 py-0.5 bg-paper-2 text-accent text-xs rounded-keycap font-mono tabular-nums border border-rule">v1.0.0</span>
                </div>
                <p className="text-xs text-muted">Install via pip and instantiate the ReflowClient with your API key.</p>
                <div className="bg-canvas p-3 rounded-control border border-rule font-mono text-xs text-ink-2 space-y-2 overflow-x-auto">
                  <div className="text-muted"># pip install reflow-sdk</div>
                  <div>from reflow import ReflowClient</div>
                  <br />
                  <div>client = ReflowClient(api_key=&quot;reflow_live_...&quot;)</div>
                  <div>content = client.content.create_text(title=&quot;AI Post&quot;, raw_text=&quot;Hello world&quot;)</div>
                  <div>job = client.clips.discover(content[&quot;id&quot;])</div>
                  <div>res = client.jobs.wait(job[&quot;job_id&quot;])</div>
                </div>
              </div>

              {/* TypeScript SDK Box */}
              <div className="bg-paper border border-rule rounded-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-ink flex items-center gap-2">
                    <Code className="w-4 h-4 text-info" />
                    TypeScript SDK (@reflow/sdk)
                  </h3>
                  <span className="px-2 py-0.5 bg-paper-2 text-info text-xs rounded-keycap font-mono tabular-nums border border-rule">v1.0.0</span>
                </div>
                <p className="text-xs text-muted">Install via npm/pnpm and interact with strongly typed endpoints.</p>
                <div className="bg-canvas p-3 rounded-control border border-rule font-mono text-xs text-ink-2 space-y-2 overflow-x-auto">
                  <div className="text-muted">// npm install @reflow/sdk</div>
                  <div>import &#123; ReflowClient &#125; from &apos;@reflow/sdk&apos;;</div>
                  <br />
                  <div>const client = new ReflowClient(&#123; apiKey: &apos;reflow_live_...&apos; &#125;);</div>
                  <div>const pub = await client.publications.create(&#123;</div>
                  <div>  content_id: &apos;cnt_123&apos;, platform: &apos;INSTAGRAM&apos;, post_type: &apos;REEL&apos;, caption: &apos;Reflow post&apos;</div>
                  <div>&#125;);</div>
                </div>
              </div>
            </div>

            {/* cURL & n8n Section */}
            <div className="bg-paper border border-rule rounded-card p-5 space-y-3">
              <h3 className="font-semibold text-ink flex items-center gap-2">
                <Terminal className="w-4 h-4 text-success" />
                cURL & n8n HTTP Request Node Example
              </h3>
              <div className="bg-canvas p-4 rounded-control border border-rule font-mono text-xs text-success overflow-x-auto">
                curl -X POST http://localhost:8000/api/v1/content/text \<br />
                &nbsp;&nbsp;-H &quot;Authorization: Bearer reflow_live_your_key_here&quot; \<br />
                &nbsp;&nbsp;-H &quot;Idempotency-Key: req_uniq_12345&quot; \<br />
                &nbsp;&nbsp;-F &quot;title=Automated Ingest&quot; \<br />
                &nbsp;&nbsp;-F &quot;raw_text=Ingested from n8n webhook workflow.&quot;
              </div>
            </div>
          </div>
        )}

      </div>

      {/* Modal: Create API Key */}
      {showKeyModal && (
        <div className="fixed inset-0 bg-canvas/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-paper border border-rule rounded-panel max-w-lg w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-ink flex items-center gap-2">
              <Key className="w-5 h-5 text-accent" />
              Generate Scoped API Key
            </h3>

            <form onSubmit={handleCreateKey} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-ink-2 mb-1">Key Name / Description</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. n8n Automation Worker, AI Agent Key"
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  className="w-full px-3 py-2 bg-paper-2 border border-rule rounded-control text-sm text-ink placeholder:text-muted focus:outline-none focus:border-accent-border"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-2 mb-2">Scope Permissions (Least Privilege)</label>
                <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 bg-paper-2 rounded-control border border-rule">
                  {ALL_SCOPES.map((s) => (
                    <label key={s} className="flex items-center gap-2 text-xs text-ink-2 cursor-pointer hover:text-ink">
                      <input
                        type="checkbox"
                        checked={selectedScopes.includes(s)}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedScopes([...selectedScopes, s]);
                          else setSelectedScopes(selectedScopes.filter((x) => x !== s));
                        }}
                        className="rounded border-rule text-accent focus:ring-0"
                      />
                      {s}
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowKeyModal(false)}
                  className="px-4 py-2 bg-paper-2 hover:bg-paper-3 text-ink-2 border border-rule text-xs font-medium rounded-control transition-colors duration-150"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold rounded-control transition-colors duration-150"
                >
                  Generate Key
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Webhook */}
      {showWebhookModal && (
        <div className="fixed inset-0 bg-canvas/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-paper border border-rule rounded-panel max-w-lg w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-ink flex items-center gap-2">
              <Webhook className="w-5 h-5 text-accent" />
              Subscribe Webhook Endpoint
            </h3>

            <form onSubmit={handleCreateWebhook} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-ink-2 mb-1">HTTPS Callback URL</label>
                <input
                  type="url"
                  required
                  placeholder="https://your-server.com/api/reflow-webhook"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  className="w-full px-3 py-2 bg-paper-2 border border-rule rounded-control text-sm text-ink placeholder:text-muted focus:outline-none focus:border-accent-border"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowWebhookModal(false)}
                  className="px-4 py-2 bg-paper-2 hover:bg-paper-3 text-ink-2 border border-rule text-xs font-medium rounded-control transition-colors duration-150"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold rounded-control transition-colors duration-150"
                >
                  Subscribe Endpoint
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
