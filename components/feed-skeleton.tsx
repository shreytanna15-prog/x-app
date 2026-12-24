import { StyleSheet, View } from 'react-native';

import { theme } from '@/constants/theme';

import { SkeletonBlock } from './skeleton';

type FeedSkeletonProps = {
  bottomPadding?: number;
};

export function FeedSkeleton({ bottomPadding = 120 }: FeedSkeletonProps) {
  return (
    <View style={[styles.container, { paddingBottom: bottomPadding }]}>
      {[0, 1, 2].map((item) => (
        <View key={item} style={styles.row}>
          <SkeletonBlock style={styles.avatar} />
          <View style={styles.body}>
            <View style={styles.header}>
              <SkeletonBlock style={styles.lineShort} />
              <SkeletonBlock style={styles.lineTiny} />
            </View>
            <SkeletonBlock style={styles.lineLarge} />
            <SkeletonBlock style={styles.lineLarge} />
            <SkeletonBlock style={styles.lineMedium} />
            <SkeletonBlock style={styles.image} />
            <View style={styles.footer}>
              <SkeletonBlock style={styles.footerItem} />
              <SkeletonBlock style={styles.footerItem} />
              <SkeletonBlock style={styles.footerItem} />
              <SkeletonBlock style={styles.footerItem} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 120,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  body: {
    flex: 1,
    gap: theme.spacing.xs,
  },
  header: {
    flexDirection: 'row',
    gap: theme.spacing.xs,
    alignItems: 'center',
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  lineShort: {
    width: 112,
    height: 12,
  },
  lineTiny: {
    width: 64,
    height: 10,
  },
  lineLarge: {
    width: '100%',
    height: 12,
  },
  lineMedium: {
    width: '68%',
    height: 12,
  },
  image: {
    width: '100%',
    height: 180,
    borderRadius: theme.radius.md,
    marginTop: 2,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.xs,
  },
  footerItem: {
    width: 56,
    height: 10,
  },
});
