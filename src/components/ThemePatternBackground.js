import React from 'react';
import { Image, StyleSheet } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';

// Parent ekranlarında desen görselini doğrudan mutlak konumlu Image olarak
// çiziyoruz. ImageBackground'ın boş children ile Android native view
// ölçüm/katman davranışına bağlı kalmıyoruz.
export default function ThemePatternBackground({ opacity }) {
  const { theme } = useAppTheme();

  if (theme?.patternEnabled === false || !theme?.backgroundImage) return null;

  const imageOpacity = typeof opacity === 'number'
    ? opacity
    : (typeof theme?.patternOpacity === 'number' ? theme.patternOpacity : 0.85);

  return (
    <Image
      pointerEvents="none"
      source={theme.backgroundImage}
      resizeMode="cover"
      fadeDuration={0}
      onError={(event) => {
        console.warn(
          '[ThemePatternBackground] Görsel yüklenemedi:',
          theme?.backgroundKey || theme?.id || 'unknown',
          event?.nativeEvent?.error || 'unknown image error'
        );
      }}
      style={[styles.image, { opacity: imageOpacity }]}
    />
  );
}

const styles = StyleSheet.create({
  image: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 0,
    elevation: 0,
  },
});
