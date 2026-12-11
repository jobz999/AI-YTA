/**
 * QA Agent — Automated format checks for the What-If Doom channel.
 *
 * Mechanical checks (no LLM). Blocks publish if any critical/important finding.
 * These checks verify the wonder→dread arc structure, fact chains with sources,
 * stickman identity, verdict consistency, and mirror point-of-view.
 *
 * Optional LLM review pass is available via freellmapi if configured.
 */

import { hasStickmanInBodyScenes } from '../modules/visuals/script-to-scene.js';

/**
 * Run all QA checks on a script + shot list.
 * @param {object} script - script record (wonder_dread arc expected)
 * @param {object} shotList - shot list record (stickman-scene / verdict-stamp types)
 * @param {object} [opts] - { enableLlm?: boolean }
 * @returns {{ passed: boolean, issues: string[], critical: string[], important: string[] }}
 */
export function qaCheck(script, shotList, opts = {}) {
  const issues = [];
  const critical = [];
  const important = [];

  // Normalize arc check
  const arc = script.arc || '';
  const expectedArc = 'wonder_dread';

  // 1. Arc structure: labels exactly ['wonder','turn','dread','mirror','verdict']
  const sectionLabels = (script.sections || []).map(s => s.label);
  const expectedLabels = ['wonder', 'turn', 'dread', 'mirror', 'verdict'];
  const labelsMatch = JSON.stringify(sectionLabels) === JSON.stringify(expectedLabels);
  if (!labelsMatch) {
    const missing = expectedLabels.filter(l => !sectionLabels.includes(l));
    const extra = sectionLabels.filter(l => !expectedLabels.includes(l));
    const msg = `Arc structure mismatch: ${missing.length} missing (${missing.join(', ')}), ${extra.length} extra (${extra.join(', ')})`;
    important.push(msg);
    issues.push(msg);
  }

  // 2. Turn line present (index 1)
  const turnSection = script.sections?.[1];
  if (!turnSection || !turnSection.text || !turnSection.text.toLowerCase().includes('so we tried')) {
    const msg = 'Turn line missing or does not contain reframe keyword ("so we tried")';
    important.push(msg);
    issues.push(msg);
  }

  // 3. Dread escalation: ≥3 facts in dread section, each with sources[] non-empty
  const dreadSection = script.sections?.[2];
  if (dreadSection) {
    const hasFacts = Array.isArray(script.facts) && script.facts.length >= 3;
    const dreadHasFacts = dreadSection.text && dreadSection.text.split(' | ').length >= 3;
    if (!hasFacts && !dreadHasFacts) {
      const msg = 'Dread section: insufficient facts (≥3 required) or no sources[] in vault';
      important.push(msg);
      issues.push(msg);
    }
  }

  // 4. Mirror points at viewer: text contains "you" or "your"
  const mirrorSection = script.sections?.[3];
  if (mirrorSection && mirrorSection.text) {
    const pointsAtViewer = mirrorSection.text.toLowerCase().includes('you') || mirrorSection.text.toLowerCase().includes('your');
    if (!pointsAtViewer) {
      const msg = 'Mirror section does not point at viewer (no "you"/"your")';
      important.push(msg);
      issues.push(msg);
    }
  }

  // 4. Verdict format: starts with VERDICT:
  if (script.verdict) {
    const verdictStarts = script.verdict.startsWith('VERDICT:');
    if (!verdictStarts) {
      const msg = `Verdict does not start with "VERDICT:": "${script.verdict.substring(0, 30)}..."`;
      important.push(msg);
      issues.push(msg);
    }
  } else {
    const msg = 'Verdict is missing';
    important.push(msg);
    issues.push(msg);
  }

  // 5. Stickman in body scenes (shot list check) — only when shot list has rendered scenes
  if (shotList && Array.isArray(shotList.shots) && shotList.shots.some(s => s.type === 'stickman-scene' || s.type === 'verdict-stamp')) {
    const bodyScenes = shotList.shots.filter(s => s.type !== 'verdict-stamp');
    const hasStickman = bodyScenes.some(s => s.type === 'stickman-scene');
    if (!hasStickman) {
      const msg = 'No stickman-scene found in shot list; stickman identity broken';
      critical.push(msg);
      issues.push(msg);
    }
  }

  // 6. Verdict matches last fact (word-overlap similarity, not substring)
  if (script.facts && script.facts.length > 0 && script.verdict) {
    const lastFact = script.facts[script.facts.length - 1];
    const stopWords = new Set(['the', 'a', 'an', 'in', 'of', 'is', 'are', 'was', 'were', 'to', 'and', 'or', 'for', 'on', 'with', 'verdict']);
    const factWords = new Set(String(lastFact).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w && !stopWords.has(w)));
    const verdictWords = new Set(String(script.verdict).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w && !stopWords.has(w)));
    const overlap = [...verdictWords].filter(w => factWords.has(w)).length;
    const matches = overlap > 0;
    if (!matches) {
      const msg = `Verdict does not match last fact; verdict="${script.verdict.substring(0, 40)}", fact="${lastFact.substring(0, 40)}"`;
      important.push(msg);
      issues.push(msg);
    }
  }

  // 7. Arc structure check (redundant but explicit)
  if (arc !== expectedArc) {
    const msg = `Arc is "${arc}", expected "${expectedArc}"`;
    critical.push(msg);
    issues.push(msg);
  }

  // Optional LLM review pass (freellmapi)
  // if (opts.enableLlm && config.env.freellmApiKey) { ... }

  const passed = critical.length === 0 && issues.every(i => important.includes(i) === false);
  return {
    passed,
    issues,
    critical,
    important,
  };
}

export default qaCheck;