import { Alert, Platform } from 'react-native';

export interface AlertButton {
  text: string;
  style?: 'cancel' | 'destructive' | 'default';
  onPress?: () => void;
}

/**
 * Alert.alert multiplataforma: no nativo usa o diálogo do sistema;
 * na web usa window.confirm (o Alert do react-native-web não existiria na prática).
 */
export function showAlert(title: string, message?: string, buttons?: AlertButton[]): void {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons);
    return;
  }
  const lines = [title, message].filter(Boolean).join('\n\n');
  if (!buttons || buttons.length === 0) {
    window.alert(lines);
    return;
  }
  const positive = buttons.find((button) => button.style !== 'cancel' && button.onPress);
  const confirmed = window.confirm(lines);
  if (confirmed) {
    positive?.onPress?.();
  }
}
