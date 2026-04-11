import { colors, darkColors } from './theme';
import { useAppStore } from './store';

export function useThemeColors() {
  const [state] = useAppStore();
  return state.darkMode ? darkColors : colors;
}
