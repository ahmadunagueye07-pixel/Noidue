// Palette Noidue — reprise des maquettes.
export const colors = {
  cream: '#FDF7EE',
  creamWarm: '#FFF9F0',
  sand: '#EDE3D5',
  terracotta: '#C4663B',
  terracottaText: '#B05831',
  bordeaux: '#6E2434',
  rose: '#E9C3C0',
  sage: '#7E8F6E',
  gold: '#C9A86A',
  /** Gold on bordeaux. */
  goldLight: '#EBCB8B',
  /** The ground of something new; deeper, of what was chosen or brought back. */
  blush: '#F9ECE9',
  blushDeep: '#F3D9D3',
  ink: '#2B211E',
  inkSoft: '#4A3F3A',
  soft: '#6B5E57',
  white: '#FFFFFF',
} as const;

/** What cannot be touched yet: a colour of its own, still read (4.9:1). Never faded. */
export const off = { fill: colors.sand, text: colors.soft } as const;

export const radius = { card: 20, sheet: 28, pill: 999 } as const;

/** Zone tactile minimale (pt). */
export const TOUCH = 44;
