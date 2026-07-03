# Skill: Audit Spec (Phase-A / contract auditor)

## Purpose

Independently audit the article-aware **contract** — `model_spec.yaml`,
`calibration.yaml`, `assumptions.yaml`, `citations.yaml`, `code_refs.yaml`,
`lineage_refs.yaml`, and the `pseudocode/` protocols — against the paper and the
acquired ground truth (`paper/`, `paper/code/`, SI). It catches **contract bugs**
— a wrong equation, a wrong pooling geometry, an untraceable or contradicted
value, a model-level fault mis-scoped as figure-level — **before they propagate
into figures**, where they get papered over with per-panel knobs.

This is the safeguard that was missing: today only rendered *figures* are
independently audited, so a wrong spec (e.g. a suppressive-pooling geometry that
doesn't match EQ-6) survives until it shows up as a figure symptom and gets
mis-fixed. `audit-spec` audits the contract itself.

**Two call sites, one skill:**
1. **Phase-A gate** — after `extract-spec`, before implementation.
2. **paper-fix verify** — after the paper-fix route corrects a spec from ground
   truth, this independently verifies the correction (builder ≠ auditor).

The auditor is **adversarial**: incentivized to FIND divergences, never to pass.
Read the actual sources, never a builder's summary. Never audit a contract you
authored.

## Inputs

- `article_aware/spec/*` and `article_aware/pseudocode/*` (the contract).
- `paper/` including `paper/code/` and SI — the auditor MAY read all of it (it is
  **not** a Phase-B implementer; the phase wall does not apply to an auditor).
- For the paper-fix-verify call: the diff under review and the SQ it claims to
  resolve.

## What to check

1. **Equation / mechanism fidelity.** Each `EQ-NNN` in `model_spec.yaml` matches
   the paper's equations and — where acquired — the code. *Open the cited source
   and compare operator-for-operator.* (This is the check that would have caught
   the A-006 wrong suppressive geometry.)
2. **Provenance integrity.** Every calibrated value's `source:` tag must (a)
   resolve — run `python -m neuromodels.framework.static_checks.check_citations
   <model>` — and (b) be *correct*: open the cited `C-NNN` passage / `CODE-NNN`
   file:line / `LINEAGE-NNN` ancestor entry and confirm it actually supports the
   value. A tag that resolves but doesn't support the value is a finding.
3. **Code-alone honesty.** Values tagged code-alone (`CODE-NNN`, no `C-NNN`) must
   be surfaced as *paper-insufficient*, not laundered as paper-resolved. Where a
   code value **contradicts** the paper (e.g. `IthetaWidth=360°` vs a Table-1
   `180°`), the tension must be stated explicitly. Run `neuromodels provenance`
   and sanity-check the code-alone set.
4. **No figure-fitting in the contract.** A model-level quantity must be ONE
   value, not a per-panel knob. A per-figure parameter that substitutes for a
   model mechanism (the `suppressive_drive_gain` antipattern) is a finding.
5. **`audited:false` residue.** List every load-bearing `audited:false` value —
   each is an open contract question (a latent SQ) and must block per the SQ gate.
6. **SQ dispositions.** An SQ marked `RESOLVED` must be genuinely resolved by
   paper/code/lineage with `human_resolution` set — not "RESOLVED" while
   `human_resolution: <pending>`.
7. **Scope correctness.** Is each fault scoped right — model vs figure? A
   model-level fault (shared forward model / core equation / `model.*`
   calibration) patched per-figure is itself a finding.
8. **Resolution ladder — walk R1→R6 before tagging genuinely-human.** Record which
   rungs you checked for each finding. An item may only reach HUMAN if all of
   R1–R6 fail, and must name a typed H-reason. "Routed to human" is frequently a
   MAX_PAPERFIX cap artifact — R&H's 4 contract divergences, denison's allocation
   law, and the DR-4C sign all dissolved under one adversarial pass at the author
   code.

   - **R1 — Released author code** (`paper/code/`): if it settles the value or
     behaviour, the resolver should apply it and cite `file:line`. Do NOT punt a
     code-settled question to the human.
   - **R2 — Paper-internal evidence**: text, caption, or figure. **When a plotted
     panel and prose conflict, the panel wins.** "About 4:1" prose vs a fitted
     ~11:1 figure: the figure is the resolution.
   - **R3 — Standard convention**: scale-invariance, `.nodigitize` for schematics,
     montage grid shape from the figure, "assert only what is reproducible."
   - **R4 — Mechanical**: stale doc line, duplicate ID, ledger status flip, stale
     audit → re-run at HEAD.
   - **R5 — Corpus papers** (`paper_candidates/`, ~200, pre-processed on disk):
     same-field models often state explicitly what the target paper assumes silently.
   - **R6 — Referenced papers** (target paper's bibliography, ONE HOP, by DOI/PMC):
     the cited paper often has the precise formula or parameter.

   → **HUMAN** only if R1–R6 all fail. Required typed reason: **H1** (irreducible
   absence), **H2** (cross-model shared convention), **H3** (genuine
   underdetermination), **H4** (scope/values call).

   **Critical guardrail:** R1 code resolves things the paper is *silent* on.
   Code-agreement may NEVER override what the paper's figure or text positively
   shows. Conflict between code output and a paper claim means the config or
   operating point is suspect — not the claim.

## Output

A structured verdict — `FAITHFUL` | `DIVERGENT` | `BLOCKED` — with findings
(each: what, where `file:line`, severity, and the fix or the SQ it should raise).
**Report-only**: write to `logs/spec_audit/<stamp>.md` and commit on the working
branch. Do **not** edit the contract — findings route to Phase A / the paper-fix
resolver, never fixed by the auditor.

## Rules

- Adversarial; default to finding issues (see the separate-builder-from-critic
  convention). A clean pass must be *earned* by reading the sources.
- Independent: never audit a spec you wrote.
- You MAY read `paper/` and `paper/code/`. A Phase-B implementer may not — you are
  not one.
