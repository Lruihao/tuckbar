---
name: TuckBar
description: Quiet, lightweight desktop controls with system typography.
colors:
  accent: '#76529e'
  accent-fg: '#fff'
  active: '#e7e0f3'
  selection: '#dcd0ee'
  dark-accent: '#bc9be6'
  dark-accent-fg: '#20172b'
  dark-active: '#3d334e'
  dark-selection: '#4d3b66'
  bg: '#fafafa'
  panel: '#f1f1f3'
  surface: '#fff'
  fg: '#292832'
  muted: '#6b6875'
  line: '#e5e3e9'
  hover: '#e9e7ed'
  dark-bg: '#222129'
  dark-panel: '#1c1b22'
  dark-surface: '#2b2934'
  dark-fg: '#eeedf2'
  dark-muted: '#aaa6b6'
  dark-line: '#393641'
  dark-hover: '#35313e'
  danger: '#b33440'
  dark-danger: '#f18a94'
  preview-light: '#f7f7f9'
  preview-dark: '#24212b'
  preview-dark-line: '#413d49'
  preview-line-light: '#d4d1dc'
  preview-line-dark: '#514b5e'
  preview-accent: '#b8a0d3'
typography:
  headline:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', sans-serif"
    fontSize: '38px'
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: '-0.025em'
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', sans-serif"
    fontSize: '30px'
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: '-0.025em'
  title-compact:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', sans-serif"
    fontSize: '25px'
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: '-0.025em'
  section:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', sans-serif"
    fontSize: '15px'
    fontWeight: 600
    lineHeight: 1.5
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', sans-serif"
    fontSize: '14px'
    fontWeight: 400
    lineHeight: 1.5
  control:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', sans-serif"
    fontSize: '13px'
    fontWeight: 500
    lineHeight: 1.5
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', sans-serif"
    fontSize: '12px'
    fontWeight: 400
    lineHeight: 1.5
  chrome:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', sans-serif"
    fontSize: '10px'
    fontWeight: 400
    lineHeight: 1.5
rounded:
  control: '6px'
  surface: '8px'
  emblem: '12px'
spacing:
  tight: '4px'
  small: '8px'
  compact: '12px'
  standard: '16px'
  inset: '20px'
  group: '24px'
  section: '28px'
  wide: '32px'
  page: '40px'
  page-settings: '48px'
  page-bottom: '56px'
components:
  button-primary:
    backgroundColor: '{colors.accent}'
    textColor: '{colors.accent-fg}'
    typography: '{typography.control}'
    rounded: '{rounded.control}'
    padding: '0 14px'
    height: '36px'
  button-secondary:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.fg}'
    typography: '{typography.control}'
    rounded: '{rounded.control}'
    padding: '0 14px'
    height: '36px'
  button-secondary-hover:
    backgroundColor: '{colors.hover}'
  button-text:
    textColor: '{colors.muted}'
    typography: '{typography.body}'
    height: '28px'
  navigation-item:
    textColor: '{colors.muted}'
    typography: '{typography.body}'
    rounded: '{rounded.control}'
    padding: '0 12px'
    height: '40px'
  navigation-item-current:
    backgroundColor: '{colors.active}'
    textColor: '{colors.fg}'
    rounded: '{rounded.control}'
  section-tab:
    textColor: '{colors.muted}'
    typography: '{typography.body}'
    padding: '0 4px 12px'
  select:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.fg}'
    typography: '{typography.body}'
    rounded: '{rounded.control}'
    padding: '0 28px 0 10px'
    height: '34px'
  switch:
    backgroundColor: '{colors.hover}'
    rounded: '{rounded.emblem}'
    width: '38px'
    height: '24px'
  switch-on:
    backgroundColor: '{colors.accent}'
    rounded: '{rounded.emblem}'
    width: '38px'
    height: '24px'
  appearance-preview:
    backgroundColor: '{colors.preview-light}'
    rounded: '{rounded.surface}'
    padding: '12px 16px'
    height: '90px'
  setting-row:
    textColor: '{colors.fg}'
    padding: '18px 0'
    height: '68px'
---

# Design System: TuckBar

## Overview

**Creative North Star: "Quiet Desktop Foundation"**

TuckBar uses a restrained desktop vocabulary: neutral surfaces, a lavender accent, aligned
controls and one system sans stack. Familiar operation and precision set the character. The interface
stays calm across system, light and dark appearance under varied desktop lighting.

The visual system is deliberately inexpensive to render. Local SVG geometry and ordinary CSS supply
identity; downloadable fonts, decorative imagery and continuous effects do not. Design metadata and
developer tooling stay outside browser and application runtime assets.

**Key Characteristics:**

- Neutral content with a distinct sidebar, caption and status strip.
- Lavender reserved for actions, selection, focus and the geometric application mark.
- Compact controls, divided rows and constrained content measures.
- Native window expectations, visible keyboard focus and responsive navigation.
- Flat surfaces and brief control-state motion with reduced-motion support.

This record merges the pinned direction with [the shipped stylesheet](src/styles.css) and
[components](src/main.ts). Welcome and appearance settings were observed at (1440 × 900) and
(390 × 844); dark tokens are source evidence, not a separate dark capture review.

## Colors

Cool greys establish structure; muted lavender gives actions and selection a consistent identity.
The frontmatter records exact source values. Unprefixed semantic tokens describe light appearance;
their `dark-` counterparts describe the same roles in dark appearance. Components resolve current CSS
properties so theme changes preserve meaning without creating a second component set.

[The sidecar](.impeccable/design.json) extends these tokens with component previews and metadata.
Its synthesized tonal ramps are design-panel aids, not an additional runtime palette.

### Primary

- **Lavender Accent** (`accent`, `dark-accent`): primary action, active icon, focus and brand mark.
- **Accent Foreground** (`accent-fg`, `dark-accent-fg`): text and switch thumb on the accent fill.
- **Lavender Wash** (`active`, `dark-active`): selected navigation and about emblem backing.
- **Text Selection** (`selection`, `dark-selection`): text highlighting with the current foreground.

### Neutral

- **Content Ground** (`bg`, `dark-bg`): the main scrollable working surface.
- **Shell Grey** (`panel`, `dark-panel`): caption, sidebar and statusbar; darker than content ground.
- **Control Surface** (`surface`, `dark-surface`): secondary buttons and native select fields.
- **Ink** (`fg`, `dark-fg`): headings, body text and active navigation labels.
- **Quiet Ink** (`muted`, `dark-muted`): hints, inactive navigation and version/status metadata.
- **Divider** (`line`, `dark-line`): row boundaries, control strokes and scrollbar thumb.
- **Hover Ground** (`hover`, `dark-hover`): neutral control feedback and unchecked switches.

Failures use `danger` and `dark-danger`. Close-caption hover uses the same danger fill with white text.
The six `preview-` colors belong only to the appearance sample: they depict the choices independently
of the current application theme.

**The Semantic Theme Rule.** Reuse current semantic CSS properties for ordinary UI; fixed preview
colors describe appearance choices only.

## Typography

The frontmatter records nominal default typography. User preferences can replace the local/system font
family, size, weight and italic style through `src/lib/appearance.ts`; headings retain their hierarchy,
and native chrome stays compact. These choices require no downloaded fonts. Missing fonts fall back to
the system family. `src/lib/settings.ts` owns preference defaults and normalization. Website presentation
has its own design record in `site/DESIGN.md`; screenshot spatial effects do not change the desktop shell.

**Display Font:** No separate ornamental display face.
**Body Font:** The operating system sans stack recorded in the frontmatter.
**Label/Mono Font:** The same stack; shortcut hints inherit it and version values use tabular numerals.

**Character:** Clear system typography makes the shell familiar across platforms and languages.
Weight, size and spacing establish hierarchy without a second family or decorative uppercase labels.

### Hierarchy

- **Headline:** larger example heading; falls to title size at the narrow breakpoint.
- **Title:** welcome heading; falls to compact title size at the narrow breakpoint.
- **Compact title:** settings and narrow welcome headings.
- **Section:** settings group headings; smaller subheadings use control size at semibold weight.
- **Body:** navigation, tabs, native selects and ordinary reading.
- **Control:** primary/secondary actions; settings labels use the same size at regular weight.
- **Label:** hints and visible version details; hints are constrained to (46ch).
- **Chrome:** subordinate statusbar and sidebar versions. This small size does not define reading or
  actions; shortcut hints sit between chrome and labels at (11px).

**The One Stack Rule.** Keep the system sans family for headings, text, controls and shortcut hints;
do not add bundled fonts or an ornamental display pairing.

## Layout

The shell is a caption/workspace/status stack. Caption height is (46px), statusbar (28px), and desktop
sidebar (216px). Main owns vertical scrolling while shell regions remain in place. Primary navigation
sits near the brand; settings sits at the bottom. macOS reserves (94px) at caption left for traffic lights.

Content measures include padding: welcome/example use (620px) and (100px 40px 56px) desktop insets;
settings use (744px) and (38px 48px 56px). These are observed surface variants, not requirements for
every future page. Settings rows align label and control, with a (68px) minimum height and (18px 0)
padding. Component height tokens represent minimums rather than clipping limits.

At a maximum width of (700px), the sidebar becomes a (68px) icon rail. Labels, versions and shortcut
hints hide visually while buttons retain accessible names; navigation targets increase to (44px)
minimum height. Page insets shrink and setting rows may wrap. At a maximum width of (440px), the
caption hides its page label and caption controls narrow to (32px). Welcome/example insets become
(44px 20px 36px); settings insets become (26px 18px 36px).

Appearance choices remain three columns. Preview heights change from (90px) to (76px), then (62px),
while gaps tighten from (14px) to (10px), then (8px). Selected state retains its outline at every size.

## Elevation & Depth

The system uses no shadows. Tonal shell separation, dividers, active fills and focus outlines provide
depth and state. There is no blur, canvas or GPU effect. The system appearance sample alone uses a
hard two-tone split to depict the choices; it is a literal preview rather than a general surface treatment.

**The Flat Shell Rule.** Establish hierarchy with tone, spacing and dividers; do not add decorative
shadow or blur layers to the inherited desktop shell.

## Shapes

Controls/navigation use control corners; appearance samples use surface corners, and the about emblem
uses emblem corners. Switch tracks share the larger radius to form a pill; their (16px) thumb has an
(8px) radius. Borders are (1px). Focused controls and selected appearance samples use a (2px) accent
outline offset by (3px).

Authored geometric SVG icons normally measure (15–21px) in controls, with (1.6px) rounded strokes and
joins. Welcome/example symbols are larger instances of the same geometry. Centre icons with text;
avoid glyph icons, stock icon packages, illustration and texture.

## Components

### Buttons

Compact and direct. Primary/secondary buttons share a (36px) minimum height, (0 14px) padding,
(16px) icon gap and control corners. Primary uses the accent pair and dims on enabled hover with
`brightness(.94)`. Secondary uses control surface and divider stroke, then hover ground. Text actions
use quiet ink, an underline offset by (4px), and a (28px) minimum height; hover restores ordinary ink.
Icon actions centre SVG in a (32px) minimum target.

Keyboard focus uses the accent outline. Disabled buttons/selects use `not-allowed` and opacity (.48),
with an explanation when a native action is unavailable. Only button color/background and switch-thumb
transform transition, for (150ms) with default CSS easing. System/application reduced motion removes
those transitions while retaining state changes.

### Inputs / Fields

The shipped field is a native select. It uses control surface, divider stroke and control corners with
a (34px) minimum height, (160px) maximum width and (0 28px 0 10px) padding. Preserve platform
interaction, accessible labels, focus and disabled treatment. No text field, chip or generic card has
been shipped or invented for this record.

### Navigation

Sidebar items have a (40px) minimum height and quiet ink. Hover uses ordinary ink on hover ground.
Current navigation uses active wash, medium label weight and accent icon. Section tabs use an accent
bottom stroke (2px) over a shared divider. Preserve `aria-current`, shortcut hints and labelled icon rail.

### Settings Rows and Switches

Divided rows align controls without nested cards. Hints use label type and quiet ink beneath the name.
Switches are labelled buttons with `role="switch"` and `aria-checked`. Track size is (38 × 24px), thumb
(16 × 16px), inset (3px), and checked travel (14px). Checked uses the accent pair; unchecked uses
hover ground and quiet ink.

### Appearance Choices

Restrained miniature surfaces explain appearance. Light/dark keep fixed colors; system shows a hard
(50/50) split. Three short rounded strokes imply interface content. Each button has `aria-pressed`,
an adjacent label and SVG icon; selection adds an accent outline and check. This does not introduce a
general card or gradient vocabulary.

### Caption and Status

macOS keeps native traffic lights; Windows/Linux use standard caption actions. Browser native actions
stay disabled with an explanatory title, while fullscreen uses the browser API. The caption is a drag
region with centred control icons. Status stays subordinate, with semantic failure text and retry.

Page navigation replaces old DOM and focuses the heading. Immediate settings changes retain control
focus and show actual save outcomes. Update notes appear only for a newer available release. The
welcome page leads directly to the example; settings remains a persistent navigation choice.

## Do's and Don'ts

### Do:

- **Do** keep ordinary surfaces and states bound to current semantic theme tokens.
- **Do** preserve native captions, system scrolling, text selection and visible keyboard focus.
- **Do** align controls with labels and use divided settings rows before introducing containers.
- **Do** retain accessible names and state when responsive navigation hides visible labels.
- **Do** keep brief control feedback compatible with both reduced-motion settings.
- **Do** keep design metadata, developer skills and tooling outside runtime assets.

### Don't:

- **Don't** add bundled fonts, icon libraries, illustration or texture to this desktop vocabulary.
- **Don't** use decorative gradients, shadows, blur, canvas or continuous background animation.
- **Don't** treat the literal system appearance split as permission for gradient decoration.
- **Don't** turn small status/version type into the default body or action size.
- **Don't** conceal unavailable native actions or report failed settings writes as successful.
- **Don't** add welcome choreography or idle timers, workers and network traffic for visual effects.
