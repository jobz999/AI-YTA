/**
 * Script-to-Scene JSON Mapper
 * Converts wonder→dread script records into theunfinishedco scene JSON schema.
 *
 * Script sections (wonder, turn, dread, mirror, verdict) map to scenes:
 *   wonder → hook scene (stickman neutral, question text bubble)
 *   turn   → plant scene (stickman reacts)
 *   dread  → premise/turn/climax scenes (escalating suffering, one per fact)
 *   mirror → twist scene (stickman safe, viewer-facing text)
 *   verdict → end-card scene (stamp overlay, no stickman animation)
 */

// Scene type mapping from script section labels
const SECTION_TO_SCENE = {
  wonder: 'hook',
  turn: 'plant',
  dread: 'climax',
  mirror: 'twist',
  verdict: 'endcard',
};

// Pose by scene type and arc position
const POSE_BY_TYPE = {
  hook: 'idle',
  plant: 'idle',
  climax: 'suffering',
  twist: 'safe',
  endcard: 'idle',
};

// Set (background) inference from visual hint text
const SET_KEYWORDS = [
  ['space', 'space'],
  ['lab', 'lab'],
  ['experiment', 'lab'],
  ['bed', 'bed'],
  ['sleep', 'bed'],
  ['collapse', 'collapse'],
  ['crash', 'collapse'],
  ['fall', 'collapse'],
];

function inferSet(visualHint) {
  const hint = String(visualHint || '').toLowerCase();
  for (const [keyword, set] of SET_KEYWORDS) {
    if (hint.includes(keyword)) return set;
  }
  return 'neutral';
}

// Extract text bubble position (safe zone: 9:16 vertical)
function bubblePosition(index, total) {
  // Bubbles stack in the upper safe area
  const y = 200 + index * 150;
  return { x: 540, y: Math.min(y, 600) };
}

// Split dread section text into individual facts
function splitDreadFacts(dreadText, facts) {
  if (Array.isArray(facts) && facts.length > 0) {
    return facts;
  }
  // Fallback: split on sentence boundaries
  const sentences = String(dreadText || '')
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean)
    .map(s => s.trim());
  return sentences.length > 0 ? sentences : [String(dreadText || '')];
}

/**
 * Map a script record to theunfinishedco scene JSON.
 * @param {object} script - script record with sections: wonder, turn, dread, mirror, verdict
 * @param {object} opts   - { style?: 'stick'|'flat' }
 * @returns {object} sceneJson in theunfinishedco schema
 */
export function scriptToSceneJson(script, opts = {}) {
  const style = opts.style || 'stick';
  const scenes = [];
  const sections = script.sections || [];

  // Track bubble index per scene for stacking
  let bubbleIndex = 0;

  for (const section of sections) {
    const sceneType = SECTION_TO_SCENE[section.label];
    if (!sceneType) continue; // Unknown section labels are skipped

    const pose = POSE_BY_TYPE[sceneType];
    const set = inferSet(section.visual);

    if (section.label === 'dread') {
      // Dread expands to 3-5 sub-scenes, one per fact
      const facts = splitDreadFacts(section.text, script.facts);
      facts.forEach((fact, i) => {
        const pos = bubblePosition(i, facts.length);
        scenes.push({
          type: sceneType,
          set,
          pose,
          duration: 4, // ~4s per fact
          characters: ['stickman'],
          bubbles: [{ text: fact, x: pos.x, y: pos.y }],
          motion: {
            spline: [
              [540 + (i % 2 === 0 ? -40 : 40), 960],
              [540, 940],
              [540 + (i % 2 === 0 ? 40 : -40), 960],
            ],
          },
          escalationLevel: i + 1,
        });
      });
    } else if (section.label === 'verdict') {
      // Verdict = end card: frozen frame + stamp, no stickman animation
      scenes.push({
        type: 'endcard',
        set,
        pose: 'idle',
        duration: 5,
        characters: [],
        verdict: script.verdict || 'VERDICT: COMPLETE',
        bubbles: [],
      });
    } else {
      // wonder, turn, mirror: single scene each
      const pos = bubblePosition(bubbleIndex, 1);
      bubbleIndex += 1;
      scenes.push({
        type: sceneType,
        set,
        pose,
        duration: 4,
        characters: ['stickman'],
        bubbles: [{ text: section.text, x: pos.x, y: pos.y }],
      });
    }
  }

  return {
    style,
    duration: scenes.reduce((sum, s) => sum + (s.duration || 0), 0),
    scenes,
    metadata: {
      scriptId: script.id,
      ideaId: script.ideaId,
      arc: script.arc || 'wonder_dread',
      generatedAt: new Date().toISOString(),
    },
  };
}

/**
 * Validate that the generated sceneJson has a stickman in every body scene.
 * (QA requirement: stickman identity.)
 * @param {object} sceneJson
 * @returns {boolean}
 */
export function hasStickmanInBodyScenes(sceneJson) {
  const bodyScenes = (sceneJson.scenes || []).filter(s => s.type !== 'endcard');
  return bodyScenes.every(s => (s.characters || []).includes('stickman'));
}

export default { scriptToSceneJson, hasStickmanInBodyScenes };