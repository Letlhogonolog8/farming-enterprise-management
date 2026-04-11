// AgriFarm Enterprise Suite - Design System
export type ColorPalette = typeof colors;

export const darkColors = {
  primary: '#10b981',
  primaryLight: '#34d399',
  primaryDark: '#059669',
  primaryBg: '#064e3b',

  bg: '#0f172a',
  surface: '#1e293b',
  surfaceHover: '#334155',
  border: '#334155',
  borderLight: '#1e293b',

  text: '#f1f5f9',
  textSecondary: '#94a3b8',
  textTertiary: '#64748b',
  textInverse: '#0f172a',

  success: '#10b981',
  successBg: '#064e3b',
  warning: '#f59e0b',
  warningBg: '#451a03',
  error: '#ef4444',
  errorBg: '#450a0a',
  info: '#60a5fa',
  infoBg: '#1e3a5f',

  sidebarBg: '#020617',
  sidebarText: '#64748b',
  sidebarTextActive: '#ffffff',
  sidebarHover: '#0f172a',
  sidebarActive: '#059669',

  chart1: '#10b981',
  chart2: '#60a5fa',
  chart3: '#fbbf24',
  chart4: '#f87171',
  chart5: '#a78bfa',
  chart6: '#f472b6',
};

export const colors = {
  // Primary
  primary: '#059669',
  primaryLight: '#10b981',
  primaryDark: '#047857',
  primaryBg: '#ecfdf5',
  
  // Neutral
  bg: '#f8fafc',
  surface: '#ffffff',
  surfaceHover: '#f1f5f9',
  border: '#e2e8f0',
  borderLight: '#f1f5f9',
  
  // Text
  text: '#0f172a',
  textSecondary: '#475569',
  textTertiary: '#94a3b8',
  textInverse: '#ffffff',
  
  // Semantic
  success: '#10b981',
  successBg: '#ecfdf5',
  warning: '#f59e0b',
  warningBg: '#fffbeb',
  error: '#ef4444',
  errorBg: '#fef2f2',
  info: '#3b82f6',
  infoBg: '#eff6ff',
  
  // Sidebar
  sidebarBg: '#0f172a',
  sidebarText: '#94a3b8',
  sidebarTextActive: '#ffffff',
  sidebarHover: '#1e293b',
  sidebarActive: '#059669',
  
  // Charts
  chart1: '#059669',
  chart2: '#3b82f6',
  chart3: '#f59e0b',
  chart4: '#ef4444',
  chart5: '#8b5cf6',
  chart6: '#ec4899',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const fontSize = {
  xs: 10,
  sm: 12,
  md: 14,
  lg: 16,
  xl: 18,
  xxl: 22,
  xxxl: 28,
  display: 34,
};

export const borderRadius = {
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  full: 999,
};

export const shadows = {
  sm: {
    boxShadow: '0px 1px 2px rgba(15, 23, 42, 0.08)',
    elevation: 1,
  },
  md: {
    boxShadow: '0px 4px 8px rgba(15, 23, 42, 0.10)',
    elevation: 3,
  },
  lg: {
    boxShadow: '0px 10px 24px rgba(15, 23, 42, 0.14)',
    elevation: 5,
  },
};
