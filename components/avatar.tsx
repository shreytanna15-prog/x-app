import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { theme } from '@/constants/theme';

type AvatarProps = {
  uri: string;
  size?: number;
  label?: string;
  online?: boolean;
};

export function Avatar({ uri, size = 44, label, online }: AvatarProps) {
  return (
    <View style={[styles.container, { width: size, height: size, borderRadius: size / 2 }]}>
      {uri ? (
        <Image
          source={uri}
          contentFit="cover"
          style={{ width: size, height: size, borderRadius: size / 2 }}
        />
      ) : null}
      {!uri ? <Text style={styles.label}>{label?.slice(0, 1).toUpperCase()}</Text> : null}
      {online ? <View style={styles.online} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: theme.colors.surfaceAlt,
    overflow: 'hidden',
  },
  label: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
    position: 'absolute',
    alignSelf: 'center',
    top: '50%',
    transform: [{ translateY: -10 }],
  },
  online: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: theme.colors.success,
    position: 'absolute',
    right: 2,
    bottom: 2,
    borderWidth: 2,
    borderColor: theme.colors.background,
  },
});
