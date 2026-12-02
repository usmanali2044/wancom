const brand = {
  brandDark: '#142f25',
  brandMint: '#bfe687',
  brandText: '#f6faef',
  gold: '#bd8a26',
};

export const light = {
  ...brand,
  mode: 'light' as const,
  bg: '#f3f6f4',
  card: '#ffffff',
  text: '#142e29',
  muted: '#5c6f68',
  border: '#d5e0da',
  soft: '#e7f2ec',
  accent: '#12634e',
  action: '#12634e',
  onAction: '#ffffff',
  teal: '#12634e',
  warm: '#f4efe4',
  danger: '#9a4036',
  onDanger: '#ffffff',
  warning: '#8a5a12',
  ok: '#0c6b45',
};

export const dark = {
  ...brand,
  mode: 'dark' as const,
  bg: '#101b1a',
  card: '#182624',
  text: '#edf5f0',
  muted: '#a8beb2',
  border: '#34463f',
  soft: '#273e34',
  accent: '#9ddbbd',
  action: '#9ddbbd',
  onAction: '#172f21',
  teal: '#9ace91',
  warm: '#342b21',
  danger: '#ffb4a9',
  onDanger: '#3e1e17',
  warning: '#f5c878',
  ok: '#bce68e',
};

export type Theme = typeof light | typeof dark;
