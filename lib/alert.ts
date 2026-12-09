import { Alert as RNAlert, Platform, type AlertButton, type AlertOptions } from 'react-native';

/**
 * Drop-in replacement for React Native's `Alert`.
 *
 * react-native-web implements `Alert.alert` as a no-op, so on web every validation
 * message, error and confirmation dialog would silently disappear. On web we fall
 * back to the browser's `alert` / `confirm` dialogs; native platforms are unchanged.
 */
function alert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions): void {
  if (Platform.OS !== 'web') {
    RNAlert.alert(title, message, buttons, options);
    return;
  }

  if (typeof window === 'undefined') return;

  const text = message ? `${title}\n\n${message}` : title;
  const cancel = buttons?.find((b) => b.style === 'cancel');
  const actions = buttons?.filter((b) => b.style !== 'cancel') ?? [];

  // Informational alert (no choice to make): show it, then run the single button's handler.
  if (!cancel || actions.length === 0) {
    window.alert(text);
    (actions[0] ?? cancel)?.onPress?.();
    return;
  }

  // Confirmation: OK runs the primary action, Cancel runs the cancel handler.
  if (window.confirm(text)) {
    actions[0].onPress?.();
  } else {
    cancel.onPress?.();
  }
}

export const Alert = { alert };
