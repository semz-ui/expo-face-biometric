import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

export const palette = {
  background: '#0e0f12',
  surface: '#1a1c21',
  text: '#ffffff',
  muted: '#c9ccd1',
  error: '#ff7b7b',
  accent: '#3b82f6',
  success: '#34d399',
  border: '#2c2f36',
};

export function Centered({ children }: { children: ReactNode }) {
  return <View style={[ui.screen, ui.centered]}>{children}</View>;
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  loading?: boolean;
};

export function Button({ label, onPress, secondary, disabled, loading }: ButtonProps) {
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        ui.button,
        secondary && ui.buttonSecondary,
        (pressed || inactive) && { opacity: 0.6 },
      ]}>
      {loading ? (
        <ActivityIndicator color={secondary ? palette.accent : '#fff'} />
      ) : (
        <Text style={[ui.buttonText, secondary && ui.buttonTextSecondary]}>{label}</Text>
      )}
    </Pressable>
  );
}

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.background, padding: 20, gap: 16 },
  centered: { alignItems: 'center', justifyContent: 'center' },
  title: { color: palette.text, fontSize: 22, fontWeight: '700', textAlign: 'center' },
  body: { color: palette.muted, fontSize: 15, textAlign: 'center' },
  error: { color: palette.error, fontSize: 15, textAlign: 'center' },
  actions: { gap: 10, alignSelf: 'stretch', paddingBottom: 8 },
  button: {
    backgroundColor: palette.accent,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
    minHeight: 52,
    justifyContent: 'center',
  },
  buttonSecondary: { backgroundColor: 'transparent', borderWidth: 1, borderColor: palette.accent },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  buttonTextSecondary: { color: palette.accent },
});
