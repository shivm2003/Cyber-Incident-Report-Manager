import React, { useState, useEffect, useRef } from 'react';
import { 
  Zap, Globe, Cpu, X, Copy, ExternalLink, Check, 
  ArrowLeft, RefreshCw, FileText, Download, ShieldAlert, Sparkles, 
  CheckCircle2, Bot, AlertTriangle
} from 'lucide-react';

const API_BASE = 'http://localhost:8000/api';

const AIImpactModeModal = ({ incident, onClose, onRunLocal, onReportGenerated }) => {
  const [mode, setMode] = useState('select'); // 'select' | 'online'
  const [autoPilotStatus, setAutoPilotStatus] = useState('idle'); // 'idle' | 'preparing' | 'opened' | 'streaming' | 'completed' | 'failed'
  const [currentStepText, setCurrentStepText] = useState('');
  const [prepareData, setPrepareData] = useState(null);
  const [copied, setCopied] = useState(false);
  const [rawResponse, setRawResponse] = useState('');
  const [importing, setImporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [showAdvancedManual, setShowAdvancedManual] = useState(false);

  const pollIntervalRef = useRef(null);

  // Clean up polling on unmount
  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, []);

  // Poll backend for completion from the Chrome extension bridge
  const startPollingStatus = (incidentId) => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);

    pollIntervalRef.current = setInterval(async () => {
      try {
        const res = await fetch(`${API_BASE}/incidents/${incidentId}/online-brief/status`);
        if (!res.ok) return;
        const session = await res.json();

        if (session.step) {
          setCurrentStepText(session.step);
        }

        if (session.status === 'completed' && session.report_id) {
          clearInterval(pollIntervalRef.current);
          setAutoPilotStatus('completed');
          setCurrentStepText('Threat Intelligence Brief generated and saved to local database!');

          // Fetch the completed report and transition
          const repRes = await fetch(`${API_BASE}/reports/${session.report_id}`);
          if (repRes.ok) {
            const report = await repRes.json();
            setTimeout(() => {
              if (onReportGenerated) onReportGenerated(report);
              onClose();
            }, 1200);
          }
        } else if (session.status === 'failed') {
          clearInterval(pollIntervalRef.current);
          setAutoPilotStatus('failed');
          setErrorMessage(session.error || 'Automation encountered an issue in browser');
        } else if (session.status === 'processing') {
          setAutoPilotStatus('streaming');
        }
      } catch (e) {
        console.error('Polling error:', e);
      }
    }, 1500);
  };

  // Automated 1-Click Launch
  const handleLaunchAutomatedOnline = async () => {
    setMode('online');
    setAutoPilotStatus('preparing');
    setErrorMessage('');
    setCurrentStepText('Analyzing breach and preparing master prompt...');

    try {
      // Step 1: Prepare the prompt
      const res = await fetch(`${API_BASE}/incidents/${incident.id}/online-brief/prepare`, {
        method: 'POST'
      });
      if (!res.ok) throw new Error('Failed to prepare incident prompt');
      const data = await res.json();
      setPrepareData(data);

      // Copy prompt to clipboard as a fallback
      if (data.prompt) {
        try { await navigator.clipboard.writeText(data.prompt); } catch (e) {}
      }

      // Step 2: Launch single automated Chrome browser for ChatGPT
      setCurrentStepText('Opening single ChatGPT browser and typing prompt...');
      setAutoPilotStatus('opened');

      const browserRes = await fetch(`${API_BASE}/incidents/${incident.id}/online-brief/run-browser`, {
        method: 'POST'
      });

      if (!browserRes.ok) {
        const errJson = await browserRes.json().catch(() => ({}));
        throw new Error(errJson.detail || 'Failed to start browser automation');
      }

      setCurrentStepText('ChatGPT opened! Injected prompt in 1 step, generating brief...');

      // Step 3: Start polling for completion
      startPollingStatus(incident.id);

    } catch (err) {
      console.error(err);
      setAutoPilotStatus('failed');
      setErrorMessage(err.message || 'Error starting browser automation');
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleImportManual = async () => {
    if (!rawResponse.trim()) {
      setErrorMessage('Please paste the response from ChatGPT into the text area.');
      return;
    }

    setImporting(true);
    setErrorMessage('');
    try {
      const res = await fetch(`${API_BASE}/incidents/${incident.id}/online-brief/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw_response: rawResponse })
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.detail || 'Failed to parse and import ChatGPT response');
      }

      const report = await res.json();
      if (onReportGenerated) {
        onReportGenerated(report);
      }
      onClose();
    } catch (err) {
      console.error(err);
      setErrorMessage(err.message || 'Error importing ChatGPT report');
    } finally {
      setImporting(false);
    }
  };

  const handleFillSample = () => {
    const sampleBrief = {
      "incident_title": `${incident.target_entity || incident.title} Security Incident Analysis`,
      "target_entity": incident.target_entity || "Target Organization",
      "attack_type": incident.category || "Data Breach / Credential Exposure",
      "severity": incident.severity || "High",
      "classification": "Internal: Confidential",
      "official_report": "A data exposure incident was identified affecting customer and internal records. Threat actor claimed access to proprietary datasets and sample proof was posted on underground forums. Containment protocols and external forensic investigations are active.",
      "modus_operandi": "Analyst assessment indicates bulk extraction from a lead, CRM, or document-handling system, most plausibly via an exposed third-party API, partner credential abuse, or compromised administrative account.",
      "root_cause": "Suspected third-party API key exposure or lack of multi-factor authentication on subsidiary document repository.",
      "technical_analysis": "Technical indicators match structured CSV database dumps and KYC PDF exports. Indicators suggest exploitation of unauthenticated external endpoints rather than direct core banking database penetration.",
      "breach_process": [
        "Initial discovery of data listings on dark web forums with sample verification records.",
        "Alert dispatched by external cybersecurity intelligence monitoring.",
        "Incident response activated: API credential revocation and forensic access audits."
      ],
      "data_involved": "Customer names, contact numbers, email addresses, KYC IDs, and demographic metadata",
      "data_classification": "PII / Restricted Data",
      "affected_customers": "3,897 verified records (preliminary evaluation)",
      "impact_matrix": {
        "business_impact": "Brand reputation under active monitoring; core transactional systems remain operational.",
        "financial_impact": "Preliminary assessment ongoing; potential regulatory notification required under data protection regulations.",
        "operational_impact": "Audit of third-party integrations and mandatory password reset implemented."
      },
      "recommended_actions": [
        {"action": "Audit third-party application access logs and enforce API key rotation", "priority": "High"},
        {"action": "Verify mailbox forwarding rules and enforce MFA for all administrative personnel", "priority": "High"},
        {"action": "Establish continuous dark-web forum watch for organizational credentials", "priority": "Medium"}
      ]
    };

    setRawResponse(JSON.stringify(sampleBrief, null, 2));
  };return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1100 }}>
      <div 
        className="modal-content fade-in" 
        onClick={e => e.stopPropagation()} 
        style={{ maxWidth: mode === 'online' ? '820px' : '680px', width: '90%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
      >
        {/* Modal Header */}
        <div className="modal-header" style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {mode === 'online' && (
              <button 
                className="btn-ghost" 
                onClick={() => setMode('select')}
                style={{ padding: '6px', borderRadius: '8px', color: 'var(--text-muted)' }}
                title="Back to Mode Selection"
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <div>
              <div style={{ fontSize: '11px', color: 'var(--primary)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px' }}>
                AI Impact Intelligence Engine
              </div>
              <h2 style={{ fontSize: '18px', fontWeight: 800, margin: '2px 0 0 0', color: 'var(--text-main)' }}>
                {incident.title}
              </h2>
            </div>
          </div>
          <button 
            className="btn-ghost" 
            onClick={onClose} 
            style={{ padding: '8px', borderRadius: '50%', color: 'var(--text-muted)' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="modal-body" style={{ padding: '24px', overflowY: 'auto', flex: 1 }}>
          {errorMessage && (
            <div style={{ 
              background: 'rgba(239, 68, 68, 0.1)', 
              border: '1px solid rgba(239, 68, 68, 0.3)', 
              color: '#f87171', 
              padding: '12px 16px', 
              borderRadius: '8px', 
              marginBottom: '20px',
              fontSize: '13px'
            }}>
              <strong>Error:</strong> {errorMessage}
            </div>
          )}

          {/* STEP 1: MODE SELECTION */}
          {mode === 'select' && (
            <div>
              <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', marginBottom: '24px', lineHeight: '1.6' }}>
                Select how you would like to generate the AI Impact Analysis. You can run the standard internal baseline analysis locally, or trigger the <strong>fully automated Online LLM (ChatGPT) workflow</strong> with zero manual interference.
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                
                {/* Local LLM (BAU) Card */}
                <div 
                  className="glass-card" 
                  style={{ 
                    padding: '24px', 
                    borderRadius: '16px', 
                    border: '1px solid var(--border)', 
                    display: 'flex', 
                    flexDirection: 'column', 
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                    background: 'rgba(255,255,255,0.02)'
                  }}
                  onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--primary)'}
                  onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}
                  onClick={() => {
                    onClose();
                    onRunLocal(incident.id);
                  }}
                >
                  <div>
                    <div style={{ 
                      width: '46px', height: '46px', borderRadius: '12px', 
                      background: 'rgba(139, 92, 246, 0.12)', border: '1px solid rgba(139, 92, 246, 0.3)', 
                      display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#a78bfa', marginBottom: '16px' 
                    }}>
                      <Cpu size={24} />
                    </div>
                    <div style={{ fontSize: '11px', color: '#a78bfa', fontWeight: 800, textTransform: 'uppercase' }}>
                      Standard Pipeline
                    </div>
                    <h3 style={{ fontSize: '18px', fontWeight: 800, margin: '4px 0 8px 0', color: 'var(--text-main)' }}>
                      Local LLM (BAU)
                    </h3>
                    <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', lineHeight: '1.6' }}>
                      Runs standard business-as-usual impact analysis using internal local Ollama model (gemma4:e4b). Private and offline.
                    </p>
                  </div>
                  <button 
                    className="btn-ghost" 
                    style={{ 
                      marginTop: '20px', width: '100%', padding: '10px', 
                      border: '1px solid var(--border-bright)', color: 'var(--text-main)', 
                      fontWeight: 700, fontSize: '12px' 
                    }}
                  >
                    Run Local LLM (BAU)
                  </button>
                </div>

                {/* Online LLM (Fully Automated ChatGPT) Card */}
                <div 
                  className="glass-card" 
                  style={{ 
                    padding: '24px', 
                    borderRadius: '16px', 
                    border: '1px solid rgba(0, 242, 255, 0.4)', 
                    display: 'flex', 
                    flexDirection: 'column', 
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                    background: 'linear-gradient(145deg, rgba(0, 242, 255, 0.08), rgba(59, 130, 246, 0.05))',
                    boxShadow: '0 4px 20px rgba(0, 242, 255, 0.1)'
                  }}
                  onMouseEnter={e => e.currentTarget.style.boxShadow = '0 8px 30px rgba(0, 242, 255, 0.25)'}
                  onMouseLeave={e => e.currentTarget.style.boxShadow = '0 4px 20px rgba(0, 242, 255, 0.1)'}
                  onClick={handleLaunchAutomatedOnline}
                >
                  <div>
                    <div style={{ 
                      width: '46px', height: '46px', borderRadius: '12px', 
                      background: 'rgba(0, 242, 255, 0.15)', border: '1px solid var(--primary)', 
                      display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)', marginBottom: '16px' 
                    }}>
                      <Bot size={24} />
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--primary)', fontWeight: 800, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Sparkles size={12} /> 100% Automated Workflow
                    </div>
                    <h3 style={{ fontSize: '18px', fontWeight: 800, margin: '4px 0 8px 0', color: 'var(--text-main)' }}>
                      Online LLM (ChatGPT)
                    </h3>
                    <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', lineHeight: '1.6' }}>
                      <strong>Zero manual intervention:</strong> Opens ChatGPT in existing browser, automatically pastes the crawl & prompt, extracts output, saves to database, and produces matching Word & PDF reports.
                    </p>
                  </div>
                  <button 
                    className="btn-primary" 
                    style={{ marginTop: '20px', width: '100%', padding: '10px', fontWeight: 700, fontSize: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                  >
                    <Zap size={14} /> Start Automated Generation
                  </button>
                </div>

              </div>
            </div>
          )}

          {/* STEP 2: AUTOMATED ONLINE EXECUTION MONITOR */}
          {mode === 'online' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              
              {/* Auto-Pilot Radar HUD */}
              <div style={{ 
                background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.8), rgba(30, 41, 59, 0.6))', 
                border: '1px solid rgba(0, 242, 255, 0.3)', 
                borderRadius: '16px', 
                padding: '28px 24px',
                textAlign: 'center',
                boxShadow: '0 8px 32px rgba(0, 242, 255, 0.1)'
              }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(0, 242, 255, 0.1)', border: '1px solid var(--primary)', marginBottom: '16px', position: 'relative' }}>
                  {autoPilotStatus === 'completed' ? (
                    <CheckCircle2 size={32} color="#10b981" />
                  ) : autoPilotStatus === 'failed' ? (
                    <AlertTriangle size={32} color="#ef4444" />
                  ) : (
                    <>
                      <Bot size={28} color="var(--primary)" />
                      <div className="animate-ping" style={{ position: 'absolute', width: '100%', height: '100%', borderRadius: '50%', border: '2px solid var(--primary)', opacity: 0.4 }} />
                    </>
                  )}
                </div>

                <h3 style={{ fontSize: '18px', fontWeight: 900, color: 'var(--text-main)', margin: '0 0 6px 0' }}>
                  {autoPilotStatus === 'completed' ? 'Threat Intelligence Brief Completed!' :
                   autoPilotStatus === 'failed' ? 'Automation Requires Attention' :
                   'ChatGPT Auto-Pilot in Progress...'}
                </h3>
                
                <p style={{ fontSize: '13px', color: 'var(--text-muted)', maxWidth: '520px', margin: '0 auto 20px auto', lineHeight: '1.5' }}>
                  {currentStepText || 'Chrome is opening and typing the prompt into ChatGPT using native keyboard input...'}
                </p>

                {/* Step Progression Bar */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px', textAlign: 'left', maxWidth: '640px', margin: '0 auto' }}>
                  <div style={{ background: 'rgba(255,255,255,0.03)', padding: '10px', borderRadius: '8px', border: `1px solid ${autoPilotStatus !== 'idle' ? 'var(--primary)' : 'var(--border)'}` }}>
                    <div style={{ fontSize: '10px', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase' }}>Step 1</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-main)', fontWeight: 600, marginTop: '2px' }}>Crawl & Prompt</div>
                  </div>
                  <div style={{ background: 'rgba(255,255,255,0.03)', padding: '10px', borderRadius: '8px', border: `1px solid ${['opened', 'streaming', 'completed'].includes(autoPilotStatus) ? 'var(--primary)' : 'var(--border)'}` }}>
                    <div style={{ fontSize: '10px', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase' }}>Step 2</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-main)', fontWeight: 600, marginTop: '2px' }}>Launch Chrome</div>
                  </div>
                  <div style={{ background: 'rgba(255,255,255,0.03)', padding: '10px', borderRadius: '8px', border: `1px solid ${['streaming', 'completed'].includes(autoPilotStatus) ? 'var(--primary)' : 'var(--border)'}` }}>
                    <div style={{ fontSize: '10px', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase' }}>Step 3</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-main)', fontWeight: 600, marginTop: '2px' }}>Type & Generate</div>
                  </div>
                  <div style={{ background: 'rgba(255,255,255,0.03)', padding: '10px', borderRadius: '8px', border: `1px solid ${autoPilotStatus === 'completed' ? '#10b981' : 'var(--border)'}` }}>
                    <div style={{ fontSize: '10px', fontWeight: 800, color: autoPilotStatus === 'completed' ? '#10b981' : 'var(--text-muted)', textTransform: 'uppercase' }}>Step 4</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-main)', fontWeight: 600, marginTop: '2px' }}>Export DB / Docx</div>
                  </div>
                </div>

                <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'center', gap: '12px' }}>
                  <button 
                      className="btn-ghost" 
                      onClick={async () => {
                        try {
                          const r = await fetch(`${API_BASE}/incidents/${incident.id}/online-brief/run-browser`, { method: 'POST' });
                          if (r.ok) { setAutoPilotStatus('opened'); setCurrentStepText('Re-launched browser automation...'); }
                        } catch(e) { setErrorMessage(e.message); }
                      }}
                      style={{ fontSize: '11px', padding: '6px 14px', borderRadius: '8px', border: '1px solid var(--border)' }}
                    >
                      <RefreshCw size={12} style={{ marginRight: '6px' }} /> Re-launch Browser
                    </button>
                  <button 
                    className="btn-ghost" 
                    onClick={() => copyToClipboard(prepareData?.prompt || '')}
                    style={{ fontSize: '11px', padding: '6px 14px', borderRadius: '8px', border: '1px solid var(--border)' }}
                  >
                    {copied ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                    <span style={{ marginLeft: '6px' }}>{copied ? 'Copied' : 'Copy Master Prompt'}</span>
                  </button>
                </div>
              </div>

              {/* Collapsible Manual Fallback */}
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '16px' }}>
                <button 
                  onClick={() => setShowAdvancedManual(!showAdvancedManual)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', padding: 0 }}
                >
                  {showAdvancedManual ? '▼ Hide Manual Fallback / Direct Text Ingestion' : '▶ Advanced: Manual Paste Fallback & Chrome Extension Setup'}
                </button>

                {showAdvancedManual && (
                  <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '16px', background: 'rgba(255,255,255,0.01)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: '1.5' }}>
                      <strong>1-Time Chrome Extension Setup:</strong> If you haven't loaded the extension yet:
                      <ol style={{ margin: '6px 0 0 16px', padding: 0 }}>
                        <li>Open <code>chrome://extensions/</code> in Chrome and toggle <strong>Developer mode</strong>.</li>
                        <li>Click <strong>Load unpacked</strong> and select the <code>chrome-extension</code> folder in this project.</li>
                      </ol>
                    </div>

                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-main)' }}>Direct Response Paste (Fallback):</span>
                        <button 
                          className="btn-ghost" 
                          onClick={handleFillSample}
                          style={{ fontSize: '10px', color: 'var(--primary)', padding: '2px 8px', borderRadius: '4px', border: '1px solid var(--border)' }}
                        >
                          Auto-Fill Sample Brief
                        </button>
                      </div>
                      <textarea
                        rows={5}
                        value={rawResponse}
                        onChange={e => setRawResponse(e.target.value)}
                        placeholder='Paste ChatGPT JSON output here if running manually...'
                        style={{ width: '100%', background: 'rgba(0,0,0,0.3)', border: '1px solid var(--border)', borderRadius: '8px', padding: '10px', fontSize: '11px', color: 'var(--text-main)', fontFamily: 'monospace' }}
                      />
                      <button 
                        className="btn-primary" 
                        disabled={importing || !rawResponse.trim()}
                        onClick={handleImportManual}
                        style={{ marginTop: '8px', fontSize: '11px', padding: '6px 14px', borderRadius: '6px' }}
                      >
                        {importing ? 'Importing...' : 'Manual Ingest into Database'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="modal-footer" style={{ padding: '16px 24px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            Executive Threat Intelligence Brief with Modus Operandi & Impact Matrix
          </div>
          <button 
            className="btn-ghost" 
            onClick={onClose}
            style={{ padding: '8px 18px', fontSize: '12px', borderRadius: '8px' }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default AIImpactModeModal;
