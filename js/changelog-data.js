/* Ascii-arti — changelog data (shared by studio dialog and website) */
window.AA_CHANGELOG = {
  version: '1.4.0',
  entries: [
    {
      version: '1.4.0', date: '2026-12-07', tag: 'current',
      items: [
        'Full release of the Ascii-arti studio: 14 brushes with pressure-aware auto opacity and auto size.',
        'Selection suite: rectangular marquee, freehand lasso, magic wand (color / char / both, contiguous or global) with add, subtract and intersect modes.',
        'True colour HSV picker with hex + RGB entry, palette import/export (.gpl), recent colours and quick ramps.',
        'Gradient tool with linear, radial and angular modes — colour or shaded character output.',
        'Image → ASCII converter with 9 style presets, brightness/contrast/gamma, Bayer dithering and 4 colour modes.',
        'Reference images: drop or import photos behind the grid for tracing.',
        'Layer system with opacity, blend modes, visibility, locking, duplicate, merge down and flatten.',
        'Export PNG, SVG, HTML, ANSI (truecolor), plain text and editable project JSON; copy as text/HTML/PNG.',
        'Import projects, text, ANSI art, palettes and images. Autosave with local restore.',
        'On-canvas text tool, flood fill, stamps, shape tools and a full adjustment/filter menu.',
        'Update log, getting-started guide and complete shortcut reference.'
      ]
    },
    {
      version: '1.3.0', date: '2026-12-06', tag: 'beta',
      items: [
        'Touch-first input pipeline: one finger draws, two fingers pan/zoom, two-finger tap undoes, three-finger tap redoes.',
        'Pressure and velocity sampling from Apple Pencil and styluses; safe-area aware layout for notched devices.',
        'Zoom slider, fit-to-view and pinch zoom around the cursor.',
        'Mobile quick-action bar with undo, redo, colour swap and panel toggle.'
      ]
    },
    {
      version: '1.2.0', date: '2026-12-05', tag: 'beta',
      items: [
        'Undo/redo history with labelled steps and a jumpable history panel.',
        'Brush engine: spacing, scatter, hardness, flow and per-brush colour modes (palette jitter, gradient pen, charset cycle).',
        'Character sets library: standard, blocks, braille, binary, matrix and more — plus custom character entry.',
        'Stencil stamps (star, frame, arrow, tree, skull…).'
      ]
    },
    {
      version: '1.1.0', date: '2026-12-04', tag: 'beta',
      items: [
        'Canvas renderer with checkerboard transparency, grid lines and marching-ants selections.',
        'Flood fill with tolerance, shape tools (line, rectangle, ellipse) with fill/stroke modes.',
        'Layer panel with thumbnails, blend modes and reference-image support.'
      ]
    },
    {
      version: '1.0.0', date: '2026-12-03', tag: 'initial',
      items: [
        'Initial architecture: document model, typed cell grid, settings store and menu system.',
        'Dark and light themes, responsive layout down to phone width.',
        'Favicons, web manifest and site structure.'
      ]
    }
  ]
};
