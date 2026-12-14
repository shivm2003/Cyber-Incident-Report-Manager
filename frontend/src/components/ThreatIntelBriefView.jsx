import React from 'react';
import {
  Shield, AlertTriangle, Clock, Database, Terminal,
  CheckCircle2, FileText, Activity, ShieldAlert, Cpu
} from 'lucide-react';

const ThreatIntelBriefView = ({ briefData }) => {
  if (!briefData) return null;

  const b = briefData;
  const im = b.impact_matrix || {};
  const steps = Array.isArray(b.breach_process) ? b.breach_process : [];
  const actions = Array.isArray(b.recommended_actions) ? b.recommended_actions : [];

  const sev = (b.severity || 'HIGH').toUpperCase();
  let sevBg = 'rgba(239, 68, 68, 0.15)';
  let sevBorder = 'rgba(239, 68, 68, 0.3)';
  let sevColor = '#f87171';

  if (sev === 'MEDIUM') {
    sevBg = 'rgba(245, 158, 11, 0.15)';
    sevBorder = 'rgba(245, 158, 11, 0.3)';
    sevColor = '#fbbf24';
  } else if (sev === 'LOW') {
    sevBg = 'rgba(16, 185, 129, 0.15)';
    sevBorder = 'rgba(16, 185, 129, 0.3)';
    sevColor = '#34d399';
  }

  return (
    <div className="threat-intel-brief-container" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>

      {/* 1. Header & Metadata Grid */}
      <div style={{
        background: 'rgba(255,255,255,0.02)',
        border: '1px solid var(--border)',
        borderRadius: '16px',
        padding: '20px 24px',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px' }}>
              Cyber Threat Intelligence Brief
            </div>
            <h2 style={{ fontSize: '22px', fontWeight: 900, color: 'var(--text-main)', margin: '4px 0 0 0' }}>
              {b.incident_title}
            </h2>
          </div>
          <div style={{
            background: sevBg,
            border: `1px solid ${sevBorder}`,
            color: sevColor,
            padding: '6px 14px',
            borderRadius: '8px',
            fontSize: '11px',
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '1px'
          }}>
            Severity: {sev}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '16px' }}>
          <div>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Target Entity</div>
            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)', marginTop: '2px' }}>{b.target_entity}</div>
          </div>
          <div>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Attack Type</div>
            <div style={{ fontSize: '13px', fontWeight: 700, color: '#60a5fa', marginTop: '2px' }}>{b.attack_type}</div>
          </div>
          <div>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Scope / Records</div>
            <div style={{ fontSize: '13px', fontWeight: 700, color: '#34d399', marginTop: '2px' }}>{b.affected_customers}</div>
          </div>
          <div>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Classification</div>
            <div style={{ fontSize: '13px', fontWeight: 700, color: '#fbbf24', marginTop: '2px' }}>{b.classification}</div>
          </div>
        </div>
      </div>

      {/* 2. Executive Assessment */}
      <section>
        <h3 style={{ fontSize: '15px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--primary)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Shield size={16} /> 1. Executive Assessment
        </h3>
        <div style={{
          background: 'rgba(245, 158, 11, 0.08)',
          borderLeft: '4px solid #f59e0b',
          border: '1px solid rgba(245, 158, 11, 0.25)',
          borderRadius: '12px',
          padding: '18px 22px',
          fontSize: '13.5px',
          lineHeight: '1.7',
          color: 'var(--text-main)'
        }}>
          <strong style={{ color: '#f59e0b', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Bottom Line: </strong>
          {b.official_report}
        </div>
      </section>

      {/* 3. MODUS OPERANDI (ATTACK METHODOLOGY) - PROMINENT SECTION */}
      <section>
        <h3 style={{ fontSize: '15px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px', color: '#60a5fa', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Terminal size={16} /> 2. Modus Operandi & Threat Actor Tactics
        </h3>
        <div style={{
          background: 'linear-gradient(135deg, rgba(31, 56, 100, 0.15), rgba(59, 130, 246, 0.05))',
          borderLeft: '4px solid #3b82f6',
          border: '1px solid rgba(59, 130, 246, 0.3)',
          borderRadius: '12px',
          padding: '18px 22px',
          fontSize: '13.5px',
          lineHeight: '1.7',
          color: 'var(--text-main)'
        }}>
          <strong style={{ color: '#60a5fa', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Attacker Modus Operandi: </strong>
          {b.modus_operandi}
        </div>
      </section>

      {/* 4. Root Cause & Technical Forensic Deep-Dive */}
      <section>
        <h3 style={{ fontSize: '15px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--primary)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Cpu size={16} /> 3. Root Cause & Technical Forensic Deep-Dive
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
          <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px 20px' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase' }}>Root Cause Vulnerability</div>
            <div style={{ fontSize: '13px', color: 'var(--text-main)', marginTop: '6px', lineHeight: '1.5' }}>
              {b.root_cause}
            </div>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px 20px' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase' }}>Forensic Evidence & Schema</div>
            <div style={{ fontSize: '13px', color: 'var(--text-main)', marginTop: '6px', lineHeight: '1.5' }}>
              {b.technical_analysis}
            </div>
          </div>
        </div>
      </section>

      {/* 5. Chronological Breach Flow */}
      <section>
        <h3 style={{ fontSize: '15px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--primary)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Clock size={16} /> 4. Chronological Breach Flow
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {steps.map((step, idx) => (
            <div key={idx} style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '12px',
              background: 'rgba(255,255,255,0.015)',
              border: '1px solid var(--border)',
              borderRadius: '10px',
              padding: '12px 16px'
            }}>
              <span style={{
                background: 'rgba(0, 242, 255, 0.1)',
                color: 'var(--primary)',
                border: '1px solid var(--primary)',
                fontSize: '11px',
                fontWeight: 800,
                padding: '2px 8px',
                borderRadius: '6px',
                flexShrink: 0
              }}>
                Step {idx + 1}
              </span>
              <span style={{ fontSize: '13px', color: 'var(--text-main)', lineHeight: '1.5' }}>
                {step.replace(/^Step\s*\d+:\s*/i, '')}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 6. C-Suite Business Impact Matrix */}
      <section>
        <h3 style={{ fontSize: '15px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--primary)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Activity size={16} /> 5. C-Suite Business Impact & Scope
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
          <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px', borderLeft: '3px solid var(--primary)' }}>
            <div style={{ fontSize: '11px', color: 'var(--primary)', fontWeight: 800, textTransform: 'uppercase' }}>Business & Brand</div>
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '6px', lineHeight: '1.5' }}>{im.business_impact}</div>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px', borderLeft: '3px solid #f59e0b' }}>
            <div style={{ fontSize: '11px', color: '#f59e0b', fontWeight: 800, textTransform: 'uppercase' }}>Financial & Regulatory</div>
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '6px', lineHeight: '1.5' }}>{im.financial_impact}</div>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px', borderLeft: '3px solid #10b981' }}>
            <div style={{ fontSize: '11px', color: '#10b981', fontWeight: 800, textTransform: 'uppercase' }}>Systems & Operations</div>
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '6px', lineHeight: '1.5' }}>{im.operational_impact}</div>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px', borderLeft: '3px solid #ef4444' }}>
            <div style={{ fontSize: '11px', color: '#ef4444', fontWeight: 800, textTransform: 'uppercase' }}>Exfiltrated Data Fields</div>
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '6px', lineHeight: '1.5' }}>{b.data_involved} ({b.data_classification})</div>
          </div>
        </div>
      </section>

      {/* 7. Recommended Actions */}
      <section>
        <h3 style={{ fontSize: '15px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--primary)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CheckCircle2 size={16} /> 6. Recommended Defense Actions
        </h3>
        <div style={{ borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--border)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#1F3864', color: '#ffffff' }}>
                <th style={{ padding: '10px 14px', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', width: '8%', textAlign: 'center' }}>#</th>
                <th style={{ padding: '10px 14px', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', textAlign: 'left' }}>Action Item</th>
                <th style={{ padding: '10px 14px', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', width: '18%', textAlign: 'center' }}>Priority</th>
              </tr>
            </thead>
            <tbody>
              {actions.map((act, idx) => {
                const isHigh = act.priority?.toLowerCase() === 'high';
                return (
                  <tr key={idx} style={{ background: idx % 2 === 0 ? 'rgba(255,255,255,0.01)' : 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '10px 14px', fontSize: '12px', fontWeight: 800, textAlign: 'center', color: '#60a5fa' }}>{idx + 1}</td>
                    <td style={{ padding: '10px 14px', fontSize: '12.5px', color: 'var(--text-main)' }}>{act.action}</td>
                    <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                      <span style={{
                        fontSize: '10px',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        fontWeight: 800,
                        background: isHigh ? 'rgba(239, 68, 68, 0.15)' : 'rgba(59, 130, 246, 0.15)',
                        color: isHigh ? '#f87171' : '#60a5fa',
                        border: `1px solid ${isHigh ? 'rgba(239, 68, 68, 0.3)' : 'rgba(59, 130, 246, 0.3)'}`
                      }}>
                        {act.priority}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

    </div>
  );
};

export default ThreatIntelBriefView;
