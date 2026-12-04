import React from 'react';
import { Image, View, StyleSheet } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';

export default function ThemePatternBackground({ opacity }) {
  const { theme } = useAppTheme();

  if (theme?.patternEnabled === false || !theme?.backgroundImage) return null;

  const imageOpacity = typeof opacity === 'number'
    ? opacity
    : (typeof theme?.patternOpacity === 'number' ? theme.patternOpacity : 0.22);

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
    zIndex: 0,
    elevation: 0,
  },
  image: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 0,
    elevation: 0,
  },
});
