import React from 'react';
import { Image, View, StyleSheet } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';

// Desen, ekran içeriğinin üstüne çıkmaması için ayrı ve negatif katmanlı
// bir sarmalayıcı içinde çizilir. Android'de elevation sırası da sabitlenir.
export default function ThemePatternBackground({ opacity }) {
  const { theme } = useAppTheme();

  if (theme?.patternEnabled === false || !theme?.backgroundImage) return null;

  const imageOpacity = typeof opacity === 'number'
    ? opacity
    : (typeof theme?.patternOpacity === 'number' ? theme.patternOpacity : 0.85);

  return (
    <View pointerEvents="none" style={styles.backgroundLayer}>
      <Image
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
    </View>
  );
}

const styles = StyleSheet.create({
  backgroundLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: -1,
    elevation: -1,
  },
  image: {
    ...StyleSheet.absoluteFillObject,
  },
});
