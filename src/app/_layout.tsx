import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { ActivityIndicator, useColorScheme } from 'react-native';

import { SessionProvider, useSession } from '@/auth/session';
import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { Centered } from '@/components/ui-kit';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <SessionProvider>
        <AppStack />
      </SessionProvider>
      <AnimatedSplashOverlay />
    </ThemeProvider>
  );
}

function AppStack() {
  const { state } = useSession();
  if (state.status === 'loading') {
    return (
      <Centered>
        <ActivityIndicator color="#fff" />
      </Centered>
    );
  }
  const signedIn = state.status === 'signedIn' || state.status === 'profileError';
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="index" />
        <Stack.Screen name="verify" options={{ gestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}
