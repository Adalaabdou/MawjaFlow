/**
 * Minimal design tokens for Phase 0.
 * Dark mode is out of scope until a real theme layer exists.
 */
export const colors = {
  background: '#F5F7FA',
  surface: '#FFFFFF',
  border: '#E4E7EC',
  text: '#101828',
  textMuted: '#667085',
  primary: '#208AEF',
  onPrimary: '#FFFFFF',
  success: '#12B76A',
  warning: '#F79009',
  danger: '#F04438',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
} as const;
