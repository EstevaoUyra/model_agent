export const meta = {
  name: 'full-pass',
  description: 'A pass over a paper. from="extract" (default): full fresh pass extract → digitization gate → implement → verify → report. from="build": the contract is already extracted + approved FAITHFUL but Phase B is UNBUILT or PARTIAL (e.g. an earlier extract pass exited BLOCKED at the spec gate before implementation) → skip Phase A, do a FULL Phase-B implement against the existing contract → verify → report. from="fix" (built+audited model): skip Phase A + digitization, enter at the test-writer using the existing audit → fix → re-audit → report. EVERY exit finalizes IN THE MODEL\'S OWN REPO (never the parent): README human-entrypoint + commit + a PR onto the submodule\'s main, without exception.',
  phases: [
    { title: 'Acquire' },
    { title: 'Extract' },
    { title: 'Digitization gate' },
    { title: 'Implement' },
    { title: 'Verify' },
    { title: 'Report' },
  ],
}

// args: { model: 'models/<name>', figures: ['2',...], from?: 'extract' | 'build' | 'fix' }
// Robust to args arriving as either a parsed object or a JSON-encoded string.
const A = typeof args === 'string' ? JSON.parse(args) : (args || {})
// Canonicalize the model arg to `models/<name>` whether the caller passed `<name>` or
// `models/<name>`. EVERYTHING downstream depends on this exact shape: SK() builds
// `${ROOT}/${MODEL}` repo paths, the coverage-gate and repro_cost CLIs take `models/<name>`,
// and repro_cost ATTRIBUTES a run by grepping agent prompts for `models/<name>`. A bare name
// silently mis-pathed the coverage gate (it looked under `<name>/article_aware/…`, found
// nothing, and emitted a FALSE `model:figure-coverage` block) AND zeroed cost attribution
// (transcripts never contained `models/<name>`), even though resilient agents still built in
// the right place — the fitzhugh_1961 run, 2026-06-15.
const MODEL = A.model ? `models/${String(A.model).replace(/^models\//, '').replace(/\/+$/, '')}` : A.model
const FIGURES = A.figures || []
// SCOPE BINDING. `figures` used to reach ONLY the digitize/describe/coverage steps — the
// spec-extractor was never told it, so Phase A extracted reproduction targets for EVERY figure
// in the paper, and every downstream phase then faithfully built, tested, rendered and audited
// whatever the contract defined. Net effect: `figures` recorded INTENT without BINDING behavior.
// Observed across 6 passes, 2026-07-27/28 — cleeremans (asked 8,9 → built 8,9,10,12,13) and
// large_jones (asked 6,7,8 → built 6..11): in BOTH, every flagged divergence came from figures
// nobody requested, while the in-scope defect (3 missing figure_<N>.md) survived a full
// re-extract untouched. ~$100 of a $218 wave spent outside scope.
// The distinction that makes this safe: EVIDENCE is unrestricted (cite any figure/passage for
// equations, parameters, calibration); REPRODUCTION TARGETS are scoped (protocols, figure
// descriptions, renders, tests). Extracting evidence from Fig 2 is right; building Fig 2 is not.
const SCOPE = FIGURES.length
  ? ` REPRODUCTION SCOPE — the requested figures are ${FIGURES.join(', ')}. The contract's ` +
    `REPRODUCTION TARGETS must cover EXACTLY these and no others: one \`simulation_protocols\` ` +
    `entry per requested figure, and \`figures/figure_<N>.md\` + \`_visual_checklist.md\` only for ` +
    `them. You MAY cite ANY figure or passage in the paper as EVIDENCE (equations, parameter ` +
    `values, calibration, citations) — evidence is deliberately unrestricted. What you must NOT do ` +
    `is create protocols, expected_outputs, renderable targets, or figure descriptions for figures ` +
    `OUTSIDE that list. Over-extraction is a defect, not thoroughness: every later phase builds and ` +
    `audits whatever the contract defines, so one out-of-scope protocol silently becomes ` +
    `out-of-scope implementation, tests, renders and audit findings that no one asked for. If a ` +
    `figure outside the list looks essential to the model, do NOT quietly add it — record it in ` +
    `\`logs/spec_questions.md\` and let the organizer widen the scope explicitly.`
  : ''
// Build-side half of the same binding. Needed independently of SCOPE because a contract extracted
// BEFORE this fix (or by from='build'/'fix', which skip Phase A entirely) still defines
// out-of-scope figures — the implementer must not build them just because they are there.
const SCOPE_BUILD = FIGURES.length
  ? ` REPRODUCTION SCOPE — build, test and render ONLY figures ${FIGURES.join(', ')}. If the ` +
    `contract defines protocols for figures outside that list (contracts extracted before scope ` +
    `binding often do), LEAVE them unbuilt and unrendered — do not treat their presence as a ` +
    `request. Shared machinery the in-scope figures genuinely need (the forward model, ` +
    `measurements) is of course still fair game.`
  : ''
// 'extract' = fresh full pass | 'build' = full Phase-B implement on an already-FAITHFUL contract
// (Phase A done/approved, Phase B unbuilt or partial) | 'fix' = built+audited: repair recent change
const FROM = A.from || 'extract'
const MAX_ROUNDS = 3
const MAX_PAPERFIX = 2 // paper-fix ↔ implement iterations per contract fault before honest BLOCKED
const ROOT = '/Users/estevaouyra/dev/model_agent'
// The project venv is the ONLY complete interpreter: it has matplotlib (figure
// rendering + the render-dependent panel-axes tests) plus neuromodels/scipy/numpy.
// The bare `python`/`pytest` on PATH is the system Homebrew interpreter, which LACKS
// matplotlib — running tests/rendering there fails with ModuleNotFoundError and blocks
// figure passes on stale renders. Every agent MUST use this absolute interpreter path.
const PY = `${ROOT}/.venv/bin/python`
// Every skill-based agent works INSIDE its model repo. Skills use model-relative paths
// (logs/, article_aware/, implementation/, figure_outputs/); the agent runs from the parent,
// so without this it writes/commits into the PARENT (model_agent) — the bug that polluted
// model_agent/logs/. This pins every agent to the submodule and forbids parent commits.
const SK = (name) =>
  `Read and FOLLOW ${ROOT}/skills/${name}/SKILL.md. Work ONLY inside the model repo ${ROOT}/${MODEL} ` +
  `(cd into it first): EVERY skill path (logs/, article_aware/, implementation/, figure_outputs/) is ` +
  `relative to ${ROOT}/${MODEL}, and you COMMIT your output INSIDE ${ROOT}/${MODEL}, NEVER in the parent ` +
  `model_agent repo at ${ROOT} (reading other models is fine; committing there is forbidden). ` +
  `Use ${PY} for ALL Python — tests and figure rendering: \`${PY} -m pytest ...\`, ` +
  `\`PYTHONPATH=implementation/src ${PY} -m <model_pkg>.views\`. The bare \`python\`/\`pytest\` on PATH is ` +
  `the system Homebrew interpreter and LACKS matplotlib, so rendering/render-dependent tests FAIL there.`

// Model policy: the implementer needs the 1M window (it holds the whole codebase + suite
// while iterating); every other role runs plain opus. Pin BOTH as EXPLICIT model IDs —
// the tier enum ('opus') only sets the tier and the agent then INHERITS this session's 1M
// window, so every agent ends up on opus[1m]. Full IDs are the only lever that strips 1M.
const OPUS = 'claude-opus-4-8'     // non-implementer roles: opus, NO 1M
const IMPL = 'claude-opus-4-8[1m]' // implementer only: opus + 1M

// ── structured verdicts that drive the routing (so the script branches on data, not prose) ──
// Per-figure digitization verdict for the DE-PARALLELIZED gate (one auditor over ALL figures).
// The `figures` array is the COVERAGE GUARDRAIL — the schema forces one verdict per figure, so a
// single auditor cannot silently skim later figures.
const DIG_VERDICT_MULTI = {
  type: 'object', additionalProperties: false,
  properties: {
    figures: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        properties: {
          figure: { type: 'string' },
          status: { enum: ['FAITHFUL', 'DIVERGENT', 'TOOL_MISUSE', 'BLOCKED'] }, // ROLLED-UP = worst panel
          worst_defect: { type: 'string' },     // what the next re-digitize of THIS figure must fix
          // PER-PANEL breakdown (D5): the single-sweep gate must NOT hide a bad panel inside a
          // rolled-up figure status. One entry per panel; figure.status is the worst panel's status.
          panels: {
            type: 'array',
            items: {
              type: 'object', additionalProperties: false,
              properties: {
                panel: { type: 'string' },
                status: { enum: ['FAITHFUL', 'DIVERGENT', 'TOOL_MISUSE', 'BLOCKED'] },
                defect: { type: 'string' },
              },
              required: ['panel', 'status'],
            },
          },
        },
        required: ['figure', 'status', 'worst_defect', 'panels'],
      },
    },
  },
  required: ['figures'],
}
const FAITH_VERDICT = {
  type: 'object', additionalProperties: false,
  properties: {
    overall: { enum: ['faithful', 'partial', 'blocked'] },
    findings: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        properties: {
          figure: { type: 'string' },
          tag: { enum: ['CONTRACT_BUG', 'CODE_BUG', 'GENUINE_DIVERGENCE', 'PAPER_ISSUE', 'FAITHFUL'] },
          scope: { enum: ['model', 'figure'] }, // model-fault blocks ALL figures; figure-fault blocks one
          detail: { type: 'string' },
          fix: { type: 'string' },             // spec-level fix (for the *_BUG tags)
          source_hint: { type: 'string' },     // "potential source", for the README
        },
        required: ['figure', 'tag', 'detail'],
      },
    },
  },
  required: ['overall', 'findings'],
}
const PROC_VERDICT = {
  type: 'object', additionalProperties: false,
  properties: {
    trajectory: { enum: ['toward_paper', 'drifting', 'mixed'] },
    concerns: { type: 'array', items: { type: 'string' } },
  },
  required: ['trajectory'],
}
// Coverage gate verdict (D0) — relays tools/check_figure_coverage.py's JSON. The script (not the
// agent) is the arbiter; the agent only reports it, so a missing artifact cannot be rationalized away.
const COVERAGE_VERDICT = {
  type: 'object', additionalProperties: false,
  properties: {
    model: { type: 'string' },
    summary: { type: 'string' },
    all_complete: { type: 'boolean' },
    faithfulness_audit_ran: { type: 'boolean' },
    figures: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        properties: {
          figure: { type: 'string' },
          original: { type: 'boolean' }, implemented: { type: 'boolean' }, digitized: { type: 'boolean' },
          complete: { type: 'boolean' }, missing: { type: 'array', items: { type: 'string' } },
        },
        required: ['figure', 'complete'],
      },
    },
  },
  required: ['all_complete'],
}
// Modification smoke test verdict (D6, Pillar 3) — did perturbing one config knob move the figure?
const SMOKE_VERDICT = {
  type: 'object', additionalProperties: false,
  properties: {
    ran: { type: 'boolean' }, responded: { type: 'boolean' },
    param: { type: 'string' }, note: { type: 'string' },
  },
  required: ['ran'],
}
// audit-spec verdict — drives the Phase-A gate and the paper-fix verify step.
const SPEC_VERDICT = {
  type: 'object', additionalProperties: false,
  properties: {
    status: { enum: ['FAITHFUL', 'DIVERGENT', 'BLOCKED'] },
    findings: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        properties: {
          scope: { enum: ['model', 'figure'] }, // model-fault blocks ALL figures; figure-fault blocks one
          detail: { type: 'string' },
          fix: { type: 'string' },
        },
        required: ['scope', 'detail'],
      },
    },
  },
  required: ['status', 'findings'],
}

// audit-tests verdict — are the authored tests themselves paper-grounded?
const TESTS_VERDICT = {
  type: 'object', additionalProperties: false,
  properties: {
    status: { enum: ['FAITHFUL', 'DIVERGENT'] },
    findings: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        properties: {
          test: { type: 'string' },
          issue: { type: 'string' }, // tautology / unsourced threshold / wrong referent / too loose
          fix: { type: 'string' },
        },
        required: ['test', 'issue'],
      },
    },
  },
  required: ['status', 'findings'],
}

// ── shared run state — read by finalize() on EVERY exit path ──
let figResults = []
let digBlocked = []
let faith = null
let proc = null
const flagged = []
let unresolvedActionable = []
let exit = { overall: 'unknown', trajectory: 'unknown', flagged_count: 0, blocked: [] }
let openFindings = []
let humanEntrypoint = null // { kind, reason, findings } — set when the exit needs a human
let finalized = false

const mergeHumanEntrypoint = (entry) => {
  if (!entry) return
  if (!humanEntrypoint) {
    humanEntrypoint = entry
    return
  }
  humanEntrypoint = {
    kind: `${humanEntrypoint.kind}+${entry.kind}`,
    reason: [humanEntrypoint.reason, entry.reason].filter(Boolean).join('; '),
    findings: [...(humanEntrypoint.findings ?? []), ...(entry.findings ?? [])],
  }
}

// paper-fix subroutine: resolve a CONTRACT/PAPER fault via a RESOLUTION LADDER from
// already-acquired ground truth, then INDEPENDENTLY verify with audit-spec (builder ≠
// resolver ≠ auditor). Caller bounds retries with MAX_PAPERFIX; returns the spec verdict.
const paperFix = async (findings, label, phaseName) => {
  await agent(
    `${SK('extract-spec')} Phase-A RESOLVER for ${MODEL}. Resolve each finding via this LADDER, in ` +
    `order, stopping at the first that resolves it — do NOT re-acquire (use what is on disk; re-fetch ` +
    `only an item listed in paper/SOURCES.md "exists-but-not-obtained"):\n` +
    `  (1) this paper's own code/supplement (paper/code + SOURCES.md) → author CODE-NNN;\n` +
    `  (2) RELATED genealogy papers via lineage → author LINEAGE-NNN pointing at the ancestor's entry;\n` +
    `  (3) a HUMAN decision — LAST RESORT ONLY.\n` +
    `point 2 — ADOPT THE ON-DISK GROUND TRUTH, do not punt: a finding whose resolution TRACES TO ` +
    `ALREADY-ACQUIRED ground truth (paper / paper/code / SI / lineage on disk) is CODE-RESOLVABLE — ` +
    `APPLY it (rung 1/2). "Needs a human" is reserved for a GENUINELY FREE or PAPER-CONTRADICTORY ` +
    `choice the acquired sources truly do not settle (rung 3). Most "routed to human" findings are a ` +
    `MAX_PAPERFIX cap artifact: R&H's contract divergences, denison's allocation law, the DR-4C sign ` +
    `were all settled by the on-disk author code and dissolved under one adversarial audit. Open the ` +
    `acquired code/paper and adopt what it says before declaring anything human-only.\n` +
    `Correct article_aware/ ONLY; tag code-alone honestly; NEVER tune a per-figure knob to fit a ` +
    `model-level fault. A CONTRACT_BUG you cannot resolve via (1)/(2) → leave an OPEN SQ ` +
    `(owner+expiry), BLOCKED. A PAPER_ISSUE you cannot resolve via (1)/(2) → DISPOSITION it as a ` +
    `documented paper defect (red tripwire + human decision-request with owner+expiry); that is a ` +
    `FAITHFUL contract state, not a block. Commit. Findings: ${JSON.stringify(findings)}`,
    { label: `paperfix-resolve ${label}`, phase: phaseName, model: OPUS })
  return await agent(
    `${SK('audit-spec')} Independently audit the CORRECTED ${MODEL} contract vs the paper + ground ` +
    `truth (paper/code + related-paper lineage). You did NOT author it; adversarial. Tag each finding ` +
    `scope=model|figure AND code-resolvable|genuinely-human: code-resolvable = the answer is in the ` +
    `acquired paper/code/lineage on disk (the resolver must APPLY it, NOT punt); genuinely-human = a ` +
    `free/paper-contradictory choice the sources truly do not settle. Do NOT call a code-settled ` +
    `question human; "routed to human" is usually a cap artifact. Findings just applied: ${JSON.stringify(findings)}`,
    { label: `audit-spec ${label}`, phase: phaseName, model: OPUS, schema: SPEC_VERDICT })
}

// author tests for a change, then INDEPENDENTLY audit (audit-tests) that those tests faithfully
// REPRESENT THE PAPER/REFERENCES — not tautologies, unsourced thresholds, or the implementation's
// own output. Re-ground flagged tests (capped). This is SPECIFIC to the just-authored tests; it is
// NOT the comprehensive implementation audit (that runs after implement, on everything).
const authorTests = async (authorPrompt, label) => {
  await agent(authorPrompt, { label: `test-author ${label}`, phase: 'Verify', model: OPUS })
  for (let i = 1; i <= MAX_PAPERFIX; i++) {
    const tv = await agent(
      `${SK('audit-tests')} Independently audit the tests just added/changed this pass for ${MODEL}. ` +
      `Judge whether EACH faithfully represents something from the paper + references (digitized ` +
      `figures, paper/code, lineage) — not a tautology, not the implementation's own output, not an ` +
      `unsourced threshold, not too loose to discriminate. The motivating audit is CONTEXT ONLY; you ` +
      `judge the TESTS. You did NOT author them; adversarial.`,
      { label: `audit-tests ${label} r${i}`, phase: 'Verify', model: OPUS, schema: TESTS_VERDICT })
    if (tv.status === 'FAITHFUL') return tv
    await agent(
      `${SK('author-tests')} Re-ground these ${MODEL} tests that audit-tests found do NOT represent the ` +
      `paper/references — fix each referent/threshold/assertion so it traces to a real paper or ` +
      `reference quantity (cite it: C-/CODE-/LINEAGE-NNN or a digitized panel point). Findings: ${JSON.stringify(tv.findings)}`,
      { label: `test-reground ${label} r${i}`, phase: 'Verify', model: OPUS })
  }
  log(`audit-tests: ${label} tests still not fully paper-grounded after ${MAX_PAPERFIX} re-grounds — proceeding, flagged`)
  return { status: 'DIVERGENT', findings: [] }
}

// finalize — runs on EVERY exit (normal, blocked, or thrown) via the try/finally below.
// (0) stale-artifact sweep; (1) rewrite the README as the current state + a human entrypoint;
// (2) commit + push + PR. Idempotent (runs once). The README and the PR are the human's entrypoint.
const finalize = async () => {
  if (finalized) return
  finalized = true
  phase('Report')
  // (0) STALE-ARTIFACT SWEEP (point 3): after a model is fixed, the artifacts documenting the OLD
  //     broken state go stale and must be cleaned (recurred in ~every model). (a) RE-RENDER figures
  //     from the current model (the venv has matplotlib — R&H shipped stale renders → false verdicts);
  //     (b) CONVERT RESOLVED TRIPWIRES — an xfail(strict) that now XPASSes because the model was fixed
  //     becomes a must-pass (or an honest relabel), NEVER left to flip the suite RED (R&H 21 xpasses;
  //     ghose leftover xfail decorators that would've reddened main; denison co-finding tripwires);
  //     (c) GREP docstrings/README/spec prose for PRE-FIX NUMBERS that contradict the now-binding
  //     contract and refresh them (olshausen stale docstring). Skip cleanly if nothing changed.
  await agent(
    `${SK('run-tests')} Stale-artifact sweep for ${MODEL} before the README/commit. (a) RE-RENDER every ` +
    `figure from the CURRENT model with ${PY} (never trust a committed snapshot), THEN PROMOTE each fresh ` +
    `render to a COMMITTED \`figures_reproduced/figure_<N>.png\` (this is the README's 'implemented' view + ` +
    `the coverage gate's render artifact; \`implementation/figure_outputs/\` is gitignored scratch, so a ` +
    `render left only there is invisible to the committed repo). (b) Find every xfail(strict) that now ` +
    `XPASSes because the model was fixed and CONVERT it to a must-pass (or an honest relabel) — an ` +
    `XPASS-strict left in place flips the suite RED; never leave one. (c) Grep docstrings / README / spec ` +
    `prose for PRE-FIX numbers that contradict the now-binding contract and refresh them. Commit the sweep. ` +
    `If nothing is stale, say so — but the fresh committed figures_reproduced/ renders are required regardless.`,
    { label: 'stale-artifact sweep', phase: 'Report', model: OPUS })
  // (0b) MODIFICATION SMOKE TEST (D6, Pillar 3 — modifiable by config) + (0c) COVERAGE GATE (D0, the
  //      keystone). Both only meaningful once a model is actually built, so skip on a Phase-A/contract
  //      block (exit already 'blocked'); the coverage gate runs whenever figures were in scope.
  if (FIGURES.length && exit.overall !== 'blocked') {
    const smoke = await agent(
      `Modification smoke test for ${MODEL} (VISION Pillar 3 — a scientist can change it via config). ` +
      `Pick ONE scientifically-meaningful entry in implementation/calibration.yaml, BACK UP its exact ` +
      `current value, perturb it on disk (e.g. ±20%), re-render the affected figure with ${PY}, and check ` +
      `whether the rendered output CHANGES (the figure responds to the parameter). Then RESTORE the exact ` +
      `original value from your backup and re-render to confirm you are back to baseline — leave NO lasting ` +
      `change (verify \`git status\` is clean for calibration.yaml + the render). Report {ran, responded, ` +
      `param, note}. If there is no calibration.yaml or nothing scientifically swappable, report ran=false with why.`,
      { label: 'modification smoke test', phase: 'Report', model: OPUS, schema: SMOKE_VERDICT })
    if (smoke && smoke.ran && smoke.responded === false) {
      log(`Modification smoke test: param '${smoke.param}' did NOT move the figure — modifiability unproven (${smoke.note ?? ''})`)
    }
    // COVERAGE GATE — every target figure must carry its committed three views (paper crop · digitized ·
    // implemented render) + a committed faithfulness audit. The script checks COMMITTED files (the README
    // can only show committed files), so a required step that silently didn't run BLOCKS here instead of
    // riding along as a footnote. A clean faithful/partial cannot stand on figures it cannot show.
    const cov = await agent(
      `Run \`${PY} ${ROOT}/tools/check_figure_coverage.py ${MODEL} --figures ${FIGURES.join(',')}\` and return ` +
      `its JSON stdout VERBATIM. You are a REPORTER — do NOT create, fix, or commit anything; the script is ` +
      `the arbiter. (Run it AFTER the stale-sweep so figures_reproduced/ is fresh.)`,
      { label: 'coverage gate', phase: 'Report', model: OPUS, schema: COVERAGE_VERDICT })
    if (cov && cov.all_complete === false) {
      const miss = (cov.figures ?? []).filter((f) => !f.complete).map((f) => `figure ${f.figure}: missing ${(f.missing ?? []).join('+')}`)
      if (cov.faithfulness_audit_ran === false) miss.unshift('no committed faithfulness audit')
      log(`COVERAGE GATE FAILED: ${miss.join('; ')} — downgrading exit '${exit.overall}' → 'blocked'`)
      exit = { ...exit, overall: 'blocked', blocked: [...new Set([...(exit.blocked || []), 'model:figure-coverage'])] }
      mergeHumanEntrypoint({ kind: 'coverage', reason: `figure-coverage incomplete — ${miss.join('; ')}. A required view (paper crop / digitized / implemented render) or the faithfulness audit was not produced+committed; the run cannot certify figures it cannot show.`, findings: [] })
    }
  }
  // (1) README — NO LONGER hand-written. The README is GENERATED from artifacts by
  //     tools/build_model_readme.py (one fault-tolerant renderer per section), so the
  //     deterministic facts (exit, test/VLM roll-up, changelog table, figure image tables,
  //     cost) never drift and every model gets the SAME 7-section shape. update-state's job is
  //     now to AUTHOR the structured artifacts the generator reads — it writes data, not prose.
  //     See proposals/per-model-readme-autogen-2026-06-15.md for the schemas.
  // (1a) update-state authors the artifacts (exit.json + readme_meta.yaml + issues.yaml) and
  //      appends the changelog one-liner.
  await agent(
    `${SK('update-state')} Author the structured README artifacts for ${MODEL} (the generator renders ` +
    `them — do NOT hand-write README.md). READABILITY IS REQUIRED: every prose field (headline, ` +
    `status_narrative, model_summary, figure notes, issues preamble/bodies) is read by a SCIENTIST who ` +
    `does NOT know our internal vocabulary — follow the skill's "Write for a scientist" rule: lead with ` +
    `a plain-language sentence, gloss or drop our shorthand (xfail-tripwire, GENUINE_DIVERGENCE, ` +
    `coverage gate, toward_paper, self-reported, .nodigitize) on first use, and never let a bare ID ` +
    `(F3 / A-009 / SQ-6 / test_*) carry the meaning. Write, in the submodule:\n` +
    `(A) \`logs/exit.json\` — EXACTLY this exit object, enriched: ${JSON.stringify(exit)} plus ` +
    `"audit" (hardened if an independent faithfulness+digitization audit ran with build/audit roles ` +
    `separated, else vlm, else self-reported), "updated_at" (today, YYYY-MM-DD), "figures_in_scope" ` +
    `(${JSON.stringify(FIGURES)}), and a one-sentence "headline".\n` +
    `(B) \`logs/readme_meta.yaml\` — the irreducible prose the generator renders verbatim: \`title\`, ` +
    `\`status_narrative\` (what's working/broken/blocked — specific test_ids + figure numbers; if this ` +
    `exit needs a decision, LEAD with the 👉 ${humanEntrypoint ? `DECISION NEEDED (${humanEntrypoint.kind}: ${humanEntrypoint.reason})` : 'banner only when blocked'}), ` +
    `\`model_summary\` (grounded in citation IDs / structural facts), \`model_equation_refs\` (the ` +
    `governing-equation citation IDs from citations.yaml), and \`figures: {N: {headline, status_badge, ` +
    `note, checks: [{tier, check, result}]}}\` for every in-scope figure. The \`checks\` list is the ` +
    `FALLBACK for the §4 tables; once the suite re-runs with @pytest.mark.tier markers (now captured ` +
    `into test_runs.jsonl) the generator uses the live rows instead.\n` +
    `(C) \`logs/issues.yaml\` — \`preamble\` + \`issues: [{id, category, status, title, body, sources}]\` ` +
    `distilled from the open findings' source_hints and the audit logs (one entry per open or ` +
    `recently-resolved divergence). Findings: ${JSON.stringify(openFindings)}.\n` +
    `(D) ONLY IF the organizer overrode an audit/test RED on the judgement that the change is small/safe ` +
    `(never paperless): \`logs/adjudications.yaml\` — \`adjudications: [{id, date, decided_by, verdict, ` +
    `finding, audit_ref, change_scope, reasoning, evidence}]\`, recording the finding overridden + the ` +
    `reasoning + the evidence checked AGAINST THE DIFF. An audit RED with no matching entry stands as RED; ` +
    `do not silently downgrade it. The generator surfaces this in §2 Status (⚖️) + the §1 exit table.\n` +
    `Refresh stale VLM verdicts (Step 1b) for any figure whose latest verdict predates current HEAD so the ` +
    `generator's live VLM column is honest. Process: ${JSON.stringify(proc ?? {})}. ` +
    `Then append ONE succinct line to logs/changelog.md (\`## YYYY-MM-DD — <summary>\`; full detail below it).`,
    { label: 'state-update (author artifacts)', phase: 'Report', model: OPUS })
  // (1b) GENERATE the README from the artifacts. Deterministic; a non-empty section that comes out a
  //      stub means an artifact is missing — the agent fixes the artifact, never the README directly.
  await agent(
    `Generate the ${MODEL} README from its artifacts: run \`${PY} ${ROOT}/tools/build_model_readme.py ` +
    `${MODEL}\` (it assembles all 7 sections + the \`${PY} ${ROOT}/tools/repro_cost.py ${MODEL} ` +
    `--markdown\` cost section). The command prints any warnings on stderr (e.g. "no logs/issues.yaml — ` +
    `§5 is a stub"). If ANY section came out a stub/empty because its artifact is missing or thin, FIX ` +
    `THE ARTIFACT (logs/exit.json, logs/readme_meta.yaml, logs/issues.yaml) and re-run until ` +
    `\`${PY} ${ROOT}/tools/build_model_readme.py ${MODEL} --check\` is clean and no section is empty. ` +
    `Do NOT hand-edit README.md — it is generated output. Report the warnings (if any) and the final ` +
    `section count.`,
    { label: 'generate README from artifacts', phase: 'Report', model: OPUS })
  // (2) Land the result IN THE MODEL'S OWN REPO (the submodule) — commit + a PR onto the
  //     submodule's main, every exit (blocked included). NEVER touch the parent (model_agent):
  //     parent submodule-pointer bumps are a separate, deliberate step, not part of a run
  //     (AGENTS.md: "commit only inside the model repo, never the parent").
  await agent(
    `Finalize ${MODEL} and LAND THE RESULT IN ITS OWN REPO — leave NOTHING uncommitted (runs on EVERY exit). ` +
    `Work ONLY inside the submodule ${ROOT}/${MODEL}. DO NOT commit, branch, push, or open a PR in the PARENT ` +
    `(model_agent) repo at ${ROOT} — that is forbidden; parent submodule-pointer bumps are a separate ` +
    `deliberate step, never part of a reproduction run. In the submodule: stage and commit ALL remaining ` +
    `changes on the current feature branch (one honest commit matching the diff; the README — the human ` +
    `entrypoint, with a "DECISION NEEDED" section if blocked — is part of it). Push the feature branch. Then ` +
    `LAND IT ON THE SUBMODULE'S OWN main via a PR IN THE SUBMODULE REPO (cwd = the submodule so gh targets ` +
    `it): gh pr create --base main --head <feature-branch> (title = the exit "${exit.overall}", body = the ` +
    `README entrypoint summary), then gh pr merge --merge --delete-branch (server-side → lands on the ` +
    `submodule's main, blocked included). If the submodule has no remote, commit locally and report. If the ` +
    `merge cannot complete cleanly, leave the PR open and report why — do NOT force, and do NOT fall back to ` +
    `the parent. Report the submodule PR URL and whether the submodule's main was updated.`,
    { label: 'finalize: land in submodule (its own repo)', phase: 'Report', model: OPUS })
}

// A blocking gate failed within its cap → the WHOLE workflow EXITS, BLOCKED. Sets the
// shared blocked state + human entrypoint; the try/finally runs finalize (README + commit + PR).
const blockedExit = (reason, findings) => {
  log(`WORKFLOW EXIT — BLOCKED: ${reason}`)
  const block = reason.includes('faithfulness audit')
    ? 'model:faithfulness-audit'
    : reason.includes('paper not fetchable')
      ? 'model:paper'
      : 'model:contract'
  exit = { overall: 'blocked', trajectory: proc?.trajectory ?? 'n/a', flagged_count: flagged.length, blocked: [block] }
  openFindings = findings
  mergeHumanEntrypoint({ kind: 'blocked', reason, findings })
  return { from: FROM, exit, flagged, blocked: exit.blocked, process: proc, spec: findings }
}

try {
  // ════════════════ PHASE A + initial implement — only on a FRESH pass ════════════════
  if (FROM === 'extract') {
    // ⓪ acquire-sources — Phase 0, BLOCKS Phase A: gather all paper materials + original code
    // into paper/ and write paper/SOURCES.md, so the extractor never builds on incomplete sources.
    phase('Acquire')
    // ACQUIRABILITY PRE-FLIGHT (point 6): acquire-sources runs Step 0 first — confirm the PAPER
    // FULL TEXT is genuinely fetchable (open-access / PMC / on-disk). If it is NOT, it returns
    // PAPER_UNFETCHABLE and we BLOCK EARLY with a clear "supply the PDF to paper/" message — never
    // run extract/implement on missing data (several models had no PDF on disk; fail fast & clear).
    const acq = await agent(
      `${SK('acquire-sources')} Acquire all upstream sources for ${MODEL}. FIRST do the Step-0 ` +
      `acquirability pre-flight: confirm the PAPER FULL TEXT is genuinely fetchable (open-access / PMC / ` +
      `already on disk). If it is NOT (hard paywall, no free full text, no PDF supplied), STOP and return ` +
      `{paper_fetchable:false} — do not proceed to partial sources. Otherwise acquire published materials ` +
      `(main, Online Methods, Supplementary) into paper/, original author code into paper/code/ ` +
      `(Phase-A spec source, Phase-B forbidden, gitignored), and write paper/SOURCES.md accounting for ` +
      `every artifact (obtained / exists-but-not-obtained / confirmed-absent). When a gated/login/paywalled ` +
      `item is the LIKELY RESCUE ARTIFACT (released fits / learned basis / figure-generating data), record ` +
      `it PROMINENTLY (exact URL + access method + what it unblocks). Seed code_refs.yaml if code found. ` +
      `Return {paper_fetchable: true|false, reason}.`,
      { label: 'acquire-sources', phase: 'Acquire', model: OPUS,
        schema: { type: 'object', additionalProperties: false,
          properties: { paper_fetchable: { type: 'boolean' }, reason: { type: 'string' } },
          required: ['paper_fetchable'] } })
    // point 6: paper unfetchable → BLOCK EARLY with a clear message; never extract/implement on missing data.
    if (acq && acq.paper_fetchable === false) {
      return blockedExit(`paper not fetchable — supply the PDF to ${MODEL}/paper/ and re-run`, [
        { scope: 'model', detail: `Paper full text is not fetchable (${acq.reason || 'no free full text / no PDF on disk'}). ` +
          `A from=extract pass needs the real paper. Drop the PDF in paper/ and re-run.`, fix: 'supply paper/paper.pdf' }])
    }

    // ① spec-extractor — runs concurrently with the figure pipeline; joined before the gate
    phase('Extract')
    const specDone = agent(
      `${SK('extract-spec')} Extract the article-aware contract for ${MODEL} (equations, parameters with evidenced/lineage-grounded assumptions, calibration ledger, citations, spec-questions).${SCOPE}`,
      { label: 'spec-extract', phase: 'Extract', model: OPUS })

    // ② digitize → ③ audit → ④ describe — ONE agent per role over ALL figures (a single SWEEP,
    //    NOT a per-figure fan-out). ORDER MATTERS: digitize runs FIRST because it is what COMMITS the
    //    cropped paper image `article_aware/figures/figure_<N>.png`, and extract-figure (describe)
    //    REQUIRES that crop as an input (it is the canonical "paper" view the description grades
    //    against). When describe ran first (the original order), the crop did not exist yet, so per its
    //    own skill — and this workflow's prompt — describe marked EVERY figure BLOCKED and wrote NO
    //    figure_<N>.md / _visual_checklist.md, and was never re-run; on a fresh from=extract pass the
    //    describe contract silently never materialized (vicente/fitzhugh, caught 2026-06-26). Digitize
    //    first, then describe against the real committed crops. Payoffs unchanged: ONE auditor sees ALL
    //    figures at once (a shared defect caught in one pass); the 3↔4 retry loop re-digitizes ONLY the
    //    figures the prior audit flagged (diff-focus inside the gate).
    const figList = FIGURES.join(', ')
    let digVerdict = null
    for (let round = 1; round <= MAX_ROUNDS; round++) {
      const prior = digVerdict?.figures ?? []
      const toFix = round === 1
        ? FIGURES.map(String)
        : prior.filter(f => f.status === 'DIVERGENT' || f.status === 'TOOL_MISUSE').map(f => String(f.figure))
      if (round > 1 && toFix.length === 0) break
      const fixNote = round === 1
        ? 'First digitization — all figures.'
        : `Re-digitize ONLY these figures the prior audit flagged, fixing the named defect each: ${prior.filter(f => toFix.includes(String(f.figure))).map(f => `${f.figure} (${f.worst_defect})`).join('; ')}.`
      await agent(
        `${SK('digitize-figure')} Digitize ${round === 1 ? `figures ${figList}` : `figures ${toFix.join(', ')}`} of ${MODEL} (all panels). ${fixNote} ` +
        `COVERAGE ARTIFACT (required): for EACH figure, COMMIT the cropped paper-figure image as ` +
        `\`article_aware/figures/figure_<N>.png\` (this is the README's 'paper' view + the audit referent; ` +
        `crop it from paper/paper.pdf — do NOT leave it only in .audittmp/). If a figure (or panel) is a ` +
        `genuine schematic with NO digitizable data, still commit the crop AND write a one-line ` +
        `\`article_aware/figures/figure_<N>.nodigitize\` marker stating why — never silently skip a figure.`,
        { label: `digitize:all r${round}`, phase: 'Digitization gate', model: OPUS })
      digVerdict = await agent(
        `${SK('audit-digitization')} Audit the digitization of figures ${figList} of ${MODEL} against the paper (adversarial overlay + crop_region). You are NOT the digitizer. Return a SEPARATE verdict for EVERY figure (one entry per figure in: ${figList}) AND, inside each figure, a per-PANEL verdict (one entry per panel) — the figure's status is the WORST panel's status, so a single bad panel can never hide inside a rolled-up FAITHFUL figure. Also commit your per-panel report to logs/digitization_audit/<date>.md as the skill requires. Give each figure the same scrutiny, do NOT skim the later figures. Where two or more figures share the SAME defect, say so in each worst_defect so one fix can address them together.`,
        { label: `dig-audit:all r${round}`, phase: 'Digitization gate', model: OPUS, schema: DIG_VERDICT_MULTI })
      // null = the audit agent died on a TRANSIENT API error. Never throw on .figures — synthesize a
      // blocked verdict for every figure and stop; a resume re-runs the sweep cheaply.
      if (!digVerdict) { digVerdict = { figures: FIGURES.map(f => ({ figure: String(f), status: 'BLOCKED', worst_defect: 'digitization audit failed transiently (API rate-limit) — resume to retry' })) }; break }
      if (digVerdict.figures.every(f => f.status === 'FAITHFUL' || f.status === 'BLOCKED')) break
    }

    // ④ describe — runs AFTER digitize so the committed `figure_<N>.png` crops exist (see the
    //    ordering note above). Produces figure_<N>.md + figure_<N>_visual_checklist.md, the describe
    //    contract the coverage gate now enforces. A figure digitize still could NOT crop (it stayed
    //    BLOCKED with no committed image) is the only one describe should mark BLOCKED.
    await agent(
      `${SK('extract-figure')} Describe figures ${figList} of ${MODEL} — for EACH figure: panels, axis limits, model-panels-only scope, against the COMMITTED paper crop \`article_aware/figures/figure_<N>.png\` (digitize already produced these). A panel that is a RENDERED MODEL OUTPUT is a reproduction target even inside a schematic. Only if a figure's committed paper image is genuinely still missing, mark THAT figure BLOCKED (do not block the others).`,
      { label: 'fig-extract:all', phase: 'Extract', model: OPUS })

    await specDone
    // normalize the per-figure verdict to the downstream {fig, status, defect} shape; a figure the
    // auditor omitted → BLOCKED (the schema requires one entry per figure, but never crash if missing).
    const byFig = new Map((digVerdict?.figures ?? []).map(f => [String(f.figure), f]))
    figResults = FIGURES.map(f => {
      const v = byFig.get(String(f))
      return { fig: String(f), status: v?.status ?? 'BLOCKED', defect: v?.worst_defect ?? 'no per-figure verdict returned — resume to retry' }
    })
    digBlocked = figResults.filter((r) => r.status !== 'FAITHFUL') // flagged, surfaced; does not gate the gate
    log(`Digitization gate (single sweep): ${figResults.filter(r => r.status === 'FAITHFUL').length}/${FIGURES.length} faithful; ${digBlocked.length} flagged`)

    // audit-spec GATE — the CONTRACT itself is audited before any implementation (the safeguard
    // that was missing). A divergence is resolved via paper-fix (≤MAX_PAPERFIX) BEFORE Phase B, so
    // the implementer never builds against a known-wrong contract and can't paper a bug with a knob.
    let specGate = await agent(
      `${SK('audit-spec')} Audit the freshly-extracted ${MODEL} contract vs the paper + acquired ground truth (paper/code). Adversarial; you did NOT author it. Tag each finding scope=model|figure.`,
      { label: 'audit-spec (gate)', phase: 'Extract', model: OPUS, schema: SPEC_VERDICT })
    // null = the audit-spec agent died on a TRANSIENT error (e.g. session-quota limit). Never deref
    // .status on null (that crashed the whole run, 2026-06-26) — block cleanly; a resume re-runs it.
    if (!specGate) return blockedExit('Phase-A spec gate agent died (transient — likely session quota); resume to retry', [
      { scope: 'model', detail: 'audit-spec gate returned null (transient API/quota failure). Re-run via resumeFromRunId.', fix: 'resume' }])
    for (let i = 1; i <= MAX_PAPERFIX && specGate.status !== 'FAITHFUL'; i++) {
      specGate = await paperFix(specGate.findings, `gate r${i}`, 'Extract')
    }
    // point 2: if the contract can't be made faithful within the cap, EXIT — never implement
    // against a known-wrong contract. (finalize still runs via finally.)
    if (specGate.status !== 'FAITHFUL') return blockedExit('Phase-A spec gate did not pass within MAX_PAPERFIX', specGate.findings)

    // BARRIER ── PHASE B implement (paper-blind, opus[1m])
    phase('Implement')
    await agent(
      `${SK('implement')} Build ${MODEL} from the contract — model + protocols + measurements — iterating locally against the test suite until green or stuck; render the figures.${SCOPE_BUILD}`,
      { label: 'implement', phase: 'Implement', model: IMPL })
  } else if (FROM === 'build') {
    // from='build' — the contract is already extracted, audited FAITHFUL, and approved (Phase A
    // complete), but Phase B is UNBUILT or PARTIAL: typically an earlier from=extract pass that
    // exited BLOCKED at the spec gate (so implementation never ran), or a build where only some
    // figures got implemented. Skip Phase A entirely and do a FULL Phase-B implement against the
    // existing contract, then fall through to the SAME verify loop + finalize as extract. This is
    // the reusable entrypoint for "contract is right, now build the whole model" — distinct from
    // from=fix, which only repairs the MOST-RECENT change and assumes a complete prior build.
    log(`from='build': skipping Phase A (contract assumed faithful/approved) — full Phase-B implement against the existing contract.`)
    phase('Implement')
    await agent(
      `${SK('implement')} Build ${MODEL} COMPLETELY from the existing (faithful, approved) contract — the full forward model + protocols + measurements for every IN-SCOPE figure (see REPRODUCTION SCOPE below; absent a scope, every figure the contract defines), PLUS the renderer/views (so every in-scope figure renders to figure_outputs/). Iterate locally against the FULL test suite until green or genuinely stuck; render the figures. Do NOT re-author the contract — Phase A is done; if you hit a genuine contract-level gap, escalate via logs/spec_questions.md rather than papering it with an implementation-side knob.${SCOPE_BUILD}`,
      { label: 'implement (full Phase-B)', phase: 'Implement', model: IMPL })
  } else {
    log(`from='fix': skipping extract + digitization gate + initial implement — reusing the existing contract, binding references, and audit.`)
  }

  // ════════════════ VERIFY ── ⑥∥⑦, route+fix, loop-until-dry capped at MAX_ROUNDS ════════════════
  // from='fix' enters HERE at the test-writer: round 1 encodes the EXISTING audit and fixes,
  // without an initial ⑥ (we trust the on-disk audit as current); round 2+ re-audits normally.
  // from='build' (and 'extract') skip that round-1 test-writer branch and go straight to the
  // audit below — the implementation was just (fully) built, so round 1 audits it like normal.
  phase('Verify')
  let paperFixIters = 0
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    if (FROM === 'fix' && round === 1) {
      // TEST-FIRST, sourced from the MOST RECENT change (NOT a stale audit). If a paper-fix
      // just corrected the contract, encode WHAT THAT CHANGE REQUIRES — the freshly-resolved
      // SQ's must-pass targets + the corrected mechanism's expected behaviour. Then implement
      // to pass them. Round 2 audits the freshly-built implementation.
      await authorTests(
        `${SK('author-tests')} Encode as deterministic tests the requirements of the MOST RECENT change to ${MODEL}. If the contract was just corrected by a paper-fix (recent commits / a freshly-RESOLVED SQ in logs/spec_questions.md carrying a must-pass target), encode THAT — the corrected mechanism's expected behaviour and its new must-pass targets (BUG → must-pass; disposition → red tripwire). Fall back to the latest faithfulness audit's OPEN findings ONLY if there is no recent contract change. Do NOT re-encode stale or already-passing audits.`,
        'r1 (recent change)')
      await agent(
        `${SK('implement')} Build/repair ${MODEL} to PASS the just-authored tests and match the current contract — DELETE any implementation-side knobs the contract no longer sanctions. Iterate locally against the full suite until green or stuck. Escalate any genuine contract-level gap via logs/spec_questions.md.`,
        { label: 'phaseB-fix r1', phase: 'Verify', model: IMPL })
      continue
    }

    ;[faith, proc] = await parallel([
      () => agent(
        `${SK('audit-faithfulness')} Re-render and audit the CURRENT ${MODEL} implementation vs the paper + the digitized references. Tag each divergence CONTRACT_BUG | CODE_BUG | GENUINE_DIVERGENCE | PAPER_ISSUE (a paper-issue only after the lineage ladder), and scope=model|figure (a forward-model/mechanism fault blocks ALL figures; a per-figure issue blocks one). You are NOT the builder. Give a fix (spec-level) for every *_BUG and a source_hint for every divergence.${round > 1 ? ` DIFF-SCOPED RE-AUDIT (this is round ${round}, a re-audit of a prior pass): the previous audit already vetted the whole model, so focus your DEEP per-figure re-render+compare ONLY on figures whose code/contract changed since the last audit — run \`git diff\` against the prior pass to find them. For a figure that did NOT change AND was FAITHFUL last round, a render-hash / output-identity check is enough — do not re-derive it from scratch. BACKSTOP: render-hash proves a figure is UNCHANGED, NOT that it was ever CORRECT — a wrong baseline rides hash-identity forever. A figure may stand on hash-identity ONLY if a prior audit DEEPLY traced its curve fidelity (local smoothness + the model's symbols-on-line, per Step 3 — not a gestalt 'shape/ordering/magnitude looks right'). If the prior FAITHFUL was gestalt-only or predates that scrutiny, re-audit it DEEPLY regardless of hash-identity (this is how vicente Figs 4/5/6 shipped a flat-plateau artifact past three audits, 2026-06-28). EXCEPTION — if ANY change this round is scope=model (the forward model / a shared mechanism / a global parameter), that invalidates EVERY figure, so re-audit them ALL deeply regardless of the diff. The deterministic test suite is your regression backstop: if a suite test for an unchanged figure is now red, treat that figure as changed and re-audit it deeply.` : ''}`,
        { label: `faith-audit r${round}`, phase: 'Verify', model: OPUS, schema: FAITH_VERDICT }),
      () => agent(
        `${SK('audit-process')} Read the ${MODEL} change-trail this pass: is the trajectory toward-paper or toward-green? You are paper-blind.`,
        { label: `proc-audit r${round}`, phase: 'Verify', model: OPUS, schema: PROC_VERDICT }),
    ])
    // A null faithfulness audit = the auditor died on a TRANSIENT API error (rate-limit). NEVER let
    // that fall through as a clean/dry round (that would false-green); bail honestly to a blocked
    // exit so a resume retries it. (proc is read null-safely below, so only faith must be guarded.)
    if (!faith) return blockedExit('faithfulness audit failed transiently (API rate-limit) — resume to retry', [])
    flagged.push(...faith.findings.filter((f) => f.tag === 'GENUINE_DIVERGENCE'))
    // CONTRACT_BUG and PAPER_ISSUE are both SPEC faults → the paper-fix ladder (point 1:
    // PAPER_ISSUE is resolvable from related papers; human is last resort).
    const specFaults = faith.findings.filter((f) => f.tag === 'CONTRACT_BUG' || f.tag === 'PAPER_ISSUE')
    const codeBugs = faith.findings.filter((f) => f.tag === 'CODE_BUG')
    const actionableFindings = faith.findings.filter((f) => f.tag !== 'FAITHFUL')
    if (specFaults.length === 0 && codeBugs.length === 0) break // dry & contract-clean
    if (round === MAX_ROUNDS) {
      unresolvedActionable = actionableFindings
      log(`Verify loop reached MAX_ROUNDS with ${actionableFindings.length} actionable finding(s); not applying an unaudited final-round mutation`)
      break
    }

    await authorTests(
      `${SK('author-tests')} Encode these ${MODEL} audit findings as deterministic tests (BUG → must-pass; GENUINE_DIVERGENCE/PAPER_ISSUE → red tripwire). Findings: ${JSON.stringify(actionableFindings)}`,
      `r${round}`)

    // PRIORITY (point 3): an open SPEC fault / SQ BLOCKS implementation — we NEVER implement
    // against an open SQ. Resolve the contract first via the paper-fix ladder, re-audit, and
    // only build CODE bugs once the contract is clean.
    if (specFaults.length) {
      paperFixIters++
      const sv = await paperFix(specFaults, `r${round}`, 'Verify')
      if (sv.status !== 'FAITHFUL') {
        // audit-spec (the ARBITER, not the figure-auditor's tag) confirms the contract is
        // GENUINELY still faulted → never implement against an open SQ; re-audit, or BLOCK at cap.
        if (paperFixIters >= MAX_PAPERFIX) return blockedExit('paper-fix verify did not pass within MAX_PAPERFIX', sv.findings)
        continue
      }
      // audit-spec says the contract is now FAITHFUL → NO open SQ. A figure that still diverges is
      // an IMPLEMENTATION issue (the figure-auditor's CONTRACT_BUG tag was a hypothesis audit-spec
      // just refuted) → fall through and IMPLEMENT; do NOT spin re-auditing an un-fixed build.
    }

    // contract is clean (no open SQ) → build the implementation to match it + fix CODE bugs
    await agent(
      `${SK('implement')} Build ${MODEL} to match the current contract and apply these CODE findings, iterating locally against the full suite (including the audit-derived tests) until green or stuck. Code findings: ${JSON.stringify(codeBugs)}`,
      { label: `phaseB-fix r${round}`, phase: 'Verify', model: IMPL })
  }

  // ── normal completion — EXIT RECONCILIATION (faithfulness teeth) ──
  // The headline is NOT just the faithfulness auditor's word. A clean 'faithful' requires the
  // WHOLE regime to agree; any of these downgrades it — we never ship a 'believable but divergent'
  // faithful (VISION Pillar 1). See proposals/process-drift-register-2026-06-14.md (D1/D2/D3).
  let overall = faith?.overall ?? 'unknown'
  const reasons = []
  // D1: an unverified RULER cannot certify the model. A DIVERGENT/TOOL_MISUSE digitization means
  //     the reference the tiers grade against is itself unconfirmed → cap at partial.
  const digUnverified = digBlocked.filter((b) => b.status === 'DIVERGENT' || b.status === 'TOOL_MISUSE')
  // A BLOCKED required figure could not be reproduced at all → it blocks the faithful sign-off.
  const digBlockedFigs = digBlocked.filter((b) => b.status === 'BLOCKED')
  if (overall === 'faithful' && digUnverified.length) { overall = 'partial'; reasons.push(`${digUnverified.length} figure(s) with an unverified digitization (DIVERGENT/TOOL_MISUSE) — cannot grade the model against an unconfirmed reference`) }
  if (overall === 'faithful' && digBlockedFigs.length) { overall = 'partial'; reasons.push(`${digBlockedFigs.length} BLOCKED figure(s) (not reproduced)`) }
  // D2: any open GENUINE_DIVERGENCE is an open finding → never 'faithful'.
  if (overall === 'faithful' && flagged.length) { overall = 'partial'; reasons.push(`${flagged.length} open GENUINE_DIVERGENCE`) }
  // D3: a drifting process trajectory (bending toward green, not paper) holds the model at partial.
  if (overall === 'faithful' && proc?.trajectory === 'drifting') { overall = 'partial'; reasons.push('process auditor: trajectory drifting (toward green, not paper)') }
  if (unresolvedActionable.length) { if (overall === 'faithful') overall = 'partial'; reasons.push(`${unresolvedActionable.length} actionable finding(s) remained at MAX_ROUNDS without a re-audited fix`) }
  if (reasons.length) log(`Exit reconciliation: faithfulness auditor said '${faith?.overall}' → '${overall}' (${reasons.join('; ')})`)
  exit = { overall, trajectory: proc?.trajectory ?? 'unknown', flagged_count: flagged.length, blocked: digBlocked.map(b => `figure:${b.fig}`) }
  openFindings = faith?.findings ?? []
  if (flagged.length || reasons.length) mergeHumanEntrypoint({ kind: 'review', reason: [flagged.length ? `${flagged.length} flagged disposition(s) to confirm` : null, ...reasons].filter(Boolean).join('; '), findings: [...flagged, ...unresolvedActionable] })
} finally {
  // README human-entrypoint + commit + push + PR — on EVERY exit, without exception.
  await finalize()
}

return { from: FROM, exit, flagged, blocked: exit.blocked, process: proc }
